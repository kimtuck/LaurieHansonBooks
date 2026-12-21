# Laurie Hanson Books: new site

Replaces the old site in the repository root. Built with Nuxt. Pages are produced by the server and cached by Netlify, and the catalog lives in Supabase. Requirements are in [docs/PRD.md](../docs/PRD.md), and the design is in [docs/TECHNICAL_DESIGN.md](../docs/TECHNICAL_DESIGN.md).

## Working on it

```
npm install
npm run dev          # http://localhost:3000, with an in-memory catalog unless .env points at a database
npm test             # unit, database (PGlite) and Netlify header tests
npm run test:e2e     # builds, then runs the browser tests (Playwright)
npm run typecheck    # the site, plus the tests and scripts
npm run storybook    # components on their own, at http://localhost:6006
```

Node 24 or later. Copy `.env.example` to `.env` to use a real database. The secret key is only ever read by the server.

**No Docker?** The database tests run the real migrations in PGlite, which is Postgres compiled to WebAssembly, so they need nothing installed. The full local Supabase (`supabase start`) needs Docker Desktop. It's only needed to try the site against a real database, and CI covers that.

## Where things are

| | |
|---|---|
| Catalog: titles, ages, prices, availability | The database: `supabase/migrations`. Change it with a new migration until the back office can |
| Covers, colors and testimonials | `app/components/BookCover.vue`, `app/data/books.ts`, `app/data/testimonials.ts` |
| Copy of the catalog used when the database can't be reached | `server/data/catalog-snapshot.json`, refreshed by `scripts/snapshot-catalog.ts` at each Netlify build. A test checks that it matches the migrations |
| Cache rules | `routeRules` in `nuxt.config.ts`; `shared/cache.ts`; `app/composables/useCatalog.ts` |
| Analytics | Browser: `app/plugins/analytics.client.ts`. Rules: `shared/analytics/`. Server: `server/api/events.post.ts` |
| Data access | `server/utils/store.ts` (Supabase, or memory for local use and the browser tests) |
| Storybook stories | `app/stories/`, with sample books taken from the catalog snapshot. Add a story for each new component. Analytics is left out of Storybook |

## Rules

- **Every migration that creates a function also revokes it:** `revoke execute on function public.<name>(<args>) from public, anon, authenticated;`. Postgres can't do this by default for one schema. A database test fails if any function can be run with the public key.
- Migrations only add (TECHNICAL_DESIGN §2). Apply them to live (`supabase db push`) **before** merging into `release`.
- **Marking a device as ours:** open any page with `?lhb-device=ours` to mark this browser's analytics as test. `?lhb-device=reset` clears it.

Only the front page is built so far. Links to other pages follow the PRD site map (§5.1) and show "page not found" until those pages exist.
