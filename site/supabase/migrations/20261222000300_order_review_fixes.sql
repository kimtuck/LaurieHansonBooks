-- Stage 3, after review (2026-12-22). Only adds values and replaces functions; nothing is removed.
-- - Two requests for one new order at once no longer fail: the second finds the first's order.
-- - The status link is handed out again only to the same buyer (create_pending_order reports `same_buyer`).
-- - A capture whose amount or currency doesn't match is set aside as `needs_review` and the owner is emailed,
--   instead of staying pending (and being looked up every 15 minutes) for ever.
-- - A contact message and its notification are saved in one transaction (save_inquiry).

alter type public.payment_status add value if not exists 'needs_review';

alter table public.email_outbox drop constraint email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check
  check (template in ('order_confirmation', 'owner_order_alert', 'owner_payment_review', 'inquiry_notification'));

-- As before, with `same_buyer` and an insert that is safe when two requests race.
create or replace function public.create_pending_order(p_order jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_order ->> 'id')::uuid;
  v_existing public.orders;
  v_settings public.settings;
  v_rule public.shipping_rule;
  v_tax public.tax_rates;
  v_count integer;
  v_bad integer;
  v_books_print integer;
  v_books_ebook integer;
  v_print_copies integer;
  v_shipping integer;
  v_tax_cents integer := 0;
  v_total integer;
  v_number integer;
  v_state text := upper(p_order -> 'ship' ->> 'state');
  v_lines jsonb;
