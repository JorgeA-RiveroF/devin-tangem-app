# AGENTS.md — Engineering Contract: shien-friends

## 0. Product
shien-friends connects NGOs/communities with sponsors and individual donors.
- An NGO publishes projects or events and declares its needs.
- Sponsor companies and individuals offer contributions to those needs.
- Contribution types: MONEY, SWAG, SPEAKER, IN_KIND, VENUE, CLASSES_TUTORING.
- Roles: NGO_ADMIN, SPONSOR, DONOR.

## 1. Framework, Stack and Boundaries
- Frontend: Next.js (App Router), TypeScript strict, Tailwind CSS.
- API: `src/app/api/**` (Zod validation) → `src/services/**` → `src/db/**` → PostgreSQL.
- ORM/migrations: Drizzle ORM. Auth: Auth.js (credentials).
- Tests: Vitest (unit/integration) and Playwright (E2E).
- Package manager: pnpm.
- Route handlers MUST NOT contain business logic or access the DB directly.
- UI components MUST NOT import anything from `src/db/**`.

## 2. Hard Stops
- DO NOT install new libraries unless they are listed in the spec.
- DO NOT use `any`, `@ts-ignore` or `@ts-expect-error` without a justifying comment.
- DO NOT process, store or log card or bank account data.
  MONEY contributions are recorded pledges, NOT real payments.
- DO NOT expose a donor's contact details to other donors.
- DO NOT commit secrets or `.env` files. Use `.env.example`.
- DO NOT modify migrations that are already merged; create a new one.
- DO NOT add features outside SPEC-001 (anti-overengineering).
- DO NOT write application code before the plan is approved.
- All external input is validated with Zod. Every endpoint returns typed errors
  `{ error: { code, message } }`.
- Every mutation checks the caller's role and ownership of the resource (authorization).
- DO NOT fall back from `TEST_DATABASE_URL` to `DATABASE_URL` in test configs or suites;
  always isolate and clean up test database records.
- Critical invariants (state transitions, need capacity, date-range updates) MUST run
  inside a transaction with row-level locks (`SELECT ... FOR UPDATE`).

## 3. Verification Loop (Mandatory pre-PR)
1. `pnpm typecheck`
2. `pnpm lint`
3. `pnpm test`
4. `pnpm build`
If anything fails: read the error, fix it and repeat. Never open a PR while red.

## 4. Conventions
- Branches: `feat/<layer>-<topic>`. Commits: Conventional Commits.
- Every PR includes: summary, commands run, and evidence (test output/screenshots).
- Before acting, read the `.agents/skills/*.md` files relevant to the task.
