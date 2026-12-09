# SPEC-001-mvp — shien-friends

## 1. Scope

### IN (MVP)
- **Auth & Roles**: Email/password registration and login via Auth.js (Credentials provider, JWT session) with roles `NGO_ADMIN`, `SPONSOR`, `DONOR`.
- **Organizations & Sponsor Profiles**: `NGO_ADMIN` creates/manages an organization; `SPONSOR` manages a company profile.
- **Projects & Needs**: `NGO_ADMIN` creates, edits, and publishes/closes Projects (`type: EVENT | PROJECT`) with dates, location, description, and typed Needs (`MONEY`, `SWAG`, `SPEAKER`, `IN_KIND`, `VENUE`, `CLASSES_TUTORING`).
- **Public Feed & Detail**: Public `/projects` feed (filter by `type`, `contributionType`, search `q`) and `/projects/[id]` detail page showing progress per Need (`committed`, `fulfilled`, `remaining`, `percentCovered`).
- **Contributions**: `SPONSOR` and `DONOR` offer contributions to a specific Need or to the project in general (`need_id = null`). `MONEY` is pledge-only (`amount_cents`, `currency`) and UI displays `"Donation pledge; the NGO will contact you."`.
- **Contribution State Machine**: `OFFERED → ACCEPTED → FULFILLED`, `OFFERED → REJECTED`, `OFFERED → CANCELLED`, `ACCEPTED → CANCELLED` (pure logic in `src/services/contributions.ts`).
- **Privacy**: Contributor contact details (`email`) are visible only to the contributor themselves and the owning project's `NGO_ADMIN`—never in public endpoints or to other donors/sponsors.
- **Allowed Libraries**: `next`, `react`, `react-dom`, `tailwindcss`, `drizzle-orm`, `pg`, `zod`, `next-auth`, `bcryptjs`; devDeps: `typescript`, `drizzle-kit`, `vitest`, `@playwright/test`, `eslint`, `eslint-config-next`, `tsx`, `@types/pg`, `@types/bcryptjs`, `@types/node`, `@types/react`.

### OUT (Explicitly Excluded)
- Real payments, payment gateways, or storing/logging card or bank account data.
- Chat or in-app direct messaging.
- Push notifications, email sending, or webhooks.
- Analytics dashboard, exports, or tax receipts.
- OAuth/social login, file/image uploads, comments, or multi-language i18n.

---

## 2. Data Model & Endpoints

### PostgreSQL Enums
- `user_role`: `NGO_ADMIN`, `SPONSOR`, `DONOR`
- `org_member_role`: `OWNER`, `ADMIN`
- `project_type`: `EVENT`, `PROJECT`
- `project_status`: `DRAFT`, `PUBLISHED`, `CLOSED`
- `contribution_type`: `MONEY`, `SWAG`, `SPEAKER`, `IN_KIND`, `VENUE`, `CLASSES_TUTORING`
- `contribution_status`: `OFFERED`, `ACCEPTED`, `REJECTED`, `CANCELLED`, `FULFILLED`

### SQL Tables (Drizzle ORM)

