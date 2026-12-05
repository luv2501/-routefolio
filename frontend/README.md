# Routefolio. — Frontend (`Next.js + TypeScript`)

Frontend application workspace for **Routefolio.** (*"Carving routes, creating memories."*).

- **Framework:** Next.js App Router (`src/` directory, `@/*` alias)
- **Styling:** Tailwind CSS v4 with `DESIGN.md` semantic tokens (`Deccan Forest & Limestone`)
- **Typography:** `Bricolage Grotesque` (headings/wordmark) + `Plus Jakarta Sans` (body/UI)

## Local Scripts
```bash
npm run dev      # Start Next.js development server (http://localhost:3000)
npm run lint     # Run ESLint checks
npx tsc --noEmit # Run strict TypeScript typecheck
npm run build    # Create production build
```

> Copy `.env.example` to `.env.local` when configuring local BFF connections in Milestone 2. Keep `BFF_SHARED_SECRET` strictly server-side.
