# PHASE 42 — CRITICAL SECURITY, RUNTIME & INFRASTRUCTURE REMEDIATION REPORT

**Project:** SkillSetu — Workforce & Career Intelligence Platform  
**Phase:** 42 — Critical Security, Runtime & Infrastructure Remediation  
**Reference Baseline:** `docs/PHASE_41_ARCHITECTURE_INTEGRATION_AUDIT.md`  
**Status:** Code & Configuration Remediations Complete and Verified Locally; External Cloud Deployment & Live Persistent DB Actions Remain Manual / Blocked  

---

## 1. Executive Summary

Phase 42 addressed all P0/P1 code-level security, runtime crash, RBAC, route-shadowing, and container/configuration defects identified in the Phase 41 audit while preserving Phase 26 recommendation weights (`30/20/15/10/10/10/5`) and Phases 38–40 intelligence engines untouched.

### Resolved in Repository
- **Platform `User.role` & PostgreSQL/Auth Alignment (`F-P0-01`):** Added `enum UserRole { USER ADMIN }` and `User.role` (`@default(USER)`) to `backend/prisma/schema.prisma`, created an idempotent PostgreSQL migration (`backend/prisma/migrations/20261230_user_role_rbac/migration.sql`), regenerated `@prisma/client`, updated `MemoryStore.user`, blocked client-supplied privilege escalation during registration/Google auth, and removed organization-membership `ADMIN` elevation from platform `requireRole()` in `backend/src/middleware/authorize.js`.
- **Frontend `/admin` Route Guarding (`F-P0-02`, `F-P2-03`):** Upgraded `src/components/auth/ProtectedRoute.jsx` with explicit `allowedRoles` enforcement (rendering a `403` access-restricted view with zero admin UI flash for non-admins) and `useEffect`-based navigation, and wrapped `/admin` and `/admin/data-quality` in `src/App.jsx` with `<ProtectedRoute allowedRoles={['ADMIN']}>`.
- **Organization RBAC & Cross-Tenant Isolation (`F-P2-02`):** Locked `GET /api/v1/future-capabilities/workforce` (and `/intelligence/future-capabilities/workforce`) behind `requireAccountType('ORGANIZATION')` and `requireOrganizationAccess('Viewer')`, and removed the unverified `req.query.organizationId || 'org-demo-1'` fallback in `futureCapabilityIntelligence.controller.js`.
- **Intelligence Roadmap Route Precedence (`F-P1-03`):** Consolidated `/intelligence/roadmap*` routing in `backend/src/routes/intelligence.routes.js` and removed the overlapping `/intelligence/roadmap` mount from `backend/src/routes/index.js` so `GET /intelligence/roadmap`, `PATCH /intelligence/roadmap/progress`, `GET /intelligence/roadmap/:roadmapId`, `/active`, and `/history` all resolve without shadowing or duplicated auth middleware.
- **Executive Intelligence Runtime Crash (`F-P1-07`):** Imported missing `ShieldCheck` icon from `lucide-react` in `src/pages/dashboard/ExecutiveIntelligencePage.jsx`, eliminating the uncaught `ReferenceError` on `/intelligence`.
- **Docker, OTP Config & Persistence Accuracy (`F-P1-06`, `F-P2-05`, `F-P0-03` code side):** Fixed invalid `dependsOn:` keys to `depends_on:` in `docker-compose.yml`, removed hardcoded `"prod-access-secret"` / `"prod-refresh-secret"` fallback strings from `docker-compose.yml`, added `OTP_EXPIRY_MINUTES` fallback support alongside `OTP_EXPIRES_MINUTES` in `backend/src/config/env.js`, and updated `backend/src/config/db.js` and `backend/src/services/health.service.js` so unconfigured/loopback production databases accurately report `unconfigured` + `persistenceMode: "ephemeral_memory"` + `503 not_ready` rather than masquerading `MemoryStore` as durable production persistence.

### Remaining External / Blocked Items
- **Live Persistent Cloud Database & Deployment Env Vars (`F-P0-03`, `F-P1-05`):** Live Vercel/Render deployment environment variables, MongoDB Atlas configuration, PostgreSQL `migrate deploy`, and SMTP relay/hosting choices cannot be changed automatically from the local repository without live credentials or dashboard access (**BLOCKED on manual operator configuration**).

---

