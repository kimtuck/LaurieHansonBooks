-- Stage 1 foundation (docs/TECHNICAL_DESIGN.md §2, §4, §7).
-- Rules: money in whole cents; times in UTC (timestamptz); random UUIDs.
-- The browser never reaches these tables: row-level security is on with no policies, and the
-- public roles have no rights. Only the server, with the secret key (service_role), uses them.

create type public.edition_format as enum ('hardcover', 'softcover', 'ebook');
create type public.edition_availability as enum ('available', 'preorder', 'coming_soon', 'retired');

create table public.books (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (title <> ''),
  age_from smallint not null check (age_from >= 0),
  age_to smallint not null,
  stage_label text not null,
  blurb text not null,
  award text,
  illustrator text,
  page_count smallint check (page_count > 0),
  sort_order smallint not null default 0,
  seo_title text,
  seo_description text,
  -- First day of the expected month; only the month is shown
  expected_release date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (age_to >= age_from)
);

create table public.editions (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete restrict,
  format public.edition_format not null,
  isbn text,
  availability public.edition_availability not null,
  price_cents integer check (price_cents >= 0),
  preorder_price_cents integer check (preorder_price_cents >= 0),
  list_price_cents integer check (list_price_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, format),
  -- Something on sale must have a price to charge
  check (availability <> 'available' or price_cents is not null),
  check (availability <> 'preorder' or coalesce(preorder_price_cents, price_cents) is not null)
);
create index editions_book_id_idx on public.editions (book_id);

-- One row: the shipping charge is base + per book
create table public.shipping_rule (
  id smallint primary key default 1 check (id = 1),
  base_cents integer not null check (base_cents >= 0),
  per_book_cents integer not null check (per_book_cents >= 0),
  updated_at timestamptz not null default now()
);

-- One row: limits and switches the owner can change without a release
create table public.settings (
  id smallint primary key default 1 check (id = 1),
  max_copies_per_order smallint not null default 10 check (max_copies_per_order > 0),
  max_dedication_length smallint not null default 150 check (max_dedication_length > 0),
  -- Live takes no payment until tax rates exist or this is set on purpose (§5)
  no_tax_confirmed boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Who may use the back office (§6). Being signed in isn't enough: the person must be listed here.
create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  role text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

-- First-party analytics (docs/ANALYTICS.md). No names, emails, addresses or IP addresses, ever.
create table public.events (
  id uuid primary key,
  occurred_at timestamptz not null default now(),
  schema_version smallint not null default 1,
  name text not null,
  visit_id uuid not null,
  page text not null,
  book text,
  edition uuid,
  preorder boolean,
  quantity smallint,
  value_cents integer,
  destination text,
  device text,
  source text not null,
  medium text not null,
  campaign text,
  first_source text,
  first_medium text,
  first_campaign text,
  test boolean not null default false,
  props jsonb not null default '{}'::jsonb
);
create index events_occurred_at_idx on public.events (occurred_at);
create index events_name_occurred_at_idx on public.events (name, occurred_at);
create index events_visit_id_idx on public.events (visit_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger books_touch before update on public.books for each row execute function public.touch_updated_at();
create trigger editions_touch before update on public.editions for each row execute function public.touch_updated_at();
create trigger shipping_rule_touch before update on public.shipping_rule for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- Save a batch of events from /api/events. An event already saved (same ID) is ignored.
-- Returns how many were new.
create function public.insert_events(p_events jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  inserted integer;
begin
  insert into public.events (
    id, occurred_at, schema_version, name, visit_id, page, book, edition, preorder, quantity, value_cents,
    destination, device, source, medium, campaign, first_source, first_medium, first_campaign, test, props
  )
  select
    e.id, coalesce(e.occurred_at, now()), coalesce(e.schema_version, 1), e.name, e.visit_id, e.page, e.book, e.edition,
    e.preorder, e.quantity, e.value_cents, e.destination, e.device, e.source, e.medium, e.campaign,
    e.first_source, e.first_medium, e.first_campaign, coalesce(e.test, false), coalesce(e.props, '{}'::jsonb)
  from jsonb_to_recordset(p_events) as e (
    id uuid, occurred_at timestamptz, schema_version smallint, name text, visit_id uuid, page text, book text,
    edition uuid, preorder boolean, quantity smallint, value_cents integer, destination text, device text,
    source text, medium text, campaign text, first_source text, first_medium text, first_campaign text,
    test boolean, props jsonb
  )
  on conflict (id) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

-- Lock-down. Supabase grants the public roles rights on new objects by default; take them away.
alter table public.books enable row level security;
alter table public.editions enable row level security;
alter table public.shipping_rule enable row level security;
alter table public.settings enable row level security;
alter table public.staff enable row level security;
alter table public.events enable row level security;

revoke all on public.books, public.editions, public.shipping_rule, public.settings, public.staff, public.events
  from anon, authenticated;
grant select, insert, update, delete on public.books, public.editions, public.shipping_rule, public.settings,
  public.staff, public.events to service_role;

revoke execute on function public.insert_events(jsonb) from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
grant execute on function public.insert_events(jsonb) to service_role;

-- Tables and sequences added by later migrations start locked too.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
-- Postgres lets everyone (PUBLIC) run new functions, and that can't be undone for one schema only.
-- So every later migration that creates a function must also run:
--   revoke execute on function public.<name>(<args>) from public, anon, authenticated;
-- The database tests fail if any function in public can be run by anon or authenticated.
