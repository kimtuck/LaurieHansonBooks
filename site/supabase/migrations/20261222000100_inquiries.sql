-- Stage 2: messages from the contact and libraries pages (PRD PG-04, LIB-03, EM-05; TECHNICAL_DESIGN §4).
-- Saved first, then emailed to the owner through email_outbox (created with the orders, next migration), so an
-- email outage loses nothing. Personal data: like every table, readable only by the server.

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  -- 'general', 'order', 'bulk' (libraries, schools, bulk orders), 'visit' (school visits and readings)
  type text not null check (type in ('general', 'order', 'bulk', 'visit')),
  name text not null check (name <> '' and length(name) <= 100),
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  organization text check (length(organization) <= 150),
  message text not null check (message <> '' and length(message) <= 3000),
  page text not null check (page ~ '^/' and length(page) <= 300),
  test boolean not null default false,
  -- Set when someone has dealt with it (back office, stage 4)
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index inquiries_created_at_idx on public.inquiries (created_at);

alter table public.inquiries enable row level security;
revoke all on public.inquiries from anon, authenticated;
grant select, insert, update, delete on public.inquiries to service_role;