begin
  select * into v_existing from public.orders where id = v_id;
  if found then
    return jsonb_build_object('status', 'existing', 'id', v_existing.id, 'number', v_existing.number,
      'books_cents', v_existing.books_cents, 'shipping_cents', v_existing.shipping_cents, 'tax_cents', v_existing.tax_cents,
      'total_cents', v_existing.total_cents, 'paypal_order_id', v_existing.paypal_order_id,
      'payment_status', v_existing.payment_status,
      -- The server hands out the status link again only to the same buyer: knowing the ID isn't enough
      'same_buyer', v_existing.email = lower(btrim(p_order ->> 'email')));
  end if;

  select * into v_settings from public.settings where id = 1;
  select * into v_rule from public.shipping_rule where id = 1;

  -- The copies, priced from today's catalog. A missing price means the edition can't be bought now
  select coalesce(jsonb_agg(jsonb_build_object(
           'position', i.ord, 'edition_id', (i.item ->> 'edition_id')::uuid, 'book_slug', b.slug, 'title', b.title,
           'format', e.format, 'preorder', e.availability = 'preorder',
           'price_cents', case e.availability when 'available' then e.price_cents
                                              when 'preorder' then coalesce(e.preorder_price_cents, e.price_cents) end,
           'dedication', coalesce(i.item ->> 'dedication', '')) order by i.ord), '[]'::jsonb)
    into v_lines
  from jsonb_array_elements(coalesce(p_order -> 'items', '[]'::jsonb)) with ordinality as i (item, ord)
  left join public.editions e on e.id = (i.item ->> 'edition_id')::uuid
  left join public.books b on b.id = e.book_id;

  select count(*) into v_count from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text);
  if v_count = 0 then return jsonb_build_object('status', 'empty'); end if;
  if v_count > v_settings.max_copies_per_order then return jsonb_build_object('status', 'over_limit'); end if;
  select count(*) into v_bad from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text) where price_cents is null;
  if v_bad > 0 then return jsonb_build_object('status', 'unavailable'); end if;
  select count(*) into v_bad from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text) where length(dedication) > v_settings.max_dedication_length;
  if v_bad > 0 then return jsonb_build_object('status', 'dedication_too_long'); end if;

  select coalesce(sum(price_cents) filter (where format <> 'ebook'), 0),
         coalesce(sum(price_cents) filter (where format = 'ebook'), 0),
         count(*) filter (where format <> 'ebook')
    into v_books_print, v_books_ebook, v_print_copies
  from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text);
  v_shipping := case when v_print_copies > 0 then v_rule.base_cents + v_rule.per_book_cents * v_print_copies else 0 end;

  select * into v_tax from public.tax_rates where place = v_state;
  if found then
    v_tax_cents := floor(((case when v_tax.books then v_books_print else 0 end
                         + case when v_tax.ebooks then v_books_ebook else 0 end
                         + case when v_tax.shipping then v_shipping else 0 end)::numeric * v_tax.rate_millionths + 500000) / 1000000);
  end if;
  v_total := v_books_print + v_books_ebook + v_shipping + v_tax_cents;

  if (p_order ->> 'expected_total_cents') is not null and (p_order ->> 'expected_total_cents')::integer <> v_total then
    return jsonb_build_object('status', 'repriced', 'books_cents', v_books_print + v_books_ebook,
      'shipping_cents', v_shipping, 'tax_cents', v_tax_cents, 'total_cents', v_total);
  end if;

  insert into public.orders (
    id, token_hash, email, name, phone, ship_name, ship_line1, ship_line2, ship_city, ship_state, ship_postal,
    marketing_opt_in, books_cents, shipping_cents, tax_cents, total_cents, visit_id, source, medium, campaign,
    first_source, first_medium, first_campaign, test
  ) values (
    v_id, p_order ->> 'token_hash', p_order ->> 'email', p_order ->> 'name', nullif(p_order ->> 'phone', ''),
    p_order -> 'ship' ->> 'name', p_order -> 'ship' ->> 'line1', nullif(p_order -> 'ship' ->> 'line2', ''),
    p_order -> 'ship' ->> 'city', v_state, p_order -> 'ship' ->> 'postal',
    coalesce((p_order ->> 'marketing_opt_in')::boolean, false), v_books_print + v_books_ebook, v_shipping, v_tax_cents, v_total,
    (p_order ->> 'visit_id')::uuid, p_order ->> 'source', p_order ->> 'medium', p_order ->> 'campaign',
    p_order ->> 'first_source', p_order ->> 'first_medium', p_order ->> 'first_campaign',
    (p_order ->> 'test')::boolean
  )
  -- Two requests with one ID at once (a double tap): the second waits for the first, then finds its order
  on conflict (id) do nothing
  returning number into v_number;
  if not found then
    select * into v_existing from public.orders where id = v_id;
    return jsonb_build_object('status', 'existing', 'id', v_existing.id, 'number', v_existing.number,
      'books_cents', v_existing.books_cents, 'shipping_cents', v_existing.shipping_cents, 'tax_cents', v_existing.tax_cents,
      'total_cents', v_existing.total_cents, 'paypal_order_id', v_existing.paypal_order_id,
      'payment_status', v_existing.payment_status,
      -- The server hands out the status link again only to the same buyer: knowing the ID isn't enough
      'same_buyer', v_existing.email = lower(btrim(p_order ->> 'email')));
  end if;

  insert into public.order_items (order_id, position, edition_id, book_slug, title, format, preorder, price_cents, dedication)
  select v_id, position, edition_id, book_slug, title, format, preorder, price_cents, dedication from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text);

  return jsonb_build_object('status', 'created', 'id', v_id, 'number', v_number, 'books_cents', v_books_print + v_books_ebook,
    'shipping_cents', v_shipping, 'tax_cents', v_tax_cents, 'total_cents', v_total, 'paypal_order_id', null,
    'payment_status', 'pending');
end;
$$;


