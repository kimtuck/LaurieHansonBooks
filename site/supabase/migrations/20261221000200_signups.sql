-- Stage 2: email signups (PRD WEB-05, NEW-02, MKT-01; TECHNICAL_DESIGN §4).
-- Each signup is saved here first, then added to MailerLite, which sends the confirmation email (double opt-in is a
-- MailerLite account setting). Anything not yet in MailerLite is retried later, so a MailerLite outage loses nothing.
-- Personal data: like every table, readable only by the server.

create table public.signups (
  id uuid primary key default gen_random_uuid(),
  -- Stored trimmed and lowercased, so one person signing up twice is one row
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  -- What they asked to hear about: 'newsletter', or a book's slug for "email me when it's out"
  interest text not null check (interest ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- The page the form was on, and the visit's source labels (never the visit ID: ANALYTICS §5)
  page text not null check (page ~ '^/' and length(page) <= 300),
  source text,
  medium text,
  campaign text,
  test boolean not null default false,
  -- Set once MailerLite has accepted it
  synced_at timestamptz,
  sync_attempts smallint not null default 0,
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (email, interest)
);
create index signups_unsynced_idx on public.signups (created_at) where synced_at is null;
create trigger signups_touch before update on public.signups for each row execute function public.touch_updated_at();

alter table public.signups enable row level security;
revoke all on public.signups from anon, authenticated;
grant select, insert, update, delete on public.signups to service_role;