| Table | Columns & Constraints | Indexes |
|---|---|---|
| `users` | `id uuid PK default gen_random_uuid()`, `email text NOT NULL UNIQUE`, `password_hash text NOT NULL`, `name text NOT NULL`, `role user_role NOT NULL`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `UNIQUE(email)` |
| `organizations` | `id uuid PK default gen_random_uuid()`, `name text NOT NULL`, `slug text NOT NULL UNIQUE`, `description text NOT NULL default ''`, `contact_email text NOT NULL`, `website text`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `UNIQUE(slug)` |
| `organization_members` | `id uuid PK default gen_random_uuid()`, `organization_id uuid NOT NULL FK→organizations(id) ON DELETE CASCADE`, `user_id uuid NOT NULL FK→users(id) ON DELETE CASCADE`, `member_role org_member_role NOT NULL default 'ADMIN'`, `created_at timestamptz NOT NULL default now()` | `UNIQUE(organization_id, user_id)`, `(organization_id)`, `(user_id)` |
| `sponsor_profiles` | `id uuid PK default gen_random_uuid()`, `user_id uuid NOT NULL UNIQUE FK→users(id) ON DELETE CASCADE`, `company_name text NOT NULL`, `website text`, `description text NOT NULL default ''`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `UNIQUE(user_id)` |
| `projects` | `id uuid PK default gen_random_uuid()`, `organization_id uuid NOT NULL FK→organizations(id) ON DELETE CASCADE`, `type project_type NOT NULL`, `status project_status NOT NULL default 'PUBLISHED'`, `title text NOT NULL`, `description text NOT NULL`, `location text NOT NULL`, `starts_at timestamptz`, `ends_at timestamptz`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `(organization_id)`, `(status, type)`, `(created_at DESC)` |
| `needs` | `id uuid PK default gen_random_uuid()`, `project_id uuid NOT NULL FK→projects(id) ON DELETE CASCADE`, `type contribution_type NOT NULL`, `description text NOT NULL`, `target_quantity int CHECK (> 0)`, `target_amount_cents int CHECK (> 0)`, `currency char(3)`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `(project_id)`, `(type)` |
| `contributions` | `id uuid PK default gen_random_uuid()`, `project_id uuid NOT NULL FK→projects(id) ON DELETE CASCADE`, `need_id uuid NULL FK→needs(id) ON DELETE SET NULL`, `contributor_id uuid NOT NULL FK→users(id) ON DELETE CASCADE`, `type contribution_type NOT NULL`, `status contribution_status NOT NULL default 'OFFERED'`, `quantity int CHECK (> 0)`, `amount_cents int CHECK (> 0)`, `currency char(3)`, `notes text NOT NULL default ''`, `created_at timestamptz NOT NULL default now()`, `updated_at timestamptz NOT NULL default now()` | `(project_id, status)`, `(need_id, status)`, `(contributor_id)` |

Need progress calculation: `committed = SUM(ACCEPTED + FULFILLED)`, `fulfilled = SUM(FULFILLED)`, `remaining = MAX(0, target - committed)`.

### API Endpoints (`src/app/api/**`)

| Method & Route | Zod Schema (`src/lib/schemas/*`) | Allowed Roles | Notes |
|---|---|---|---|
| `POST /api/auth/register` | `registerSchema` | Public | Creates user (`email`, `password`, `name`, `role`) |
| `GET/POST /api/auth/[...nextauth]` | `loginSchema` (Auth.js) | Public | Credentials sign-in / sign-out / session |
| `GET /api/me` | — | Authenticated | Current user + orgs or sponsor profile |
| `POST /api/organizations` | `createOrganizationSchema` | `NGO_ADMIN` | Creates org + `OWNER` membership |
| `GET /api/organizations/mine` | — | `NGO_ADMIN` | Lists caller's organizations |
| `PUT /api/sponsor-profile` | `upsertSponsorProfileSchema` | `SPONSOR` | Creates/updates caller's sponsor profile |
| `GET /api/projects` | `listProjectsQuerySchema` | Public | Lists `PUBLISHED` projects with filters; no donor PII |
| `POST /api/projects` | `createProjectSchema` | `NGO_ADMIN` (org member) | Creates project + optional initial `needs[]` |
| `GET /api/projects/[id]` | `uuidParamSchema` | Public (`PUBLISHED`) / Owning `NGO_ADMIN` | Project + needs with progress; no donor emails |
| `PATCH /api/projects/[id]` | `updateProjectSchema` | `NGO_ADMIN` (owning org) | Updates fields or status (`DRAFT`/`PUBLISHED`/`CLOSED`) |
| `POST /api/projects/[id]/needs` | `createNeedSchema` | `NGO_ADMIN` (owning org) | Adds a Need to a project |
| `DELETE /api/projects/[id]/needs/[needId]` | `needParamSchema` | `NGO_ADMIN` (owning org) | Deletes a Need |
| `POST /api/projects/[id]/contributions` | `createContributionSchema` | `SPONSOR`, `DONOR` | Creates `OFFERED` contribution (to a Need or general) |
| `GET /api/projects/[id]/contributions` | `listContributionsQuerySchema` | `NGO_ADMIN` (owning org) | Lists contributions with contributor contact email |
| `GET /api/contributions/mine` | `listContributionsQuerySchema` | `SPONSOR`, `DONOR` | Lists caller's own contributions |
| `PATCH /api/contributions/[id]/status` | `transitionContributionSchema` | Owning `NGO_ADMIN` or Contributor | Enforces state machine & role rules |

