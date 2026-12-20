# Laurie Hanson Books: new site

Replaces the old site in the repository root. Built with Nuxt and pre-rendered to static HTML. Requirements are in [docs/PRD.md](../docs/PRD.md).

```
npm install
npm run dev        # local preview at http://localhost:3000
npm run generate   # static build in .output/public
npm run typecheck
```

Node 22.22.3+, 24.15+ or 26+ is required.

- Book details (titles, ages, prices, status): `app/data/books.ts`
- Front page: `app/pages/index.vue`, with the shelf in `app/components/BookShelf.vue`

Only the front page is built. Links to other pages follow the PRD site map (§5.1) and show "page not found" until those pages exist.
