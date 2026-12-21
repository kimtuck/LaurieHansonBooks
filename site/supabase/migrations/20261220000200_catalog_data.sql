-- The catalog as of 2026-12-20, moved from site/app/data/books.ts. From here on the database owns it:
-- change it with a new migration until the back office can (PRD BO-30, BO-31).
-- Fixed IDs keep test, live and the built-in snapshot (server/data/catalog-snapshot.json) in step.

insert into public.books (id, slug, title, age_from, age_to, stage_label, blurb, award, illustrator, page_count, sort_order, expected_release)
values
  ('0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a01', 'good-girl-karma', 'Good Girl, Karma', 2, 5, 'read aloud',
   'All the good things Karma does, told with one short phrase and one soft watercolor picture at a time. Softcover, 15 illustrated pages.',
   'AKC Family Book Award', null, 15, 10, null),
  ('0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a02', 'treasures-gift', 'Treasure''s Gift', 5, 8, 'new readers',
   'Annie moves to a new town just before her birthday. Can Treasure help her make a friend? Hardcover, 36 pages in seven chapters.',
   'Purple Dragonfly Award', 'Darcy Bell-Myers', 36, 20, null),
  ('0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a03', 'cara-nose-it-all', 'Cara Nose It All', 8, 18, 'tweens & teens',
   'Laurie''s first book for tweens and teens. Pre-order now and Laurie will sign your copy, with your message inside, when it''s released.',
   null, null, null, 30, '2027-03-01');

-- Cara's print format is still unknown; softcover until decided (TECHNICAL_DESIGN §4).
-- Its e-book edition is added in stage 6, when it can be sold.
insert into public.editions (id, book_id, format, availability, price_cents, preorder_price_cents, list_price_cents)
values
  ('6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01', '0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a01', 'softcover', 'available', 500, null, 1395),
  ('6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02', '0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a02', 'hardcover', 'available', 500, null, 1695),
  ('6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03', '0b1f6c1e-5a3d-4c8e-9a51-6f0d2b7c1a03', 'softcover', 'preorder', 1795, 1595, 1795);

-- Today's charge, until the owner sets the new site's (IMPLEMENTATION_PLAN §7)
insert into public.shipping_rule (id, base_cents, per_book_cents) values (1, 300, 100);

-- Limits confirmed by the owner, 2026-12-20
insert into public.settings (id, max_copies_per_order, max_dedication_length) values (1, 10, 150);