---

## 3. Edge Cases

### Error Matrix (Typed `{ error: { code, message } }`)

| Scenario | Status | Code |
|---|---|---|
| Invalid body/query/params, missing `amount_cents`/`currency` on `MONEY`, or `need.type !== contribution.type` | `400` | `VALIDATION_ERROR` |
| Missing/expired session on protected route | `401` | `UNAUTHENTICATED` |
| User has no role, wrong role, non-owner `NGO_ADMIN`, or non-contributor trying to cancel | `403` | `FORBIDDEN` |
| Unknown ID or `DRAFT` project viewed by non-owner | `404` | `NOT_FOUND` |
| Duplicate user email or organization slug | `409` | `CONFLICT` |
| Disallowed state transition (e.g., `OFFERED → FULFILLED`, `REJECTED → ACCEPTED`, `FULFILLED → CANCELLED`) | `409` | `INVALID_TRANSITION` |
| Offering/accepting on a Need where `remaining === 0` or `project.status !== 'PUBLISHED'` | `409` | `NEED_ALREADY_COVERED` |
| Offering a `MONEY` or quantity contribution exceeding `need.remaining` (general `need_id = null` is uncapped) | `409` | `EXCEEDS_REMAINING` |
| Unexpected server error (sanitized, no PII/secrets) | `500` | `INTERNAL_ERROR` |

### Expected Empty States
- **Empty feed / zero filter matches**: `"No projects found"` with a reset-filters button.
- **Project with no needs**: `"No specific needs listed yet — general contributions are welcome"`, keeping the general contribution form active.
- **Need with 0 committed**: Progress bar at `0%` (`0 / target`).
- **Need already covered (`remaining === 0`)**: `"Covered"` badge; offer action disabled for that Need.
- **NGO dashboard (no projects / no contributions)**: Empty-state prompt with `"Create project"` CTA / `"No contributions received yet"`.
- **Contributor dashboard (no offers)**: `"You haven't offered any contributions yet"` with link to `/projects`.
- **User with no role**: Mutations return `403 FORBIDDEN`; UI redirects unauthenticated users to `/login` and shows an access-error notice if a session lacks a valid role.

---

## 4. CLI Criteria

### Setup, Build, Migration & Seed Commands
```bash
pnpm install --frozen-lockfile
cp .env.example .env            # DATABASE_URL, AUTH_SECRET, NEXTAUTH_URL
pnpm db:generate                # drizzle-kit generate
pnpm db:migrate                 # drizzle-kit migrate
pnpm db:seed                    # tsx src/db/seed.ts
```

### Mandatory Pre-PR Verification Loop
```bash
pnpm typecheck                  # tsc --noEmit
pnpm lint                       # next lint
pnpm test                       # vitest run
pnpm build                      # next build
pnpm test:e2e                   # playwright test
```

### E2E Flows & Success Criteria
1. **Public Feed & Privacy**: Open `/projects`, filter by `EVENT`, open `/projects/[id]`, assert Need progress renders and no donor emails appear in DOM or API JSON.
2. **Money Pledge & Isolation**: Sign in as `DONOR`, submit a `MONEY` pledge on a Need, assert `"Donation pledge; the NGO will contact you."` is visible, verify `OFFERED` row in `/dashboard/contributions`, then sign in as a second donor and verify the first donor's email is inaccessible.
3. **NGO Lifecycle**: Sign in as `NGO_ADMIN`, create a `PROJECT` with a Need, transition a contribution `OFFERED → ACCEPTED → FULFILLED`, assert Need progress updates and contributor email is visible only to the owning `NGO_ADMIN`.
4. **Cancel & Invalid Transition Guard**: Sign in as `SPONSOR`, offer `SWAG`, cancel (`OFFERED → CANCELLED`), verify status updates; send an illegal transition (`CANCELLED → ACCEPTED`) and assert HTTP `409` with `INVALID_TRANSITION`.