## 2. Phase 42.1 — Prisma `User.role` & Authorization Alignment (`F-P0-01`)

### Root Cause
`backend/src/middleware/authenticate.js` selected `role: true` on `prisma.user.findUnique`, and `admin.routes.js` / `ingestion.routes.js` enforced `role === 'ADMIN'`, while `model User` in `backend/prisma/schema.prisma` lacked any `role` field and `MemoryStore.user.create` in `backend/src/config/db.js` omitted `role`. Additionally, `requireRole()` in `backend/src/middleware/authorize.js` previously checked `organizationMemberships` (`m.role`), risking confusion between an organization workspace `ADMIN` and a platform `ADMIN`.

### Implemented Changes
1. **Prisma Schema & Migration:**
   - Added `enum UserRole { USER ADMIN }` and `role UserRole @default(USER)` on `model User` in `backend/prisma/schema.prisma`.
   - Added additive migration `backend/prisma/migrations/20261230_user_role_rbac/migration.sql` creating PostgreSQL enum `"UserRole"` (idempotent `DO $$`) and adding `"role" "UserRole" NOT NULL DEFAULT 'USER'` on `"users"` without modifying or dropping existing rows.
   - Regenerated `@prisma/client` via `npm --prefix backend run prisma:generate`.
2. **MemoryStore & Service Alignment:**
   - Updated `MemoryStore.user.create` and `MemoryStore._formatUser` in `backend/src/config/db.js` so every user record defaults to `role: 'USER'` unless explicitly provisioned as `'ADMIN'`.
   - Updated `sanitizeUser` in `backend/src/services/auth.service.js` and `backend/src/services/googleAuth.service.js` to return `role: user.role || 'USER'`.
   - Hardcoded `role: 'USER'` inside `auth.service.js#register` and `googleAuth.service.js#authenticateWithGoogle` on user creation so client-supplied `role: 'ADMIN'` payloads are ignored.
3. **Centralized Platform Admin Middleware:**
   - Added `requirePlatformAdmin` in `backend/src/middleware/authorize.js` checking DB-verified `(req.user.role || '').toUpperCase() === 'ADMIN'`.
   - Replaced duplicated local `requirePlatformAdmin` definitions in `backend/src/routes/admin.routes.js` and `backend/src/routes/ingestion.routes.js` with the shared `authorize.js` middleware, removing stale JWT claim fallback (`req.tokenPayload?.role`) so DB role revocation takes effect immediately.
   - Updated `requireRole()` in `backend/src/middleware/authorize.js` to check only platform `req.user.role` and `req.user.accountType`, never elevating organization membership `ADMIN` to platform `ADMIN`.

---

## 3. Phase 42.2 — Admin Frontend Protection (`F-P0-02`, `F-P2-03`)

### Root Cause
`/admin` and `/admin/data-quality` in `src/App.jsx` rendered `<DataQualityDashboardPage />` without `<ProtectedRoute>`, and `ProtectedRoute.jsx` performed navigation synchronously during render for `allowedAccountType` mismatches without role support.

### Implemented Changes
- Updated `src/components/auth/ProtectedRoute.jsx`:
  - Added optional `allowedRoles` prop (`allowedRoles = null`).
  - Kept the loading spinner guard while `isLoading === true` so no protected component renders before `AuthContext` completes `/auth/me` verification.
  - Moved `!isAuthenticated` and `allowedAccountType` redirects cleanly into `useEffect` (resolving `F-P2-03`).
  - When `allowedRoles` is provided and authenticated `user.role` does not match (`ADMIN`), renders an explicit **Access Restricted (403) — Administrator Privileges Required** screen with a button returning to `/organization` or `/dashboard` instead of mounting `<DataQualityDashboardPage />`.
- Wrapped `/admin` and `/admin/data-quality` in `src/App.jsx` with `<ProtectedRoute allowedRoles={['ADMIN']}>`.
- Backend `/api/v1/admin/*` and `/api/v1/admin/ingestion/*` remain doubly enforced on the server via `authenticate` + `requirePlatformAdmin`.

---

## 4. Phase 42.3 — Organization RBAC & Route-Shadowing Fixes (`F-P1-03`, `F-P2-02`)

