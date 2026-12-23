-- Stage 4: the back office (PRD BO-01 to BO-17, BO-31, BO-33, BO-45, EM-02, EM-03, RPT-04, RPT-08, RPT-09;
-- TECHNICAL_DESIGN §4, §6, §12). Only adds. Every staff change and its line in the audit log happen in one
-- transaction, in the functions below.
--
-- p_staff, wherever it appears: { id: the staff member's user ID, name: as shown in the log }.

-- Who changed what, and when (BO-03, BO-17). Staff actions, refunds from PayPal and notes; an order's timeline reads it
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  -- The clock, not the transaction's start, so lines written together keep their order
  at timestamptz not null default clock_timestamp(),
  -- Null for changes made by PayPal or the scheduled check
  staff_id uuid references public.staff (user_id) on delete set null,
  -- The name as it was, so the log still reads right after someone leaves
  actor text not null check (actor <> '' and length(actor) <= 100),
  action text not null check (action ~ '^[a-z_]+$'),
  order_id uuid references public.orders (id) on delete cascade,
  -- What else it was about: a shipment, an order item, an edition, or 'shipping'
  subject text check (length(subject) <= 100),
  details jsonb not null default '{}'::jsonb
);
create index audit_log_order_id_idx on public.audit_log (order_id, at);
create index audit_log_at_idx on public.audit_log (at);

-- Refunds made in PayPal (EM-03), once each. Only COMPLETED ones count towards the order's refunded total
create table public.refunds (
  -- PayPal's refund ID
  id text primary key,
  payment_id uuid not null references public.payments (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_order_id_idx on public.refunds (order_id);
create trigger refunds_touch before update on public.refunds for each row execute function public.touch_updated_at();

-- The shipping and refund emails name the shipment or refund they are about
alter table public.email_outbox
  add column shipment_id uuid references public.shipments (id) on delete cascade,
  add column refund_id text references public.refunds (id) on delete cascade;
alter table public.email_outbox drop constraint email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check
  check (template in ('order_confirmation', 'owner_order_alert', 'owner_payment_review', 'inquiry_notification',
                      'order_shipped', 'order_refunded'));

alter table public.audit_log enable row level security;
alter table public.refunds enable row level security;
revoke all on public.audit_log, public.refunds from public, anon, authenticated;
grant all on public.audit_log, public.refunds to service_role;


-- The order list (BO-10). p: { tab, q, book, from, to, dedication, limit, offset }
--   tab: to_sign | ready | waiting | shipped | attention | unpaid | refunded | all (default)
--   q: an order number (1042 or LH-1042), or part of a name or email
-- Returns { total, orders: [...] }, newest first; the three tabs of work to do, oldest paid first.
create function public.admin_list_orders(p jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with params as (
    select
      coalesce(nullif(p ->> 'tab', ''), 'all') as tab,
      nullif(btrim(p ->> 'q'), '') as q,
      nullif(p ->> 'book', '') as book,
      (nullif(p ->> 'from', ''))::timestamptz as from_at,
      (nullif(p ->> 'to', ''))::timestamptz as to_at,
      coalesce((p ->> 'dedication')::boolean, false) as dedication,
      least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) as lim,
      greatest(coalesce((p ->> 'offset')::integer, 0), 0) as off
  ),
  matched as (
    select o.*
    from public.orders o, params
    where
      case params.tab
        when 'to_sign' then exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'to_sign')
        when 'ready' then exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'ready')
        when 'waiting' then exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'waiting_for_release')
        when 'shipped' then exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'shipped')
        when 'attention' then o.payment_status = 'needs_review'
          or exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'on_hold')
        when 'unpaid' then o.payment_status in ('pending', 'failed')
        when 'refunded' then o.payment_status in ('refunded', 'partly_refunded')
        else true
      end
      and (params.q is null
        or (params.q ~* '^(lh-?)?[0-9]{1,9}$' and o.number = (regexp_replace(params.q, '[^0-9]', '', 'g'))::integer)
        or position(lower(params.q) in lower(o.name)) > 0
        or position(lower(params.q) in o.email) > 0
        or position(lower(params.q) in lower(o.ship_name)) > 0)
      and (params.book is null or exists (select 1 from public.order_items i where i.order_id = o.id and i.book_slug = params.book))
      and (params.from_at is null or o.created_at >= params.from_at)
      and (params.to_at is null or o.created_at < params.to_at)
      and (not params.dedication or exists (select 1 from public.order_items i where i.order_id = o.id and i.dedication <> ''))
  ),
  page as (
    select m.* from matched m, params
    order by
      case when params.tab in ('to_sign', 'ready', 'waiting') then coalesce(m.paid_at, m.created_at) end asc,
      m.created_at desc
    limit (select lim from params) offset (select off from params)
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id,
      'number', o.number,
      'name', o.name,
      'email', o.email,
      'ship_name', o.ship_name,
      'ship_state', o.ship_state,
      'payment_status', o.payment_status,
      'total_cents', o.total_cents,
      'test', o.test,
      'created_at', o.created_at,
      'paid_at', o.paid_at,
      'copies', (select count(*) from public.order_items i where i.order_id = o.id),
      'dedications', (select count(*) from public.order_items i where i.order_id = o.id and i.dedication <> ''),
      'titles', (select coalesce(jsonb_agg(i.title order by i.position), '[]'::jsonb) from public.order_items i where i.order_id = o.id),
      'shipments', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'status', s.status) order by s.created_at), '[]'::jsonb)
                    from public.shipments s where s.order_id = o.id)
    ) order by
      case when (select tab from params) in ('to_sign', 'ready', 'waiting') then coalesce(o.paid_at, o.created_at) end asc,
      o.created_at desc)
    from page o), '[]'::jsonb)
  );
