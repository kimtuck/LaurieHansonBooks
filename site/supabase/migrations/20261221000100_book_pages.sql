-- Stage 2: what the book pages, the comparison and the libraries page show (PRD BK-01, CHO-01, CH-02 to CH-05, LIB-01).
-- Only adds (TECHNICAL_DESIGN §2). Facts come from PRD Appendix A, the "facts on file", and Laurie confirms them before launch.

alter table public.books
  -- Paragraphs separated by a blank line. Empty: the page shows the blurb instead
  add column description text,
  -- One line for the comparison, e.g. 'Illustrated chapter book: ...'. Empty: "to be announced"
  add column story_type text;

alter table public.editions
  -- As printed on the book, e.g. 'Hardcover'. Empty while the format isn't settled (Cara's softcover is a stand-in)
  add column binding text,
  add column publisher text,
  add column published_year smallint check (published_year between 1900 and 2100),
  -- Free text, e.g. '8.5 × 11 in'
  add column dimensions text;

-- Other places to buy or borrow an edition (CH-02 to CH-06). A book shows only the links it has (CH-05),
-- so a new seller is a new row, with no code.
create table public.retail_links (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions (id) on delete cascade,
  -- Short lowercase name, also the analytics destination, e.g. 'amazon' or 'library'
  seller text not null check (seller ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- What the link says, e.g. 'Amazon'
  label text not null check (label <> ''),
  url text not null check (url ~ '^https://[^\s]+$'),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (edition_id, seller)
);
create index retail_links_edition_id_idx on public.retail_links (edition_id);
create trigger retail_links_touch before update on public.retail_links for each row execute function public.touch_updated_at();

alter table public.retail_links enable row level security;
revoke all on public.retail_links from anon, authenticated;
grant select, insert, update, delete on public.retail_links to service_role;

-- Content, from the old site's copy (lightly edited) and PRD Appendix A
update public.books set
  description = E'Meet Karma, a golden retriever who likes to do good things. Each page pairs one short, easy phrase with a soft watercolor picture, so pre-readers can follow along and beginning readers can read it themselves.\n\n"Karma likes to play games with you." "Good Girl, Karma."\n\nIt''s a quality softcover with durable pages, made to be read again and again. It will appeal to children who love dogs, especially golden retrievers, and to anyone who has had a very special dog in their life.',
  story_type = 'Picture book: short scenes of the good things Karma does'
where slug = 'good-girl-karma';

update public.books set
  description = E'Treasure loves her best friend, Annie. One day Annie hears some sad news: her family is moving. She''s worried she won''t have any friends in the new neighborhood, and her birthday is only two weeks away.\n\nTreasure can tell that Annie is sad. She tries hard to cheer her up, but without friends it will be a very lonely birthday party. Can Treasure help Annie make new friends? Of course. Treasure has a plan!\n\nTreasure''s Gift is a fully illustrated chapter book, 36 pages in seven chapters, written for readers in first or second grade and loved by younger children when it''s read aloud. It''s a quality hardcover with durable pages, a little larger than most children''s books, so it''s easy for young hands to hold. It captures the special bond of growing up with a dog in the family.',
  story_type = 'Illustrated chapter book: Treasure helps Annie make friends after a move'
where slug = 'treasures-gift';

update public.editions set binding = 'Softcover', isbn = '9798985474619', published_year = 2022
where id = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01';

-- ISBN-13 form of 1592986234, the ISBN in the old site's Amazon link
update public.editions set binding = 'Hardcover', isbn = '9781592986231'
where id = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02';

-- Treasure's Gift's Amazon link from the old site. Good Girl, Karma's and the library catalog links wait for Laurie (Q2, Q6)
insert into public.retail_links (id, edition_id, seller, label, url, sort_order)
values ('8c4d1f2a-3b5e-4a7c-9d0f-1e2a3b4c5d01', '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02', 'amazon', 'Amazon',
        'https://www.amazon.com/Treasures-Gift-Laurie-Hanson/dp/1592986234', 10);