### Route-Shadowing Resolution (`F-P1-03`)
- **Before:** `backend/src/routes/index.js` mounted `/intelligence/roadmap` (`adaptiveRoadmapRoutes`) separately above `/intelligence` (`intelligenceRoutes`), causing requests to `/intelligence/roadmap` and `/intelligence/roadmap/progress` to traverse `adaptiveRoadmapRoutes` auth middleware before falling through and coupling subroute precedence across separate files.
- **After:**
  - Removed the separate `router.use('/intelligence/roadmap', adaptiveRoadmapRoutes)` mount from `backend/src/routes/index.js` while retaining `router.use('/roadmaps', adaptiveRoadmapRoutes)`.
  - Consolidated `/roadmap` routing inside `backend/src/routes/intelligence.routes.js` in exact non-shadowing order:
    1. `GET /roadmap` → `intelligenceController.getCareerRoadmap`
    2. `PATCH /roadmap/progress` → `intelligenceController.updateRoadmapProgress`
    3. `router.use('/roadmap', adaptiveRoadmapRoutes)` → `/active`, `/generate`, `/re-evaluate`, `/:roadmapId/re-evaluate`, `/:roadmapId/stages/:stageId/complete`, `/:roadmapId/history`, `/history`, `/sync-legacy`
    4. `GET /roadmap/:roadmapId` → `intelligenceController.getRoadmapById`

### Organization RBAC & Cross-Tenant Isolation (`F-P2-02`)
- **Before:** `GET /api/v1/future-capabilities/workforce` only applied `authenticate`, and `futureCapabilityIntelligence.controller.js` resolved `organizationId` from `req.user?.organizationId || req.query.organizationId || 'org-demo-1'` (`req.user.organizationId` was unset by `authenticate.js`), creating an IDOR / individual-access gap.
- **After:**
  - Added `requireAccountType('ORGANIZATION')` and `requireOrganizationAccess('Viewer')` middleware on `GET /workforce` in `backend/src/routes/futureCapabilityIntelligence.routes.js`.
  - Allowed optional `organizationId` query validation in `backend/src/validators/futureCapability.validator.js` so callers explicitly targeting an org pass schema validation **after** `requireOrganizationAccess('Viewer')` verifies active membership (blocking non-members / cross-tenant `organizationId` queries with `403 FORBIDDEN_ORGANIZATION_ACCESS`).
  - Updated `getWorkforceFutureCapabilities` in `backend/src/controllers/futureCapabilityIntelligence.controller.js` to use `req.organization?.id` exclusively (failing closed with `403` if absent, with no `'org-demo-1'` or unverified query fallback).

---

## 5. Phase 42.4 — Frontend Runtime Crash Fix (`F-P1-07`)

- Added `ShieldCheck` to the `lucide-react` named import list in `src/pages/dashboard/ExecutiveIntelligencePage.jsx`.
- Verified with `npx oxlint src/pages/dashboard/ExecutiveIntelligencePage.jsx src/components/auth/ProtectedRoute.jsx src/App.jsx` (`0` errors) and full `npm run build` (`0` errors). No other missing component imports remain in `ExecutiveIntelligencePage.jsx`.

---

## 6. Phase 42.5 — Docker, Vercel & Database Configuration Corrections

### Docker Compose (`F-P1-06`)
- Corrected `dependsOn:` → `depends_on:` on `backend` (`postgres`, `ai-service`) and `frontend` (`backend`) in `docker-compose.yml`.
- Removed hardcoded `"skillsetu-prod-access-secret-32-chars-minimum"` and `"skillsetu-prod-refresh-secret-32-chars-minimum"` fallback literals from `docker-compose.yml` so production deployments must inject secrets via `.env` / runtime environment.
- Validated Compose syntax locally with `docker compose config -q` (exit code `0`).

### Production Persistence & Health Reporting (`F-P0-03` code side, `F-P2-05`)
- Updated `checkDbConnection()` in `backend/src/config/db.js` to:
  - Detect unconfigured/loopback PostgreSQL URLs in production or Vercel (`!env.mongodbUri && (!env.databaseUrl || (isLoopbackPostgresUrl && (env.isProduction || process.env.VERCEL)))`) and report `status: 'unconfigured'`, `persistence: 'ephemeral_memory'`.
  - Log a one-time `[DB]` startup warning in production if `MemoryStore` is reached without `MONGODB_URI`, making non-persistent operation explicit.