$$;


-- How much work is waiting, for the dashboard (BO-04)
create function public.admin_counts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'to_sign', (select count(*) from public.order_items i join public.shipments s on s.id = i.shipment_id where s.status = 'to_sign'),
    'ready', (select count(*) from public.shipments where status = 'ready'),
    'waiting', (select count(*) from public.order_items i join public.shipments s on s.id = i.shipment_id where s.status = 'waiting_for_release'),
    'attention', (select count(*) from public.orders o where o.payment_status = 'needs_review'
                    or exists (select 1 from public.shipments s where s.order_id = o.id and s.status = 'on_hold')),
    'unpaid_today', (select count(*) from public.orders where payment_status in ('pending', 'failed') and created_at > now() - interval '1 day'),
    'messages_week', (select count(*) from public.inquiries where created_at > now() - interval '7 days')
  );
$$;


-- Move shipments along by hand: signed (to_sign → ready), back again, on hold, cancelled, or released early.
-- A shipped shipment never changes here, and only paid orders' shipments move. Returns how many changed.
create function public.admin_set_shipment_status(p_ids uuid[], p_status public.fulfilment_status, p_staff jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select s.id, s.order_id, s.status from public.shipments s join public.orders o on o.id = s.order_id
    where s.id = any(p_ids) and o.payment_status in ('paid', 'partly_refunded')
    for update of s
  loop
    continue when v_row.status = p_status or not (
      case v_row.status
        when 'to_sign' then p_status in ('ready', 'on_hold', 'cancelled')
        when 'ready' then p_status in ('to_sign', 'on_hold', 'cancelled')
        when 'waiting_for_release' then p_status in ('to_sign', 'on_hold', 'cancelled')
        when 'on_hold' then p_status in ('to_sign', 'ready', 'waiting_for_release', 'cancelled')
        when 'cancelled' then p_status in ('to_sign', 'on_hold')
        else false
      end);
    update public.shipments set status = p_status where id = v_row.id;
    insert into public.audit_log (staff_id, actor, action, order_id, subject, details)
    values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'shipment_status', v_row.order_id, v_row.id::text,
            jsonb_build_object('from', v_row.status, 'to', p_status));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;


