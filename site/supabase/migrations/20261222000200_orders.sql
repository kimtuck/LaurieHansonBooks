-- Stage 3: orders, payments and order emails (PRD CHK, NEW-03, POST, EM; TECHNICAL_DESIGN §2, §4, §5).
-- Only adds. Money in whole cents; times in UTC. Steps that must happen together are the two functions at the end.

create type public.payment_status as enum ('pending', 'paid', 'partly_refunded', 'refunded', 'failed');
create type public.fulfilment_status as enum ('waiting_for_release', 'to_sign', 'ready', 'shipped', 'on_hold', 'cancelled');

-- Readable order numbers (LH-1001, LH-1002, ...). Numbers skipped by an abandoned checkout are never reused.
create sequence public.order_number_seq start 1001;

create table public.orders (
  -- Made by the server when the buyer starts paying, so a repeated request finds the same order
  id uuid primary key,
  number integer not null unique default nextval('public.order_number_seq'),
  -- SHA-256 (hex) of the secret in the order-status link (POST-02). The secret itself is never stored
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  payment_status public.payment_status not null default 'pending',
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  name text not null check (name <> '' and length(name) <= 100),
  phone text check (length(phone) <= 30),
  ship_name text not null check (ship_name <> '' and length(ship_name) <= 100),
  ship_line1 text not null check (ship_line1 <> '' and length(ship_line1) <= 120),
  ship_line2 text check (length(ship_line2) <= 120),
  ship_city text not null check (ship_city <> '' and length(ship_city) <= 80),
  ship_state text not null check (ship_state ~ '^[A-Z]{2}$'),
  ship_postal text not null check (ship_postal ~ '^\d{5}(-\d{4})?$'),
  ship_country text not null default 'US' check (ship_country = 'US'),
  -- The unchecked box at checkout (CHK-13). Dedications never go to the newsletter (MKT-11)
  marketing_opt_in boolean not null default false,
  books_cents integer not null check (books_cents >= 0),
  shipping_cents integer not null check (shipping_cents >= 0),
  tax_cents integer not null check (tax_cents >= 0),
  total_cents integer not null check (total_cents = books_cents + shipping_cents + tax_cents),
  currency text not null default 'USD' check (currency = 'USD'),
  paypal_order_id text unique,
  -- Analytics: the visit that bought, and its source labels (ANALYTICS §5)
  visit_id uuid,
  source text,
  medium text,
  campaign text,
  first_source text,
  first_medium text,
  first_campaign text,
  -- Set by the server from the environment, never from the browser (SEC-08)
  test boolean not null,
  -- Why a payment failed or was abandoned, for the maintainer
  failure_reason text check (length(failure_reason) <= 200),
  -- The order's ID on the old site, for imported orders (MIG-02)
  legacy_id text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_payment_status_idx on public.orders (payment_status, created_at);
create index orders_email_idx on public.orders (email);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

-- Who ships what: pre-orders wait for release on their own shipment, so they stay off the "ship now" list
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.fulfilment_status not null,
  carrier text,
  tracking text,
  shipped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipments_order_id_idx on public.shipments (order_id);
create index shipments_status_idx on public.shipments (status);
create trigger shipments_touch before update on public.shipments for each row execute function public.touch_updated_at();

-- One row per copy, so each copy carries its own dedication (CHK-03)
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  position smallint not null check (position > 0),
  edition_id uuid not null references public.editions (id) on delete restrict,
  -- As it was when ordered, so the order reads the same if the catalog changes
  book_slug text not null,
  title text not null,
  format public.edition_format not null,
  preorder boolean not null,
  price_cents integer not null check (price_cents >= 0),
  -- Empty: Laurie's signature only. May hold a child's name: never sent to marketing (MKT-11)
  dedication text not null default '' check (length(dedication) <= 1000),
  shipment_id uuid references public.shipments (id) on delete set null,
  -- A free e-book that came with this print copy (stage 6)
  included_with uuid references public.order_items (id) on delete cascade,
  unique (order_id, position)
);
create index order_items_order_id_idx on public.order_items (order_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  capture_id text not null unique,
  -- PayPal's capture status, e.g. 'COMPLETED', 'PENDING', 'DECLINED'
  status text not null,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null,
  fee_cents integer check (fee_cents >= 0),
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_id_idx on public.payments (order_id);
create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();

-- Every PayPal notification, once. A notification is processed until `processed_at` is set, so one that failed
-- halfway is finished on PayPal's retry
create table public.webhook_events (
  id text primary key,
  type text not null,
  resource_id text,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  attempts smallint not null default 0,
  last_error text
);
create index webhook_events_unprocessed_idx on public.webhook_events (received_at) where processed_at is null;

-- Emails to send. Saved in the same transaction as what caused them, sent straight after, and retried by the
-- scheduled job. The key is also Resend's idempotency key, so an email can't go twice
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  template text not null check (template in ('order_confirmation', 'owner_order_alert', 'inquiry_notification')),
  recipient text not null check (recipient ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  order_id uuid references public.orders (id) on delete cascade,
  inquiry_id uuid references public.inquiries (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts smallint not null default 0,
  resend_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  check (order_id is not null or inquiry_id is not null)
);
create index email_outbox_pending_idx on public.email_outbox (created_at) where status = 'pending';

-- Sales tax, from the accountant (CMP-01). Entered by a developer in a migration. No row for a state: no tax there.
-- The live site takes no payment until a row exists or settings.no_tax_confirmed is set on purpose
create table public.tax_rates (
  place text primary key check (place ~ '^[A-Z]{2}$'),
  -- In millionths, so sums are exact: 6.875% is 68750
  rate_millionths integer not null check (rate_millionths between 0 and 200000),
  books boolean not null default true,
  shipping boolean not null default false,
  ebooks boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger tax_rates_touch before update on public.tax_rates for each row execute function public.touch_updated_at();

-- Save a pending order, priced here from today's catalog, whatever the browser thought (CHK-11).
-- p_order: { id, token_hash, email, name, phone, ship: {name, line1, line2, city, state, postal}, marketing_opt_in,
--            visit_id, source, medium, campaign, first_source, first_medium, first_campaign, test,
--            items: [{ edition_id, dedication }], expected_total_cents }
-- Returns { status: 'created' | 'existing' | 'repriced' | 'unavailable' | 'over_limit' | 'dedication_too_long' | 'empty',
--           id, number, books_cents, shipping_cents, tax_cents, total_cents, paypal_order_id }.
-- 'repriced' saves nothing: the total differs from what the buyer was shown, so they see the new one first (CHK-16).
create function public.create_pending_order(p_order jsonb) returns jsonb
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
      'payment_status', v_existing.payment_status);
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
  ) returning number into v_number;

  insert into public.order_items (order_id, position, edition_id, book_slug, title, format, preorder, price_cents, dedication)
  select v_id, position, edition_id, book_slug, title, format, preorder, price_cents, dedication from jsonb_to_recordset(v_lines) as l (position integer, edition_id uuid, book_slug text, title text, format public.edition_format, preorder boolean, price_cents integer, dedication text);

  return jsonb_build_object('status', 'created', 'id', v_id, 'number', v_number, 'books_cents', v_books_print + v_books_ebook,
    'shipping_cents', v_shipping, 'tax_cents', v_tax_cents, 'total_cents', v_total, 'paypal_order_id', null,
    'payment_status', 'pending');
end;
$$;

-- Record a PayPal capture for an order, all at once (TECHNICAL_DESIGN §5, step 5). Safe to call any number of times,
-- from the browser's route and from notifications at once: the order is locked, the capture is saved once, and only
-- the call that moves the order to paid creates its shipments and queues its emails.
-- p_status is PayPal's capture status. Returns { status: 'paid' | 'already_paid' | 'not_completed' | 'mismatch' |
-- 'not_found', changed, number }.
create function public.record_capture(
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

-- Lock-down, as for every table and function (foundation migration)
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.shipments enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.email_outbox enable row level security;
alter table public.tax_rates enable row level security;

revoke all on public.orders, public.order_items, public.shipments, public.payments, public.webhook_events,
  public.email_outbox, public.tax_rates from anon, authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated;
grant select, insert, update, delete on public.orders, public.order_items, public.shipments, public.payments,
  public.webhook_events, public.email_outbox, public.tax_rates to service_role;
grant usage on sequence public.order_number_seq to service_role;

revoke execute on function public.create_pending_order(jsonb) from public, anon, authenticated;
revoke execute on function public.record_capture(uuid, text, text, integer, text, integer, text) from public, anon, authenticated;
grant execute on function public.create_pending_order(jsonb) to service_role;
grant execute on function public.record_capture(uuid, text, text, integer, text, integer, text) to service_role;