- Updated `getSystemHealth()` and `getSystemReadiness()` in `backend/src/services/health.service.js`:
  - Production health requires `dbHealth.status === 'connected'` (`isDbPersistent`); otherwise `/api/v1/health` returns `status: 'degraded'` and `/api/v1/health/ready` returns `503` (`status: 'not_ready'`).
  - Added `database.persistent` (`boolean`) and `database.persistenceMode` (`'postgresql' | 'mongodb' | 'ephemeral_memory'`) and `dependencies.persistenceMode` without breaking existing `/health` keys.
- Updated `backend/src/config/env.js` to read `process.env.OTP_EXPIRES_MINUTES || process.env.OTP_EXPIRY_MINUTES || '10'`.

### Vercel & Render Hosting Notes
- Verified `vercel.json` (`/api/(.*)` rewrite → `/api`, SPA fallback) and `api/index.js` (`backend/src/app.js` export) + `src/services/api.js` (`resolveApiBaseUrl()` supporting `VITE_API_BASE_URL`, `VITE_API_URL`, or relative `/api/v1` when omitted on Vercel).
- No live Vercel/Render/Atlas dashboards or credentials were modified; Render Free Tier still blocks outbound SMTP ports `465`/`587` unless hosted on Vercel `/api/v1` or configured with an alternate port (`2525` via SMTP relay) / paid tier.

---

## 7. Files Modified / Added

| File | Action | Purpose |
|---|---|---|
| `backend/prisma/schema.prisma` | Modified | Added `enum UserRole { USER ADMIN }` and `User.role` field (`@default(USER)`). |
| `backend/prisma/migrations/20261230_user_role_rbac/migration.sql` | Added | Additive idempotent PostgreSQL migration for `"UserRole"` enum and `"users"."role"` column. |
| `backend/src/config/db.js` | Modified | Added `role` default in `MemoryStore.user`, production fallback warning, and `unconfigured` + `persistence` fields in `checkDbConnection()`. |
| `backend/src/config/env.js` | Modified | Added `OTP_EXPIRY_MINUTES` fallback alongside `OTP_EXPIRES_MINUTES`. |
| `backend/src/services/health.service.js` | Modified | Exposed `database.persistent` and `persistenceMode`; enforced persistent DB check for production health/readiness. |
| `backend/src/middleware/authorize.js` | Modified | Prevented org-membership `ADMIN` elevation in `requireRole()`; added centralized DB-authoritative `requirePlatformAdmin`. |
| `backend/src/routes/admin.routes.js` | Modified | Switched to shared `requirePlatformAdmin` from `authorize.js`. |
| `backend/src/routes/ingestion.routes.js` | Modified | Switched to shared `requirePlatformAdmin` from `authorize.js`. |
| `backend/src/services/auth.service.js` | Modified | Enforced `role: 'USER'` on registration and returned normalized `role` in `sanitizeUser()`. |
| `backend/src/services/googleAuth.service.js` | Modified | Enforced `role: 'USER'` on new Google user creation and included `role` in `sanitizeUser()` / Google OTP payload. |
| `backend/src/routes/index.js` | Modified | Removed overlapping `/intelligence/roadmap` mount above `/intelligence`. |
| `backend/src/routes/intelligence.routes.js` | Modified | Mounted exact `/roadmap` & `/roadmap/progress` before `adaptiveRoadmapRoutes` and parametric `/roadmap/:roadmapId`. |
| `backend/src/routes/futureCapabilityIntelligence.routes.js` | Modified | Enforced `requireAccountType('ORGANIZATION')` + `requireOrganizationAccess('Viewer')` on `/workforce`. |
| `backend/src/validators/futureCapability.validator.js` | Modified | Allowed optional `organizationId` query param in `workforceFutureCapabilitiesSchema` for verified org targeting. |
| `backend/src/controllers/futureCapabilityIntelligence.controller.js` | Modified | Resolved `organizationId` strictly from `req.organization?.id`, removing `'org-demo-1'` and raw query fallback. |
| `src/components/auth/ProtectedRoute.jsx` | Modified | Added `allowedRoles` enforcement (`403` access-restricted UI) and moved redirects into `useEffect`. |
| `src/App.jsx` | Modified | Protected `/admin` and `/admin/data-quality` with `<ProtectedRoute allowedRoles={['ADMIN']}>`. |
| `src/pages/dashboard/ExecutiveIntelligencePage.jsx` | Modified | Imported missing `ShieldCheck` icon from `lucide-react`. |
| `docker-compose.yml` | Modified | Fixed `dependsOn:` → `depends_on:` and removed weak hardcoded JWT fallback defaults. |
| `docs/PHASE_42_CRITICAL_PRODUCTION_REMEDIATION.md` | Added | This Phase 42 remediation and verification report. |