-- Mark shipments shipped (BO-15) and queue each one's email to the buyer (EM-02).
-- p_shipments: [{ id, tracking }]. Shipments waiting for release, already shipped or cancelled are skipped.
-- Returns { shipped: [shipment IDs], orders: [their order IDs] }.
create function public.admin_mark_shipped(p_shipments jsonb, p_carrier text, p_staff jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_row record;
  v_shipped uuid[] := '{}';
  v_orders uuid[] := '{}';
begin
  for v_row in
    select s.id, s.order_id, s.status, o.email, nullif(btrim(x.tracking), '') as tracking
    from jsonb_to_recordset(p_shipments) as x (id uuid, tracking text)
    join public.shipments s on s.id = x.id
    join public.orders o on o.id = s.order_id
    where s.status in ('to_sign', 'ready', 'on_hold') and o.payment_status in ('paid', 'partly_refunded')
    for update of s
  loop
    update public.shipments
    set status = 'shipped', carrier = nullif(btrim(p_carrier), ''), tracking = v_row.tracking, shipped_at = now()
    where id = v_row.id;
    insert into public.email_outbox (idempotency_key, template, recipient, order_id, shipment_id)
    values (format('shipment-%s-shipped', v_row.id), 'order_shipped', v_row.email, v_row.order_id, v_row.id)
    on conflict (idempotency_key) do nothing;
    insert into public.audit_log (staff_id, actor, action, order_id, subject, details)
    values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'shipped', v_row.order_id, v_row.id::text,
            jsonb_build_object('from', v_row.status, 'carrier', nullif(btrim(p_carrier), ''), 'tracking', v_row.tracking));
    v_shipped := v_shipped || v_row.id;
    if not v_row.order_id = any(v_orders) then v_orders := v_orders || v_row.order_id; end if;
  end loop;
  return jsonb_build_object('shipped', to_jsonb(v_shipped), 'orders', to_jsonb(v_orders));
end;
$$;


-- Correct the shipping address (BO-17). Refused once everything has shipped. p_ship: { name, line1, line2, city, state, postal }
create function public.admin_update_address(p_order uuid, p_ship jsonb, p_staff jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found then return false; end if;
  if exists (select 1 from public.shipments s where s.order_id = p_order)
     and not exists (select 1 from public.shipments s where s.order_id = p_order and s.status not in ('shipped', 'cancelled')) then
    return false;
  end if;
  update public.orders set
    ship_name = btrim(p_ship ->> 'name'),
    ship_line1 = btrim(p_ship ->> 'line1'),
    ship_line2 = nullif(btrim(p_ship ->> 'line2'), ''),
    ship_city = btrim(p_ship ->> 'city'),
    ship_state = upper(btrim(p_ship ->> 'state')),
    ship_postal = btrim(p_ship ->> 'postal')
  where id = p_order;
  insert into public.audit_log (staff_id, actor, action, order_id, details)
  values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'address', p_order, jsonb_build_object(
    'from', jsonb_build_object('name', v_order.ship_name, 'line1', v_order.ship_line1, 'line2', v_order.ship_line2,
                               'city', v_order.ship_city, 'state', v_order.ship_state, 'postal', v_order.ship_postal),
    'to', p_ship));
  return true;
end;
$$;


-- Correct one copy's dedication (BO-17), until its shipment has shipped
create function public.admin_update_dedication(p_item uuid, p_dedication text, p_staff jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_item public.order_items;
begin
  select * into v_item from public.order_items where id = p_item for update;
  if not found then return false; end if;
  if exists (select 1 from public.shipments s where s.id = v_item.shipment_id and s.status = 'shipped') then return false; end if;
  if v_item.dedication = p_dedication then return true; end if;
  update public.order_items set dedication = p_dedication where id = p_item;
  insert into public.audit_log (staff_id, actor, action, order_id, subject, details)
  values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'dedication', v_item.order_id, p_item::text,
          jsonb_build_object('position', v_item.position, 'from', v_item.dedication, 'to', p_dedication));
  return true;
end;
$$;


-- Flag an order as a test or internal one, so reports leave it out (BO-45)
create function public.admin_set_order_test(p_order uuid, p_test boolean, p_staff jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.orders set test = p_test where id = p_order and test <> p_test;
  if not found then return false; end if;
  insert into public.audit_log (staff_id, actor, action, order_id, details)
  values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'test_flag', p_order, jsonb_build_object('to', p_test));
  return true;
end;
$$;