-- As before, except that a mismatched capture moves the order to needs_review and queues an email to the owner.
create or replace function public.record_capture(
  p_order_id uuid, p_capture_id text, p_status text, p_amount_cents integer, p_currency text,
  p_fee_cents integer, p_owner_email text
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.orders;
  v_shipment uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return jsonb_build_object('status', 'not_found', 'changed', false); end if;

  insert into public.payments (order_id, capture_id, status, amount_cents, currency, fee_cents)
  values (p_order_id, p_capture_id, p_status, p_amount_cents, p_currency, p_fee_cents)
  on conflict (capture_id) do update set status = excluded.status, fee_cents = coalesce(excluded.fee_cents, public.payments.fee_cents);

  if p_status <> 'COMPLETED' then
    return jsonb_build_object('status', 'not_completed', 'changed', false, 'number', v_order.number);
  end if;
  if p_amount_cents <> v_order.total_cents or p_currency <> v_order.currency then
    -- Money arrived, but not what the order says: a person must look. Never marked paid
    if v_order.payment_status in ('pending', 'failed') then
      update public.orders set payment_status = 'needs_review',
        failure_reason = format('capture %s: %s %s, expected %s %s', p_capture_id, p_amount_cents, p_currency, v_order.total_cents, v_order.currency)
      where id = p_order_id;
      if nullif(p_owner_email, '') is not null then
        insert into public.email_outbox (idempotency_key, template, recipient, order_id)
        values (format('order-%s-payment-review', p_order_id), 'owner_payment_review', p_owner_email, p_order_id)
        on conflict (idempotency_key) do nothing;
      end if;
    end if;
    return jsonb_build_object('status', 'mismatch', 'changed', false, 'number', v_order.number);
  end if;
  -- A capture after the order was given up on (voided, or the scheduled check) is still money received
  if v_order.payment_status not in ('pending', 'failed') then
    return jsonb_build_object('status', 'already_paid', 'changed', false, 'number', v_order.number);
  end if;

  update public.orders set payment_status = 'paid', paid_at = now(), failure_reason = null where id = p_order_id;

  if exists (select 1 from public.order_items where order_id = p_order_id and format <> 'ebook' and not preorder) then
    insert into public.shipments (order_id, status) values (p_order_id, 'to_sign') returning id into v_shipment;
    update public.order_items set shipment_id = v_shipment where order_id = p_order_id and format <> 'ebook' and not preorder;
  end if;
  if exists (select 1 from public.order_items where order_id = p_order_id and format <> 'ebook' and preorder) then
    insert into public.shipments (order_id, status) values (p_order_id, 'waiting_for_release') returning id into v_shipment;
    update public.order_items set shipment_id = v_shipment where order_id = p_order_id and format <> 'ebook' and preorder;
  end if;

  insert into public.email_outbox (idempotency_key, template, recipient, order_id)
  values (format('order-%s-confirmation', p_order_id), 'order_confirmation', v_order.email, p_order_id)
  on conflict (idempotency_key) do nothing;
  if nullif(p_owner_email, '') is not null then
    insert into public.email_outbox (idempotency_key, template, recipient, order_id)
    values (format('order-%s-owner-alert', p_order_id), 'owner_order_alert', p_owner_email, p_order_id)
    on conflict (idempotency_key) do nothing;
  end if;

  return jsonb_build_object('status', 'paid', 'changed', true, 'number', v_order.number);
end;
$$;

-- A contact message and, when an owner address is set, its notification, in one transaction.
-- p_inquiry: { type, name, email, organization, message, page, test }. Returns the new inquiry's ID.
create function public.save_inquiry(p_inquiry jsonb, p_owner_email text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.inquiries (type, name, email, organization, message, page, test)
  values (p_inquiry ->> 'type', p_inquiry ->> 'name', p_inquiry ->> 'email', nullif(p_inquiry ->> 'organization', ''),
          p_inquiry ->> 'message', p_inquiry ->> 'page', coalesce((p_inquiry ->> 'test')::boolean, false))
  returning id into v_id;
  if nullif(p_owner_email, '') is not null then
    insert into public.email_outbox (idempotency_key, template, recipient, inquiry_id)
    values (format('inquiry-%s-notification', v_id), 'inquiry_notification', p_owner_email, v_id);
  end if;
  return v_id;
end;
$$;

-- Replacing a function keeps its rights, but every migration that touches functions states them
revoke execute on function public.create_pending_order(jsonb) from public, anon, authenticated;
revoke execute on function public.record_capture(uuid, text, text, integer, text, integer, text) from public, anon, authenticated;
revoke execute on function public.save_inquiry(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_inquiry(jsonb, text) to service_role;