---

## 8. Test Execution Results

All tests below were run **after the final Phase 42 code edits**:

| Command | Scope | Result | Notes |
|---|---|---|---|
| `npm --prefix backend run prisma:generate` | Prisma Client v6.4.1 generation | **PASS** (exit `0`) | Schema loaded cleanly with `UserRole` enum and `User.role`. |
| `npm run lint` (`oxlint`) | Full repo (`579` files) | **PASS** (`0` errors, `1311` warnings) | Remaining warnings are pre-existing unused-var / duplicate-member warnings outside Phase 42 scope. |
| `npx oxlint src/pages/dashboard/ExecutiveIntelligencePage.jsx src/components/auth/ProtectedRoute.jsx src/App.jsx` | Modified frontend files | **PASS** (`0` errors, `25` warnings) | Zero undefined JSX symbols (`ShieldCheck` resolved). |
| `npm run build` (`vite build`) | Production frontend (`2659` modules) | **PASS** (exit `0`, `13.58s`) | Chunk size warning (`index-Da9S0Yzj.js`, `1,570.10 kB`). |
| `docker compose config -q` | Docker Compose YAML schema | **PASS** (exit `0`) | `depends_on` and environment interpolation valid. |
| `Push-Location ai-service; .\.venv\Scripts\python.exe -m pytest -q` | Python AI FastAPI suite (14 test files) | **PASS** (`48 passed`, `2312` deprecation warnings) | All AI inference, multilingual, & forecasting unit tests pass. |
| `$env:NODE_ENV='test'; node backend/src/test-auth-otp-google.js` | Auth + OTP + Google GIS | **PASS** (`64 passed, 0 failed`) | Runs with `env.isTest = true` and `MemoryStore`. |
| `node backend/src/test-auth.js` | Core Auth & Security (Phase 20) | **PASS** (`50 passed, 0 failed`) | Internal `env.isTest = true`; requires `NODE_ENV=development` (default `.env`) for `devVerificationToken` / `devResetToken` (`12` assertions fail if `NODE_ENV=test` overrides `env.isDevelopment` externally — pre-existing `F-P2-04`). |
| `$env:NODE_ENV='test'; node --test backend/tests/*.test.js` | Phases 38, 39, 40 intelligence suites | **PASS** (`30 passed, 0 failed`, `7` suites) | Phase 38–40 invariants and progress preservation verified intact. |
| `$env:NODE_ENV='test'; node backend/src/test-individual-intelligence.js` | Phase 21 Individual Intelligence | **PASS** (`46 passed, 0 failed`) | Runs against `MemoryStore`. |
| `$env:NODE_ENV='test'; node backend/src/test-organization-intelligence.js` | Phase 22 Organization Intelligence | **PASS** (`81 passed, 0 failed`) | Runs against `MemoryStore`. |
| `$env:NODE_ENV='test'; node backend/src/test-ai-service.js` | Phase 23 AI Client & Circuit Breaker | **PASS** (`33 passed, 0 failed`) | Runs against `MemoryStore`. |
| `$env:NODE_ENV='test'; node backend/src/test-recommendation-engine.js` | Phase 26 Recommendation Engine | **PASS** (`33 passed, 0 failed`) | Frozen `30/20/15/10/10/10/5` weights preserved. |
| `$env:NODE_ENV='test'; node backend/src/test-phase30-demo-product.js` | Phase 30 Demo & Product Checks | **PASS** (`10 passed, 0 failed`) | Deterministic checks pass. |
| `$env:NODE_ENV='test'; node backend/src/test-phase33-onet-esco-ingestion.js` | Phase 33 O*NET / ESCO Ingestion | **PASS** (`52 passed, 0 failed`) | Uses local CSV fixtures. |
| `$env:NODE_ENV='test'; node backend/src/test-demand-intelligence.js` | Phase 25 Demand & Forecasting | **FAIL** (`39 passed, 4 failed`) | Pre-existing failure (`F-P2-04`): test helper expects direct JWT from `/auth/login` (now `LOGIN_OTP`-gated) on admin forecast rebuild endpoints. |
| `$env:NODE_ENV='test'; node .../scratch/verify_phase42.mjs` | Targeted Phase 42 security, routing & DB-status checks | **PASS** (`8/8` checks) | Verified all scenarios listed in Section 9 below. |