-- Change an edition's prices or availability (BO-31). Past orders keep what they paid: order_items hold their own price.
-- p: { price_cents, preorder_price_cents, list_price_cents, availability } (each may be null: price_cents and the
-- others are set exactly as given, so null clears a price). When a pre-order becomes available, shipments that were
-- waiting only for it move to "to sign".
-- Returns { book_slug, released } or null for an unknown edition.
create function public.admin_update_edition(p_edition uuid, p jsonb, p_staff jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_before public.editions;
  v_after public.editions;
  v_slug text;
  v_released integer := 0;
  v_row record;
begin
  select * into v_before from public.editions where id = p_edition for update;
  if not found then return null; end if;
  update public.editions set
    price_cents = (p ->> 'price_cents')::integer,
    preorder_price_cents = (p ->> 'preorder_price_cents')::integer,
    list_price_cents = (p ->> 'list_price_cents')::integer,
    availability = coalesce((p ->> 'availability')::public.edition_availability, availability)
  where id = p_edition
  returning * into v_after;
  select slug into v_slug from public.books where id = v_after.book_id;

  insert into public.audit_log (staff_id, actor, action, subject, details)
  values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'edition', p_edition::text, jsonb_build_object(
    'book', v_slug,
    'from', jsonb_build_object('price_cents', v_before.price_cents, 'preorder_price_cents', v_before.preorder_price_cents,
                               'list_price_cents', v_before.list_price_cents, 'availability', v_before.availability),
    'to', jsonb_build_object('price_cents', v_after.price_cents, 'preorder_price_cents', v_after.preorder_price_cents,
                             'list_price_cents', v_after.list_price_cents, 'availability', v_after.availability)));

  if v_before.availability = 'preorder' and v_after.availability = 'available' then
    for v_row in
      select s.id, s.order_id from public.shipments s join public.orders o on o.id = s.order_id
      where s.status = 'waiting_for_release' and o.payment_status in ('paid', 'partly_refunded')
        and exists (select 1 from public.order_items i where i.shipment_id = s.id and i.edition_id = p_edition)
        and not exists (select 1 from public.order_items i join public.editions e on e.id = i.edition_id
                        where i.shipment_id = s.id and e.availability = 'preorder')
      for update of s
    loop
      update public.shipments set status = 'to_sign' where id = v_row.id;
      insert into public.audit_log (staff_id, actor, action, order_id, subject, details)
      values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'released', v_row.order_id, v_row.id::text,
              jsonb_build_object('book', v_slug));
      v_released := v_released + 1;
    end loop;
  end if;
  return jsonb_build_object('book_slug', v_slug, 'released', v_released);
end;
$$;