---

## 9. Security Verification

Targeted verification (`verify_phase42.mjs`) directly verified all required security & routing boundaries against the Express application:
1. **Privilege Escalation Prevention:** Submitting `role: 'ADMIN'` during `/auth/register` still provisions `user.role === 'USER'`; `/auth/me` reflects `role === 'USER'`.
2. **Organization vs Platform Admin Separation:** Organization founder (`OrganizationMember.role === 'ADMIN'`) retains `user.role === 'USER'`, is rejected (`403`) by `requireRole('ADMIN')`, and receives `403 FORBIDDEN_ADMIN_ACCESS` on `/api/v1/admin/metrics` and `/api/v1/admin/ingestion/sources`.
3. **Explicit Platform Admin Access:** Explicitly updating `user.role = 'ADMIN'` via server-side data layer grants `200 OK` on `/api/v1/admin/metrics` and `/api/v1/admin/ingestion/sources`.
4. **Organization Isolation (`/future-capabilities/workforce` & `/intelligence/future-capabilities/workforce`):**
   - Unauthenticated → `401 AUTH_TOKEN_REQUIRED`
   - `INDIVIDUAL` user → `403 FORBIDDEN_ACCOUNT_TYPE`
   - `ORGANIZATION` user A querying Org B (`?organizationId=<orgBId>`) → `403 FORBIDDEN_ORGANIZATION_ACCESS`
   - `ORGANIZATION` user A querying own workspace → `200 OK`
5. **Unauthenticated Endpoint Protection:** `/admin/metrics`, `/intelligence/roadmap`, `/intelligence/roadmap/active`, `/future-capabilities/workforce` all reject unauthenticated requests with `401`.
6. **Non-Shadowed Intelligence Roadmap Routing:** `/intelligence/roadmap` (`200`), `/intelligence/roadmap/active` (`200`), `/intelligence/roadmap/history` (`200`), `/intelligence/roadmap/:roadmapId` (`200` with `roadmapId`), and `PATCH /intelligence/roadmap/progress` (`200`) all execute their respective handlers without shadowing.
7. **Production Unconfigured DB Accuracy:** Under `NODE_ENV=production` with no `MONGODB_URI` or managed `DATABASE_URL`, `/api/v1/health` returns `status: 'degraded'`, `database.status: 'unconfigured'`, `database.persistent: false`, `database.persistenceMode: 'ephemeral_memory'`, and `/api/v1/health/ready` returns HTTP `503` (`SYSTEM_NOT_READY`, `ready: false`, `status: 'not_ready'`).

---

## 10. Remaining Findings (From Phase 41 Audit)

| Finding | Severity | Status After Phase 42 | Target Future Phase |
|---|---|---|---|
| `F-P0-03` Live Cloud DB Unconfigured | **P0** | Code/health accurately report unconfigured state; **live Vercel/Render DB env vars still require manual setup**. | Manual Ops + Post-config smoke test |
| `F-P1-01` Extensive Frontend-to-Backend Disconnect | **P1** | Open (40+ workspace/onboarding pages still use static `src/data/*.js` / `localStorage`). | Phases 44–46 |
| `F-P1-02` Frontend API Contract Mismatches | **P1** | Open (`api.futureCapabilities`, `api.admin.getSourcesSummary`, `DataQualityDashboardPage`, `RecommendationsIntelligencePage`). | Phase 43 |
| `F-P1-04` `mongoStore.js` 30/53 Collections & `$queryRaw` | **P1** | Open (`23` catalog/intelligence/ingestion models remain in-memory only when using MongoDB adapter). | Phase 43 |
| `F-P1-05` Deployed Email / Vercel-to-Render Routing | **P1** | Open until Vercel env vars & hosting decision are applied by developer. | Manual Ops |
| `F-P2-01` Duplicate `MemoryStore.learningProgress` | **P2** | Open in `backend/src/config/db.js`. | Phase 43 |
| `F-P2-04` Legacy Auth Helpers in 5 Backend Test Scripts | **P2** | Open (`test-demand-intelligence.js` `4/43` fail on `LOGIN_OTP`). | Phase 43 |
| `F-P2-06` Lint Warnings (`1311`) & Vite Chunk Size (`1.57 MB`) | **P2** | Open. | Phase 43 / Polish |
| `F-P3-01`..`F-P3-03` Docs, Temp File & Dead Page Cleanup | **P3** | Open. | Documentation / Cleanup Phase |