-- Change the shipping charge (BO-33). Past orders keep what they were charged
create function public.admin_update_shipping(p_base_cents integer, p_per_book_cents integer, p_staff jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_before public.shipping_rule;
begin
  select * into v_before from public.shipping_rule where id = 1 for update;
  update public.shipping_rule set base_cents = p_base_cents, per_book_cents = p_per_book_cents where id = 1;
  insert into public.audit_log (staff_id, actor, action, subject, details)
  values ((p_staff ->> 'id')::uuid, p_staff ->> 'name', 'shipping', 'shipping', jsonb_build_object(
    'from', jsonb_build_object('base_cents', v_before.base_cents, 'per_book_cents', v_before.per_book_cents),
    'to', jsonb_build_object('base_cents', p_base_cents, 'per_book_cents', p_per_book_cents)));
  return true;
end;
$$;


-- A refund made in PayPal (EM-03), from its notification. Saved once; a completed refund updates the payment and the
-- order, cancels what hasn't shipped when everything is refunded, and queues the buyer's email.
-- Returns { status: 'recorded' | 'already' | 'not_completed' | 'unknown_capture', order_id, payment_status }.
create function public.record_refund(p_capture_id text, p_refund_id text, p_amount_cents integer, p_status text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_payment public.payments;
  v_order public.orders;
  v_was text;
  v_refunded integer;
  v_paid integer;
  v_new public.payment_status;
  v_row record;
begin
  select * into v_payment from public.payments where capture_id = p_capture_id for update;
  if not found then return jsonb_build_object('status', 'unknown_capture'); end if;
  select * into v_order from public.orders where id = v_payment.order_id for update;

  select status into v_was from public.refunds where id = p_refund_id;
  if v_was = 'COMPLETED' then
    return jsonb_build_object('status', 'already', 'order_id', v_order.id, 'payment_status', v_order.payment_status);
  end if;
  insert into public.refunds (id, payment_id, order_id, amount_cents, status)
  values (p_refund_id, v_payment.id, v_order.id, p_amount_cents, p_status)
  on conflict (id) do update set status = excluded.status, amount_cents = excluded.amount_cents;
  if p_status <> 'COMPLETED' then
    return jsonb_build_object('status', 'not_completed', 'order_id', v_order.id, 'payment_status', v_order.payment_status);
  end if;

  select coalesce(sum(amount_cents), 0) into v_refunded from public.refunds where payment_id = v_payment.id and status = 'COMPLETED';
  update public.payments set refunded_cents = v_refunded where id = v_payment.id;
  select coalesce(sum(r.amount_cents), 0) into v_refunded from public.refunds r where r.order_id = v_order.id and r.status = 'COMPLETED';
  select coalesce(sum(amount_cents), 0) into v_paid from public.payments where order_id = v_order.id and status = 'COMPLETED';
  v_new := case when v_refunded >= greatest(v_paid, v_order.total_cents) then 'refunded' else 'partly_refunded' end;
  if v_order.payment_status in ('paid', 'partly_refunded', 'refunded') then
    update public.orders set payment_status = v_new where id = v_order.id;
  else
    v_new := v_order.payment_status;
  end if;

  insert into public.audit_log (actor, action, order_id, subject, details)
  values ('PayPal', 'refunded', v_order.id, p_refund_id,
          jsonb_build_object('amount_cents', p_amount_cents, 'capture', p_capture_id, 'refunded_cents', v_refunded));

  -- Everything refunded: nothing left to send
  if v_new = 'refunded' then
    for v_row in
      select id, status from public.shipments where order_id = v_order.id and status not in ('shipped', 'cancelled') for update
    loop
      update public.shipments set status = 'cancelled' where id = v_row.id;
      insert into public.audit_log (actor, action, order_id, subject, details)
      values ('PayPal', 'shipment_status', v_order.id, v_row.id::text, jsonb_build_object('from', v_row.status, 'to', 'cancelled'));
    end loop;
  end if;

  insert into public.email_outbox (idempotency_key, template, recipient, order_id, refund_id)
  values (format('refund-%s', p_refund_id), 'order_refunded', v_order.email, v_order.id, p_refund_id)
  on conflict (idempotency_key) do nothing;

  return jsonb_build_object('status', 'recorded', 'order_id', v_order.id, 'payment_status', v_new);
end;
$$;


-- The reports (RPT-04, RPT-08, BO-04; ANALYTICS §2, §3, §7, §8) for visits that started in [p_from, p_to).
-- p_include_test: true on test sites, where everything is test; false on live, which leaves out test events (our own
-- devices, signed-in staff) and test orders (BO-45). p_now: when "24 hours later" is measured from.
-- shared/reports.ts does the same on the memory store; a database test checks that the two agree.
create function public.admin_report(p_from timestamptz, p_to timestamptz, p_include_test boolean, p_now timestamptz default now())
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with ev as (
    select * from public.events where p_include_test or not test
  ),
  visits as (
    select visit_id from ev group by visit_id having min(occurred_at) >= p_from and min(occurred_at) < p_to
  ),
  paid as (
    select o.* from public.orders o where o.paid_at is not null and (p_include_test or not o.test)
  ),
  reached as (
    select v.visit_id, greatest(1,
      case when exists (select 1 from ev e where e.visit_id = v.visit_id and e.name = 'book_view') then 2 else 0 end,
      case when exists (select 1 from ev e where e.visit_id = v.visit_id and e.name = 'add_to_cart') then 3 else 0 end,
      case when exists (select 1 from ev e where e.visit_id = v.visit_id and e.name = 'begin_checkout') then 4 else 0 end,
      case when exists (select 1 from ev e where e.visit_id = v.visit_id and e.name = 'payment_started') then 5 else 0 end,
      case when exists (select 1 from paid o where o.visit_id = v.visit_id) then 6 else 0 end) as step
    from visits v
  ),
  abandoned as (
    select v.visit_id,
      (select o.books_cents from public.orders o where o.visit_id = v.visit_id and (p_include_test or not o.test)
       order by o.created_at desc limit 1) as value_cents
    from visits v
    where exists (select 1 from ev e where e.visit_id = v.visit_id and e.name = 'begin_checkout' and e.occurred_at <= p_now - interval '24 hours')
      and not exists (select 1 from paid o where o.visit_id = v.visit_id)
  ),
  in_range as (
    select * from ev where occurred_at >= p_from and occurred_at < p_to
  ),
  sales as (
    select o.id, o.books_cents, o.visit_id,
      (select count(*) from public.order_items i where i.order_id = o.id) as items,
      least(o.books_cents, (select coalesce(sum(r.amount_cents), 0) from public.refunds r where r.order_id = o.id and r.status = 'COMPLETED')) as refunded
    from paid o where o.paid_at >= p_from and o.paid_at < p_to
  )
  select jsonb_build_object(
    'visits', (select count(*) from visits),
    'page_views', (select count(*) from in_range where name = 'page_view'),
    'funnel', jsonb_build_array(
      (select count(*) from reached where step >= 1), (select count(*) from reached where step >= 2),
      (select count(*) from reached where step >= 3), (select count(*) from reached where step >= 4),
      (select count(*) from reached where step >= 5), (select count(*) from reached where step >= 6)),
    'abandoned', jsonb_build_object(
      'count', (select count(*) from abandoned),
      'with_order', (select count(*) from abandoned where value_cents is not null),
      'value_cents', (select coalesce(sum(value_cents), 0) from abandoned)),
    'top_pages', coalesce((select jsonb_agg(t order by t.views desc, t.page) from (
      select page, count(*) as views, count(distinct visit_id) as visits from in_range where name = 'page_view'
      group by page order by count(*) desc, page limit 10) t), '[]'::jsonb),
    'outbound', coalesce((select jsonb_agg(t order by t.clicks desc, t.destination) from (
      select coalesce(destination, 'unknown') as destination, count(*) as clicks, count(distinct visit_id) as visits
      from in_range where name = 'outbound_click' group by 1) t), '[]'::jsonb),
    'failures', coalesce((select jsonb_agg(t order by t.count desc, t.reason) from (
      select coalesce(props ->> 'reason', 'unknown') as reason, count(*) as count
      from in_range where name = 'payment_failed' group by 1) t), '[]'::jsonb),
    'sales', jsonb_build_object(
      'orders', (select count(*) from sales),
      'items', (select coalesce(sum(items), 0) from sales),
      'books_cents', (select coalesce(sum(books_cents), 0) from sales),
      'refunded_cents', (select coalesce(sum(refunded), 0) from sales),
      'revenue_cents', (select coalesce(sum(books_cents - refunded), 0) from sales),
      'without_visit', (select count(*) from sales s where s.visit_id is null
                          or not exists (select 1 from ev e where e.visit_id = s.visit_id)))
  );
$$;


-- Every function here is for the server only
revoke execute on function public.admin_list_orders(jsonb) from public, anon, authenticated;
revoke execute on function public.admin_counts() from public, anon, authenticated;
revoke execute on function public.admin_set_shipment_status(uuid[], public.fulfilment_status, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_mark_shipped(jsonb, text, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_update_address(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_update_dedication(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_set_order_test(uuid, boolean, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_update_edition(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_update_shipping(integer, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.record_refund(text, text, integer, text) from public, anon, authenticated;
revoke execute on function public.admin_report(timestamptz, timestamptz, boolean, timestamptz) from public, anon, authenticated;
grant execute on function
  public.admin_list_orders(jsonb), public.admin_counts(),
  public.admin_set_shipment_status(uuid[], public.fulfilment_status, jsonb),
  public.admin_mark_shipped(jsonb, text, jsonb), public.admin_update_address(uuid, jsonb, jsonb),
  public.admin_update_dedication(uuid, text, jsonb), public.admin_set_order_test(uuid, boolean, jsonb),
  public.admin_update_edition(uuid, jsonb, jsonb), public.admin_update_shipping(integer, integer, jsonb),
  public.record_refund(text, text, integer, text),
  public.admin_report(timestamptz, timestamptz, boolean, timestamptz)
to service_role;