---

## 11. Manual Deployment Actions Required (Developer)

Perform these actions directly in your cloud dashboards (never commit secret values into Git):

1. **Choose Persistent Database & Configure Env Vars (Vercel & Render):**
   - **MongoDB Atlas mode:** Ensure MongoDB Atlas Network Access permits serverless egress (`0.0.0.0/0` only if required by Vercel/Render dynamic IPs with strong Atlas DB credentials), then set `MONGODB_URI`, `MONGODB_DB_NAME`, and `NODE_ENV=production` in **Vercel Project Environment Variables** (and Render if kept active).
   - **OR Managed PostgreSQL mode:** Provision a managed PostgreSQL instance (`DATABASE_URL` non-localhost), run `npx --prefix backend prisma migrate deploy` (which applies `20261230_user_role_rbac` along with prior migrations), and configure `DATABASE_URL` + `NODE_ENV=production`.
2. **Vercel Unified Full-Stack vs Render Email Constraints (`F-P1-05`):**
   - If using **Vercel serverless** (`/api/v1`) as primary backend: remove/unset `VITE_API_BASE_URL` (or set it to `/api/v1`) in Vercel frontend settings and configure all required backend env vars (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `CLIENT_URL`, `CORS_ORIGINS`, `MONGODB_URI`) in Vercel, then redeploy.
   - If continuing to host backend on **Render Free Tier**: either configure an SMTP provider supporting TLS on port `2525` (ports `465`/`587` are blocked on Render Free Tier) or upgrade tier / move API traffic to Vercel serverless.
3. **Provisioning Platform Administrators:**
   - Platform admins must be promoted explicitly via database update (`role = 'ADMIN'` in `users` collection/table), never via registration or organization ownership.
4. **Live Smoke Check After Cloud Env Update:**
   - Verify `GET /api/v1/health` reports `status: "healthy"`, `database.status: "connected"`, `database.persistent: true`, and `GET /api/v1/health/ready` returns `200` `"ready"`.

---

## 12. Phase Completion Assessment

| Sub-Phase | Task | Outcome | Notes |
|---|---|---|---|
| **42.1** | Prisma `User.role` & Auth Alignment | **COMPLETED** | Verified against Prisma generate, auth suites, and `verify_phase42.mjs`. *(PostgreSQL `migrate deploy` awaits hosted Postgres DB.)* |
| **42.2** | Admin Frontend Route Protection | **COMPLETED** | `/admin` and `/admin/data-quality` wrapped in `<ProtectedRoute allowedRoles={['ADMIN']}>`; verified build/lint clean. |
| **42.3** | Organization RBAC & Route Shadowing | **COMPLETED** | `/intelligence/roadmap*` consolidated cleanly; `/future-capabilities/workforce` locked to Org members and cross-tenant isolated (`8/8` checks). |
| **42.4** | Executive Intelligence Runtime Crash | **COMPLETED** | `ShieldCheck` imported; `oxlint` `0` errors and `vite build` clean. |
| **42.5** | Docker, Vercel & DB Unconfigured Handling | **PARTIALLY COMPLETED / EXTERNAL OPS BLOCKED** | Code/Compose fixes complete (`docker compose config` passes, `/health/ready` returns `503` unconfigured in prod); live cloud persistence verification **BLOCKED** pending developer dashboard env configuration in Vercel/Render/MongoDB Atlas. |
| **42.6** | Regression & Security Verification | **COMPLETED (LOCAL)** | Lint, Vite build, Docker config, AI `pytest` (`48/48`), Auth/OTP (`64/64`), Core Auth (`50/50`), Phases 38–40 (`30/30`), Phases 21/22/23/26/30/33, and Phase 42 `8/8` checks executed post-edit (`test-demand-intelligence.js` `39/43` retains pre-existing `F-P2-04`). |
