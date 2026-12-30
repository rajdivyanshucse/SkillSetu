# SKILLSETU — PHASE 41: ARCHITECTURE & INTEGRATION AUDIT

**Project:** SkillSetu — Workforce & Career Intelligence Platform  
**Phase:** 41 — Complete Architecture & Integration Audit (READ-ONLY)  
**Audit Date:** 2026-12-30  
**Scope:** Full-stack repository audit (Frontend, Node.js Backend, Python AI Microservice, Auth/Security, Database/Persistence, Taxonomy/Ingestion, Deployment, Tests, Docs)  
**Execution Policy:** Zero application source modifications, zero Git mutations, zero secret exposure, zero destructive operations.

---

## 1. Executive Summary

SkillSetu has a rich, well-modularized multi-service codebase spanning Phases 1–40 plus post-Phase 40 authentication, MongoDB adapter, and serverless deployment work. The **backend intelligence services** (Phases 21–40), **authentication + Google GIS + Nodemailer Email OTP pipeline**, and **Python FastAPI AI microservice** execute cleanly against in-memory fallback and `pytest`.

However, the audit identified **3 Critical (P0)** and **7 High (P1)** blockers that currently prevent true production readiness:
1. **PostgreSQL `User.role` Schema Mismatch (`F-P0-01`):** `backend/src/middleware/authenticate.js:40` selects `role: true` on `prisma.user.findUnique`, but `model User` in `backend/prisma/schema.prisma:88-115` has **no `role` column**. Any authenticated request against real PostgreSQL fails with a Prisma validation error, and standard user creation provides no way to provision a platform `ADMIN`.
2. **Unprotected Frontend Admin Route (`F-P0-02`):** `/admin` and `/admin/data-quality` in `src/App.jsx:177-179` are not wrapped in `<ProtectedRoute>`.
3. **Live Cloud Persistence Unconfigured (`F-P0-03`):** Live probes show `https://skill-setu-ten.vercel.app/api/v1/health` reporting `database.status: "unconfigured"` and `https://skillsetu-1-fbd1.onrender.com/api/v1/health` reporting `database.status: "disconnected"` (`environment: "development"`). In-process `MemoryStore` cannot share OTPs, sessions, or user records across serverless invocations or server restarts.
4. **Extensive Frontend-to-Backend Disconnect (`F-P1-01` & `F-P1-02`):** Only 5 files in `src/` import `src/services/api.js`. Nearly all Individual and Organization dashboard, analytics, onboarding, and settings pages remain driven by static `src/data/*.js` fixtures and `localStorage`, while the few wired components contain broken API client contracts (`TargetRoleChangesCard.jsx`, `DataQualityDashboardPage.jsx`, `RecommendationsIntelligencePage.jsx`).
5. **Runtime UI Crash on `/intelligence` (`F-P1-07`):** `ExecutiveIntelligencePage.jsx:531` renders `<ShieldCheck />` without importing `ShieldCheck` from `lucide-react`, causing an uncaught `ReferenceError` when rendered.

---

## 2. Repository Baseline

- **Branch:** `main`
- **Git Status:** Clean working tree except untracked handoff file `docs/PROJECT_MEMORYshould be deleted later.md`
- **Latest Commits (verified via `git log -n 10 --oneline`):**
  - `f226e87` — `node mailer setup for otp`
  - `1c3b6c4` — `remove demo login & signup`
  - `0b71744` — `mongo DB set up`
  - `ffd19bf` — `login fail trying to resolve`
  - `79c7b3b` — `authentication error solved`
  - `b550534` — `authentication error solved`
  - `abe5a97` — `login with google fixed`
  - `30f5925` — `login with google fixed`
  - `87c4fa6` — `Auth url setup`
  - `b77a207` — `Auth url setup`
- **Project Layout:**
  - Root Vite React 19 SPA (`src/`, `package.json`, `vite.config.js`, `vercel.json`, `api/index.js`, `Dockerfile.frontend`, `nginx/default.conf`, `docker-compose.yml`)
  - Node.js ESM Express backend (`backend/src/`, `backend/prisma/`, `backend/tests/`, `backend/Dockerfile`, `backend/package.json`)
  - Python FastAPI AI microservice (`ai-service/app/`, `ai-service/tests/`, `ai-service/requirements.txt`, `ai-service/Dockerfile`)
  - Project documentation (`docs/` — 24 Markdown files prior to this report)

---

## 3. Architecture Assessment

### 3.1 Frontend (`src/`)
- Built with React `19.2.8`, Vite `8.3.2`, Tailwind CSS `3.4.17`, Framer Motion `13.5.0`, Lucide React `1.49.0`.
- Custom path-based router (`src/router/Router.jsx`) and React Context state (`ToastProvider`, `AuthProvider`, `OnboardingProvider`, `OrganizationOnboardingProvider`).
- Centralized HTTP client (`src/services/api.js`, `ApiClient`) handles Bearer token attachment and remote/loopback base URL resolution (`resolveApiBaseUrl()`).

### 3.2 Node.js Backend (`backend/`)
- Express `4.21.2` ESM server (`backend/src/app.js`) with `trust proxy`, Helmet (`crossOriginOpenerPolicy: same-origin-allow-popups`), CORS allowlist + Chrome Private Network Access header, global/auth/admin rate limiters, request ID correlation, structured logging, Zod request validation, and centralized `errorHandler`/`notFound`.
- Modular MVC + Service architecture (`30` route files under `backend/src/routes/`, matching controllers, validators, and services).

### 3.3 Python AI Microservice (`ai-service/`)
- Stateless FastAPI + Uvicorn + Pydantic v2 service (`ai-service/app/main.py`) with `sentence-transformers` (`all-MiniLM-L6-v2` and `paraphrase-multilingual-MiniLM-L12-v2`) and PyTorch.
- Strictly isolated behind `X-AI-Service-Key` (`ai-service/app/utils/security.py`). Browser never calls FastAPI directly; Node's `AiClient` (`backend/src/services/aiClient.service.js`) enforces timeouts (`5000ms` default), circuit breaker (`5` failures → `15s` `OPEN` cooldown), retries on `GET`, and deterministic Node fallbacks when offline.

### 3.4 Architectural Boundaries & Structural Risks
- **Working Boundaries:** AI microservice isolation (`X-AI-Service-Key`), Nodemailer abstraction (`EmailService`), and centralized `ApiClient`.
- **Structural Weaknesses:**
  - `vite.config.js:11` defines a Rollup `manualChunks(id)` function on Vite 8 (Rolldown warns during build about chunk splitting/size >800 KB).
  - Unused placeholder/removed-feature files remain in `src/pages/demo/DemoHubPage.jsx`, `src/pages/dashboard/DashboardPlaceholderPage.jsx`, `src/pages/organization/OrganizationDashboardPlaceholderPage.jsx`, and `src/pages/organization/OrganizationPlaceholderPage.jsx`.
  - Duplicate `learningProgress` class member in `backend/src/config/db.js` (`1894` overwritten by `3065`).

---

## 4. Frontend Audit

Only **5 source files** in `src/` import `src/services/api.js`: `src/context/AuthContext.jsx`, `src/components/capability/TargetRoleChangesCard.jsx`, `src/pages/admin/DataQualityDashboardPage.jsx`, `src/pages/dashboard/ExecutiveIntelligencePage.jsx`, and `src/pages/dashboard/RecommendationsIntelligencePage.jsx`.

### 4.1 Public & Authentication Flows
| Area | Routes / Pages | Integration Status | Notes |
|---|---|---|---|
| Public Marketing | `/`, `/features`, `/how-it-works`, `/about`, `/contact`, `/pricing` | Functional (Static UI) | Responsive layouts; `Navbar.jsx` updated with Demo link removed (`1c3b6c4`). |
| Login & Signup | `/login`, `/signup`, `/signup/individual`, `/signup/organization` | Connected to Backend | Email/password + Google Identity Services (`useGoogleAuth.js`). Demo Evaluation block removed. |
| Email OTP & Verification | `/verify-email`, `/account-created` | Connected to Backend | Supports 6-digit OTP (`EMAIL_VERIFICATION` & `LOGIN_OTP`), countdown timer, resend cooldown. |
| Password Recovery | `/forgot-password`, `/reset-password` | Connected to Backend | Generic anti-enumeration response, OTP reset grant, new password confirmation. |

### 4.2 Individual Experience (Phases 4–8, 13–16, 30)
| Feature | Page(s) | Data Source | Status & Gaps |
|---|---|---|---|
| Individual Onboarding | `Onboarding*Page.jsx` | `OnboardingContext` + `localStorage` | User-scoped `localStorage` hydrated from `AuthContext.user`; **does not persist to `/api/v1/profile`**. |
| Dashboard Home | `DashboardHomePage.jsx` | `src/data/dashboardData.js` + `OnboardingContext` | Real name/email/avatar hydrated; KPIs, skills, and market signals are mock/derived locally rather than fetched from `/api/v1/dashboard/individual`. |
| Skill & Career Intelligence | `SkillIntelligencePage.jsx`, `CareerIntelligencePage.jsx` | `src/data/dashboardData.js` | Static/local data; `TargetRoleChangesCard.jsx` attempts `api.futureCapabilities.getRoleCapabilities` which is undefined in `api.js`, falling back to hardcoded `Docker & Containers`. |
| Skill Gaps | `SkillGapPage.jsx`, `SkillGapDetailPage.jsx` | `src/data/*.js` | Mock data; `/api/v1/intelligence/skill-gaps` unused. |
| Career Roadmap | `CareerRoadmapPage.jsx`, `RoadmapDetailPage.jsx`, `RoadmapSkillPage.jsx` | `src/data/roadmapData.js` | Mock data; Phase 40 `/api/v1/intelligence/roadmap` unused by UI. |
| Opportunities & Applications | `OpportunitiesPage.jsx`, `OpportunityDetailPage.jsx`, `SavedOpportunitiesPage.jsx`, `ApplicationsPage.jsx` | `src/data/opportunityData.js` | Mock data; `/api/v1/opportunities` & `/api/v1/applications` unused. |
| Compensation, Growth, Learning | `Compensation*Page.jsx`, `ProfessionalGrowthPage.jsx`, `Growth*Page.jsx`, `Learning*Page.jsx` | `src/data/*.js` + `src/utils/*Intelligence.js` (`localStorage`) | Local mock intelligence; unused backend APIs exist. |
| Settings & Profile | `SettingsPage.jsx`, `AccountSettingsPage.jsx`, `*SettingsPage.jsx` | `src/utils/settingsIntelligence.js` + `AuthContext` | Hydrates name/email from `user`, but saves settings to `localStorage`; simulated password/sign-out handlers in `AccountSettingsPage.jsx:53-93`. |
| Explainable Recommendations | `RecommendationsIntelligencePage.jsx` | Partial API + `DEFAULT_RECOMMENDATIONS` | Fetches `GET /api/v1/recommendations`, **but** `handleStatusChange` mutates only local state without calling `PATCH /recommendations/:id/status`. |
| Executive Intelligence | `ExecutiveIntelligencePage.jsx` | Partial API + baseline | Calls `getDemandSkills` & `getRecommendations`; `ShieldCheck` missing import throws runtime `ReferenceError` at line 531. |
| Admin Data Quality | `DataQualityDashboardPage.jsx` | Partial API + `DEFAULT_*` | Unprotected in `App.jsx`; calls nonexistent `api.admin.getSourcesSummary`/`checkSourceUpdate`; expects wrong `/health` schema; quarantine actions are local-only. |

### 4.3 Organization Experience (Phases 9–15)
| Feature | Page(s) | Data Source | Status & Gaps |
|---|---|---|---|
| Org Onboarding & Profile | `OrganizationOnboarding*Page.jsx`, `OrganizationProfilePage.jsx` | `OrganizationOnboardingContext` + `localStorage` | Not persisted to `/api/v1/organization/profile`. |
| Org Dashboard & Workforce | `OrganizationDashboardPage.jsx`, `WorkforceOverviewPage.jsx` | `src/data/*.js` | Mock data; `/api/v1/dashboard/organization` and `/api/v1/organization/workforce` unused by UI. |
| Talent Discovery & Roles | `TalentDiscoveryPage.jsx`, `CandidateDetailPage.jsx`, `TalentComparePage.jsx`, `TalentShortlistPage.jsx`, `TalentRolesPage.jsx` | `src/data/talentData.js` + `localStorage` | Local mock candidates/shortlists; backend `/api/v1/organization/talent` unused by UI. |
| Planning, Compensation, Growth, Learning, Settings | `WorkforcePlanning*Page.jsx`, `OrganizationCompensation*Page.jsx`, `OrganizationGrowth*Page.jsx`, `OrganizationLearning*Page.jsx`, `Organization*SettingsPage.jsx` | `src/data/*.js` + `localStorage` | Static/local UI workflows; backend endpoints exist but are disconnected. |

---

## 5. Authentication & Security Assessment

### 5.1 Implemented Controls (Verified via Code + Automated Suites)
- **Password Security:** Validated by Zod (`auth.validator.js`); hashed with `bcryptjs` (12 salt rounds); `passwordHash`, `failedLoginAttempts`, and `lockedUntil` stripped by `sanitizeUser`. Account lockout (`5` failures → `15m`) implemented.
- **Google Identity Services:** `POST /api/v1/auth/google` verifies Google ID tokens server-side via `google-auth-library` (`OAuth2Client.verifyIdToken` with `audience: env.google.clientId`), requires `sub`, `email`, and `email_verified === true`, and links existing email accounts without duplicating users.
- **Mandatory Email OTP:** Cryptographic 6-digit OTP (`crypto.randomInt(100000, 1000000)`) hashed with SHA-256 in `AuthOtp` (`EMAIL_VERIFICATION`, `PASSWORD_RESET`, `LOGIN_OTP`). Enforces `10m` expiry, `5` attempt lock, `60s` resend cooldown, prior OTP invalidation, constant-time `crypto.timingSafeEqual` check, and rollback invalidation if Nodemailer throws. Mandatory `LOGIN_OTP` applies to both email/password and Google login (`verify-login` requires signed challenge JWT with dedicated audience `skillsetu-login-otp-challenge`).
- **Session & JWT Security:** Short-lived access JWT (`15m`) + DB-backed `AuthSession` refresh token rotation (`7d`) with token hashing and revocation (`logout`, single session delete, password reset session revocation).
- **HTTP Security:** Helmet headers, `authRateLimiter` + `globalRateLimiter`, Zod validation middleware.

### 5.2 Security Findings & Risks
1. **Prisma `User.role` Mismatch (`F-P0-01`):** `authenticate.js:40` selects `role: true` on `prisma.user.findUnique`, and `admin.routes.js:24` / `ingestion.routes.js:21` check `req.user.role || req.tokenPayload?.role`. Because `User` in `schema.prisma` lacks `role`, real PostgreSQL queries break on every authenticated route, and no admin provisioning flow exists outside tests/memory.
2. **Unprotected Frontend `/admin` Route (`F-P0-02`):** `src/App.jsx:177-179` renders `<DataQualityDashboardPage />` without `<ProtectedRoute>` (backend `/api/v1/admin/*` still rejects unauthorized API calls with `401`/`403`, but the Admin UI page itself is publicly accessible).
3. **`GET /api/v1/future-capabilities/workforce` RBAC Gap (`F-P2-02`):** `futureCapabilityIntelligence.routes.js:32` only applies `authenticate` instead of `requireAccountType('ORGANIZATION')`.
4. **Auth Context Refresh Edge Case:** `src/context/AuthContext.jsx:109-115` relies on `userRef.current` during mount refresh; if `localStorage` lacked `skillsetu_user` while having valid tokens, `getMe` recovers it immediately after refresh.
5. **Render-time Redirect (`F-P2-03`):** `ProtectedRoute.jsx:30-37` invokes `navigate(...)` directly inside the render body when `accountType` mismatches.

---

## 6. API Inventory (`/api/v1`)

All 30 route modules in `backend/src/routes/index.js` were inspected:

| Mount Prefix | Module | Auth / RBAC | Controller & Service | Integration Status |
|---|---|---|---|---|
| `/api/v1/health`, `/health`, `/ready` | `health.routes.js` | Public | `health.controller.js` / `health.service.js` | Real (DataQuality page parses wrong shape) |
| `/api/v1/auth/*` | `auth.routes.js` | Mixed (Public + `authenticate`) | `auth.controller.js` / `auth.service.js`, `googleAuth`, `otp` | **Fully Connected to Frontend** |
| `/api/v1/profile/*` | `profile.routes.js` | `authenticate` + `INDIVIDUAL` | `profile.controller.js` / `profile.service.js` | Real backend; disconnected from UI |
| `/api/v1/skills/*` | `skill.routes.js` | `authenticate` | `skill.controller.js` / `skill.service.js` | Real backend; disconnected from UI |
| `/api/v1/intelligence/roadmap/*` | `adaptiveRoadmap.routes.js` | `authenticate` + `INDIVIDUAL` | `adaptiveRoadmap.controller.js` / `adaptiveRoadmap.service.js` | **Mounted before `/intelligence`; shadows `intelligence.routes` roadmap handlers** |
| `/api/v1/intelligence/demand/*` | `demandIntelligence.routes.js` | `authenticate` + `INDIVIDUAL` | `demandIntelligence.controller.js` | Partially called by `ExecutiveIntelligencePage` |
| `/api/v1/intelligence/capabilities/*`, `/capabilities/*`, `/individual/capabilities/*` | `capabilityIntelligence.routes.js` | `authenticate` + `INDIVIDUAL` | `capabilityIntelligence.controller.js` | Real backend; disconnected from UI |
| `/api/v1/intelligence/future-capabilities/*`, `/future-capabilities/*` | `futureCapabilityIntelligence.routes.js` | `authenticate` (`/workforce` lacks Org guard) | `futureCapabilityIntelligence.controller.js` | `TargetRoleChangesCard` fails due to missing `api.futureCapabilities` method |
| `/api/v1/intelligence/*` | `intelligence.routes.js` | `authenticate` + `INDIVIDUAL` | `intelligence.controller.js` | `/roadmap` & `/roadmap/progress` shadowed |
| `/api/v1/roadmaps/*` | `adaptiveRoadmap.routes.js` | `authenticate` + `INDIVIDUAL` | `adaptiveRoadmap.controller.js` | Alias mount; works cleanly; UI unused |
| `/api/v1/recommendations/*` | `recommendation.routes.js` | `authenticate` | `recommendation.controller.js` | Read-only fetched in UI; mutations disconnected |
| `/api/v1/opportunities/*`, `/applications/*`, `/dashboard/*` | Respective modules | `authenticate` + RBAC | Implemented controllers/services | Real backend; disconnected from UI |
| `/api/v1/ai/*` | `ai.routes.js` | `authenticate` | `ai.controller.js` / `ai.service.js` | Proxies securely to FastAPI |
| `/api/v1/organization/*` (12 modules) | `organization*.routes.js`, `department`, `workforce`, `futureSkill`, `talent`, `planning`, `compensation` | `authenticate` + `ORGANIZATION` (+ access levels) | Implemented controllers/services | Real backend (81/81 tests pass); UI disconnected |
| `/api/v1/admin/*`, `/admin/ingestion/*` | `admin.routes.js`, `ingestion.routes.js` | `authenticate` + `requirePlatformAdmin` (`ADMIN`) | `admin.controller.js`, `ingestion.controller.js` | Backend implemented; broken in real Postgres (`User.role` missing); UI contract mismatch |

---

## 7. Database & Persistence Audit

### 7.1 PostgreSQL & Prisma (`backend/prisma/schema.prisma`, `backend/src/config/db.js`)
- `schema.prisma` defines **53 models** (`provider = "postgresql"`), UUID primary/foreign keys, `binaryTargets = ["native", "rhel-openssl-3.0.x"]`, and **5 migration folders** (`20261002_demand_intelligence`, `20261002_pgvector_skill_embeddings`, `20261003_data_ingestion_pipeline`, `20261003_recommendation_engine`, `20261028_auth_google_otp`).
- **Critical Gap:** `model User` does not have `role`, breaking `authenticate.js:40` in PostgreSQL.
- **Duplicate Member:** `MemoryStore` in `backend/src/config/db.js` declares `learningProgress` twice (`1894` and `3065`), silently replacing the first implementation.
- **Raw SQL Safety:** `$queryRaw` in `db.js:4779` forwards unconditionally to `realClient.$queryRaw` with no MongoDB/MemoryStore fallback.

### 7.2 MongoDB Persistence Adapter (`backend/src/config/mongoStore.js`)
- Uses official `mongodb` driver with global cached `MongoClient` (`serverSelectionTimeoutMS: 5000`, `maxPoolSize: 10`), serialized `mongoQueue`, per-model collection sync before operations, and `bulkWrite` (`replaceOne` upserts + `$nin` deletes for non-seeded collections) after writes.
- **Persisted (`30` collections):** `users`, `individualProfiles`, `organizations`, `organizationMembers`, `departments`, `userSkills`, `experiences`, `educations`, `authSessions`, `authOtps`, `emailVerificationTokens`, `passwordResetTokens`, `authAuditLogs`, `savedOpportunities`, `applications`, `growthMilestones`, `growthProjects`, `learningProgress`, `capabilityEvidences`, `developmentRoadmaps`, `capabilityDevelopmentPlans`, `roadmapStageProgresses`, `roadmapReevaluations`, `recommendationFeedback`, `organizationSkills`, `futureSkills`, `talentShortlists`, `planningScenarios`, `planningRoadmapActions`, `organizationLearningPrograms`.
- **Unpersisted (`23` collections in `MemoryStore`):** `skills`, `roles`, `roleSkills`, `skillEmbeddings`, `opportunities`, `opportunitySkills`, `advertisedCompensations`, `learningPaths`, `learningModules`, `learningResources`, `skillDemandObservations`, `roleDemandObservations`, `demandForecasts`, `demandTrendSnapshots`, `recommendations`, `dataSources`, `datasets`, `datasetVersions`, `ingestionJobRecords`, `ingestionRecords`, `dataQualityReports`, `quarantinedRecords`, `externalTaxonomyMappings`.
- **Consequence:** Authentication, profiles, OTPs, sessions, organizations, applications, roadmaps, and planning persist cleanly across serverless cold starts when `MONGODB_URI` is set, **but** runtime-generated recommendations, O*NET/ESCO ingested taxonomies, demand forecasts, and embeddings are lost on restart unless persisted via MongoDB too or PostgreSQL is used.
- **Live Verification Status:** Neither local `.env`, Vercel, nor Render currently had `MONGODB_URI` configured during this audit (`status: "unconfigured"` / `"disconnected"`).

---

## 8. AI Intelligence Assessment

- **FastAPI Microservice (`ai-service/app/main.py`):** Exposes `/health`, `/ready`, `/ai/v1/skills/extract`, `/ai/v1/skills/normalize`, `/ai/v1/resume/analyze`, `/ai/v1/job-description/analyze`, `/ai/v1/embeddings/generate`, `/ai/v1/semantic/languages`, `/ai/v1/semantic/similarity`, `/ai/v1/semantic/skills/match`, `/ai/v1/demand/forecast`, `/ai/v1/demand/trend`, `/ai/v1/demand/validate`, `/ai/v1/recommendations/features`. Matches `aiClient.service.js` endpoints cleanly.
- **Frozen Phase 26 Recommendation Weights (Verified Unchanged):** `backend/src/services/recommendation.service.js:23-29` preserves exact weights: Skill Gap `0.30`, Role Importance `0.20`, Market Demand `0.15`, Semantic Similarity `0.10`, Emerging Velocity `0.10`, Learning Relevance `0.10`, Progress `0.05` (Sum = `1.00`).
- **Phases 38, 39, 40 Engines (Verified):** All 30 tests across `capability-intelligence.test.js`, `future-capability-intelligence.test.js`, and `adaptive-roadmap.test.js` pass (`0` failures), preserving deterministic evidence grading, anti-trend-chasing safeguards, and completion progress across roadmap re-evaluations.
- **Operational Note:** Local FastAPI responded healthy on port `8001` during Phase 25 test execution (`test-demand-intelligence.js`), while `ai-service/.env` was not created on disk (relying on `ai-service/app/config.py` defaults).

---

## 9. Taxonomy & Ingestion Assessment

- **Connectors & Security:** `onetConnector.service.js`, `escoConnector.service.js`, `downloadSecurity.service.js`, `validation.service.js`, `normalization.service.js`, `deduplication.service.js`, `quality.service.js`, and `quarantine.service.js` implement SHA-256 artifact deduplication, SSRF/Zip-Slip validation, and provenance separation (`SEEDED`, `IMPORTED`, `DERIVED`, `FORECAST`).
- **Usable Datasets in Repo:** `backend/tests/fixtures/onet/` (`5` CSVs: `occupations`, `skills`, `technology_skills`, `occupation_skills`, `alternate_titles`) and `backend/tests/fixtures/esco/` (`3` CSVs: `occupations_en`, `skills_en`, `occupationSkillRelations`) exist as test fixtures and pass `52/52` tests in `test-phase33-onet-esco-ingestion.js`.
- **Gaps:** No full production O*NET/ESCO dataset dump is seeded by default into the database (`MemoryStore` seeds baseline skills/roles only); ingested taxonomies are not persisted in `mongoStore.js`; `DataQualityDashboardPage.jsx` shows static `DEFAULT_*` data and cannot trigger live quarantine resolution.

---

## 10. Deployment & Environment Configuration Audit

### 10.1 Verified Config & Environment Presence (Names Only)
- **Root `.env`:** `VITE_API_BASE_URL` (SET), `VITE_APP_TITLE` (SET), `VITE_GOOGLE_CLIENT_ID` (SET).
- **Backend `.env`:** `PORT`, `NODE_ENV`, `CLIENT_URL`, `API_PREFIX`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN`, `EMAIL_VERIFICATION_EXPIRES_MINUTES`, `PASSWORD_RESET_EXPIRES_MINUTES`, `AUTH_COOKIE_SECURE`, `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `BODY_SIZE_LIMIT`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_TIMEOUT_MS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_SERVICE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `OTP_EXPIRY_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`, `AUTH_DEV_SHOW_OTP`, `GEMINI_API_KEY` (all SET). `MONGODB_URI` is **NOT SET**.
- **AI Service `.env`:** `MISSING_FILE` (falls back to `ai-service/app/config.py` defaults).

### 10.2 Deployment Risks
1. **Vercel (`vercel.json`, `api/index.js`):** Serverless entrypoint works (`/api/v1/health` → `200`), **but** deployed frontend (`index-BzDTEYeA.js`) still points to `https://skillsetu-1-fbd1.onrender.com` via `VITE_API_BASE_URL` in Vercel Env Vars, and Vercel backend lacks `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `JWT_*`, `SMTP_*`.
2. **Render Free Tier + Nodemailer:** Render Free Web Services block outbound SMTP ports `25`, `465`, and `587`, causing Gmail OTP failures (`500`) whenever the live frontend targets Render. Vercel serverless allows `465`/`587`, or Render requires a port-`2525` SMTP relay. Render `/api/v1/health` also currently runs with `environment: "development"` and `database.status: "disconnected"`.
3. **Docker Compose (`docker-compose.yml`):** Uses invalid key `dependsOn:` (`lines 62, 105`) instead of `depends_on:`, and contains weak hardcoded fallback secrets in compose defaults.

---

## 11. Test Execution Results

| Suite / Command | Scope | Result | Notes / Conditions |
|---|---|---|---|
| `npm run lint` (`oxlint`) | Full repo (579 files) | **PASS** (`0` errors, `1312` warnings) | Pre-existing unused-var / `ShieldCheck` / `no-dupe-class-members` warnings. |
| `npm run build` (`vite build`) | Frontend bundle (`2659` modules) | **PASS** (`0` errors, `11.89s`) | Outputs `dist/assets/index-BDew46wY.js` (1.57 MB chunk warning). |
| `.\.venv\Scripts\python.exe -m pytest -q` | Python AI service (14 test files) | **PASS** (`48 passed, 0 failed`, `2.93s`) | `2312` pytest-asyncio / starlette deprecation warnings. |
| `node --test backend/tests/*.test.js` | Phases 38, 39, 40 engines | **PASS** (`30 passed, 0 failed`, `7` suites) | Executed against `MemoryStore` (local Postgres auth rejected). |
| `node backend/src/test-auth-otp-google.js` | Auth, OTP & Google suite | **PASS** (`64 passed, 0 failed`) | Sets `env.isTest = true`; skips real SMTP; uses `MemoryStore`. |
| `node backend/src/test-auth.js` | Core Auth & Security suite | **PASS** (`50 passed, 0 failed`) | Sets `env.isTest = true`; skips real SMTP; uses `MemoryStore`. |
| `NODE_ENV=test node backend/src/test-individual-intelligence.js` | Phase 21 Individual APIs | **PASS** (`46 passed, 0 failed`) | Run under `NODE_ENV=test` to block real SMTP. |
| `NODE_ENV=test node backend/src/test-organization-intelligence.js` | Phase 22 Organization APIs | **PASS** (`81 passed, 0 failed`) | Run under `NODE_ENV=test` to block real SMTP. |
| `NODE_ENV=test node backend/src/test-ai-service.js` | Phase 23 AI integration | **PASS** (`33 passed, 0 failed`) | Run under `NODE_ENV=test`. |
| `NODE_ENV=test node backend/src/test-recommendation-engine.js` | Phase 26 Recommendation Engine | **PASS** (`33 passed, 0 failed`) | AI offline fallback verified; Phase 26 weights intact. |
| `NODE_ENV=test node backend/src/test-phase30-demo-product.js` | Phase 30 Product Polish | **PASS** (`10 passed, 0 failed`) | All deterministic checks passed. |
| `NODE_ENV=test node backend/src/test-phase33-onet-esco-ingestion.js` | Phase 33 O*NET & ESCO | **PASS** (`52 passed, 0 failed`) | Uses sample CSV fixtures in `backend/tests/fixtures/`. |
| `NODE_ENV=test node backend/src/test-demand-intelligence.js` | Phase 25 Demand & Forecasting | **FAIL** (`39 passed, 4 failed`) | Admin token setup failed (`401`) because `/auth/login` now returns `LOGIN_OTP` challenge instead of direct JWT. |
| `test-data-ingestion.js`, `test-phase34-multilingual-semantic.js`, `test-production-hardening.js`, `test-semantic-intelligence.js`, `test-end-to-end-platform.js`, `benchmark-semantic-multilingual.js` | Remaining legacy scripts | **NOT RUN** | First 4 fail the same pre-OTP `/auth/login` contract; none set `env.isTest = true` internally. |
| Live PostgreSQL / MongoDB Atlas E2E | Persistent DB tests | **NOT VERIFIED** | Local Postgres credentials rejected; `MONGODB_URI` not set. |

---

## 12. Findings Register

| ID | Sev | Module | File Path & Evidence | Observed vs Expected | Impact & Recommended Action |
|---|---|---|---|---|---|
| `F-P0-01` | **P0** | Auth / DB Schema | `backend/prisma/schema.prisma:88-115`, `backend/src/middleware/authenticate.js:40`, `backend/src/routes/admin.routes.js:24` | `authenticate` selects `role: true` on `prisma.user`, which does not exist on `User` in Prisma schema. | Breaks all authenticated requests against real PostgreSQL; blocks real Admin provisioning. Add `role` enum/field to `User` with Prisma migration or adjust admin authorization cleanly. |
| `F-P0-02` | **P0** | Frontend Security | `src/App.jsx:177-179` | `/admin` and `/admin/data-quality` render without `<ProtectedRoute>`. | Unauthenticated users can view the admin UI shell. Wrap `/admin*` with `<ProtectedRoute>` checking admin role. |
| `F-P0-03` | **P0** | Production DB | Live `/api/v1/health` on Vercel (`unconfigured`) & Render (`disconnected`, `env: development`) | No persistent DB (`MONGODB_URI` or cloud Postgres `DATABASE_URL`) active on deployed hosts. | OTPs, sessions, and users fail to persist across Vercel serverless functions or Render restarts. Configure `MONGODB_URI` (or hosted Postgres) + `NODE_ENV=production`. |
| `F-P1-01` | **P1** | Frontend Integration | `src/pages/dashboard/*.jsx`, `src/pages/organization/*.jsx`, `OnboardingContext.jsx`, `OrganizationOnboardingContext.jsx` | 40+ dashboard/onboarding pages consume `src/data/*.js` & `localStorage` instead of `src/services/api.js`. | User edits, applications, saved jobs, org data, and onboarding do not persist to DB or cross devices. Wire pages incrementally to existing `/api/v1/*` endpoints. |
| `F-P1-02` | **P1** | Frontend API Contracts | `TargetRoleChangesCard.jsx:35`, `DataQualityDashboardPage.jsx:176-225`, `RecommendationsIntelligencePage.jsx:234` | Undefined `api.futureCapabilities` / `api.admin.getSourcesSummary` calls, wrong `/health` status parsing, and local-only state updates. | Real backend data fails silently into static fallbacks and mutations never persist. Align `src/services/api.js` methods and page handlers with backend contracts. |
| `F-P1-03` | **P1** | Backend Routing | `backend/src/routes/index.js:40-41`, `intelligence.routes.js:35-37`, `api.js:161-162` | `/intelligence/roadmap` (`adaptiveRoadmapRoutes`) mounts before `/intelligence` (`intelligenceRoutes`). | Shadows `GET /intelligence/roadmap` and `PATCH /intelligence/roadmap/progress` → `404`. Consolidate or reorder route mounts. |
| `F-P1-04` | **P1** | MongoDB Adapter | `backend/src/config/mongoStore.js:21-53`, `backend/src/config/db.js:4779` | Only 30/53 collections persist in MongoDB; `$queryRaw` has no Mongo/Memory guard. | Ingested taxonomies, forecasts, embeddings, recommendations reset on restart in Mongo mode. Expand `mongoStore.js` persistence list or choose primary DB engine. |
| `F-P1-05` | **P1** | Production Email / Host | Live Vercel bundle targets Render (`skillsetu-1-fbd1.onrender.com`) | Render Free Tier blocks Gmail SMTP ports `465`/`587`; Vercel lacks backend env vars. | Live OTP emails fail on deployed site while working locally. Route Vercel frontend to Vercel `/api/v1` (removing `VITE_API_BASE_URL`) with full backend env vars, or use port `2525` SMTP relay on Render. |
| `F-P1-06` | **P1** | Docker Config | `docker-compose.yml:62,105` | Uses invalid `dependsOn:` instead of `depends_on:`, plus weak default secrets. | `docker compose` fails validation or ignores service startup ordering. Fix key to `depends_on:` and require env secrets. |
| `F-P1-07` | **P1** | Frontend Runtime | `src/pages/dashboard/ExecutiveIntelligencePage.jsx:1-35,531` | Renders `<ShieldCheck />` without importing `ShieldCheck` from `lucide-react`. | Throws `ReferenceError: ShieldCheck is not defined` on `/intelligence`. Import `ShieldCheck`. |
| `F-P2-01` | **P2** | Backend `MemoryStore` | `backend/src/config/db.js:1894,3065` | Duplicate class property `learningProgress` in `MemoryStore`. | First definition (`resourceId` + `include.resource`) is overwritten by second (`moduleId`). Merge into one unified handler. |
| `F-P2-02` | **P2** | Backend RBAC | `backend/src/routes/futureCapabilityIntelligence.routes.js:32` | `GET /workforce` has `authenticate` only (no `ORGANIZATION` check). | Individual user can hit `/workforce` route boundary. Add `requireAccountType('ORGANIZATION')`. |
| `F-P2-03` | **P2** | Frontend Routing | `src/components/auth/ProtectedRoute.jsx:30-37` | Calls `navigate(...)` during render instead of `useEffect`. | Triggers React side-effect-in-render warnings. Move redirect into `useEffect`. |
| `F-P2-04` | **P2** | Backend QA Suite | `backend/src/test-demand-intelligence.js` & 4 sibling suites | Expect direct tokens from `/auth/login` (now `LOGIN_OTP`-gated) and lack internal `env.isTest = true`. | 4/43 failures in Phase 25 suite; running without `NODE_ENV=test` triggers real SMTP emails. Update test helpers to use `verify-login` OTP and set `env.isTest = true`. |
| `F-P2-05` | **P2** | Config Consistency | `backend/src/config/env.js:60`, `backend/.env` | `env.js` reads `OTP_EXPIRES_MINUTES`; `.env` defines `OTP_EXPIRY_MINUTES`. | Custom expiry overrides in `.env` are ignored. Support both or standardize variable name. |
| `F-P2-06` | **P2** | Data / QA Polish | `vite.config.js:11`, repo lint output | 1,312 `oxlint` warnings and 1.57 MB main chunk warning. | Harder code maintenance and slower initial bundle load. Clean unused imports and configure code splitting / lazy routes. |
| `F-P3-01` | **P3** | Documentation | `README.md`, `docs/authentication.md`, `docs/deployment.md` | Mentions `/demo`, React 18, `Winston`, `scikit-learn`; omits `mongoStore` and login OTP gate. | Onboarding/operator confusion. Update docs after stabilization. |
| `F-P3-02` | **P3** | Repo Hygiene | Working tree & `ai-service/` | Untracked `docs/PROJECT_MEMORYshould be deleted later.md`; `ai-service/.env` absent. | Clutter in git status. Clean temporary file and add `ai-service/.env` locally when running AI service. |
| `F-P3-03` | **P3** | Dead Code | `src/pages/demo/DemoHubPage.jsx`, `*PlaceholderPage.jsx` | Unreachable pages left on disk after Demo/UI cleanup. | Dead bundle/maintenance surface. Remove or archive in cleanup phase. |

---

## 13. Missing Features & Incomplete Integrations

1. End-to-end backend persistence for Individual & Organization onboarding (`OnboardingContext` & `OrganizationOnboardingContext`).
2. Live frontend wiring for Individual modules (Skill Gaps, Roadmaps, Opportunities, Applications, Compensation, Growth, Learning, Account Settings password change/session revocation) and Organization modules (Workforce, Talent Discovery/Shortlist/Compare, Planning Scenarios, Compensation, Growth, Learning).
3. Full Admin Data Quality & Ingestion UI connectivity (live source stats, quarantine resolve/reject mutations, real admin authentication flow).
4. Live verified E2E execution against persistent MongoDB Atlas or PostgreSQL 16 + `pgvector`.

---

## 14. Technical Debt

- `backend/src/config/db.js` is a `4,904`-line single file combining Prisma initialization and full `MemoryStore` emulation (including duplicate `learningProgress`).
- `AccountSettingsPage.jsx` still contains `"Simulated"` placeholder handlers (`handleChangePassword`, `handleSignOut`).
- `1,312` `oxlint` warnings (mostly unused imports/variables across pages and tests) + monolithic `1.57 MB` Vite entry chunk.
- `pytest-asyncio` / Starlette `HTTP_422_UNPROCESSABLE_ENTITY` deprecation warnings (`2,312` warnings) in `ai-service`.

---

## 15. Recommended Phase 42–50 Scope (Revised From Actual Findings)

- **Phase 42 — Critical Blockers, Security & Production Infrastructure Fix:**
  - Fix `ExecutiveIntelligencePage.jsx` missing `ShieldCheck` import; protect `/admin*` in `App.jsx` & fix `ProtectedRoute` render redirect; resolve `User.role` Prisma schema vs `authenticate.js` / admin RBAC; add `requireAccountType('ORGANIZATION')` on `/future-capabilities/workforce`; fix `docker-compose.yml` `depends_on`; standardize `OTP_EXPIRES_MINUTES`; configure live `MONGODB_URI` (or hosted Postgres) + Vercel `/api/v1` Nodemailer deployment.
- **Phase 43 — API Contract Alignment, Route De-duplication & `mongoStore` Completeness:**
  - Resolve `/intelligence/roadmap` route shadowing; implement missing `api.futureCapabilities` and `api.admin.ingestion` client methods; align `/health` response contract in `DataQualityDashboardPage.jsx`; deduplicate `MemoryStore.learningProgress`; either persist remaining 23 models in `mongoStore.js` or finalize PostgreSQL/MongoDB split; update legacy backend test suites for `LOGIN_OTP` and `env.isTest = true`.
- **Phase 44 — Onboarding & Core Individual Workspace Live Wiring:**
  - Wire Individual Onboarding, `DashboardHomePage`, `SkillIntelligencePage`, `CareerIntelligencePage`, `SkillGapPage`, and `CareerRoadmapPage` to real `/api/v1/profile`, `/dashboard/individual`, `/intelligence/*`, and `/roadmaps/*` APIs (replacing `src/data/*.js` fallbacks with proper loading/error/empty states).
- **Phase 45 — Opportunities, Applications, Growth, Learning & Account Security UI:**
  - Wire Opportunities, Saved Jobs, Applications, Growth, Learning, Compensation, Recommendations status mutations, and real `AccountSettingsPage` password change / active sessions revocation to backend APIs.
- **Phase 46 — Organization Workspace Live API Wiring:**
  - Wire Organization Onboarding, Workforce Overview, Talent Discovery/Compare/Shortlist, Role Benchmarking, Planning Scenarios, Organization Growth/Learning/Compensation, and Member Management to `/api/v1/organization/*`.
- **Phase 47 — Live Database, AI Service & Ingestion E2E Verification:**
  - Execute full E2E suite with live MongoDB/PostgreSQL + FastAPI AI service + O*NET/ESCO ingestion + quarantine workflow.
- **Phase 48 — Code Quality, Bundle Splitting & Deprecation Cleanup:**
  - Remove dead placeholder/demo files, clear `oxlint` warnings, add React lazy route code-splitting (`vite.config.js`), and resolve Python Starlette/pytest deprecation warnings.
- **Phase 49 — Documentation Synchronization & Security Sign-Off:**
  - Update `README.md`, `docs/deployment.md`, `docs/authentication.md`, and run full penetration/RBAC verification.
- **Phase 50 — Release Readiness & Production Cutover.**

---

## 16. Production Readiness Assessment

| Subsystem | Status | Evidence |
|---|---|---|
| **Frontend Readiness** | **NOT READY** | Builds cleanly (`vite build`), auth/OTP UI works, **but** `/intelligence` has an unimported `ShieldCheck` crash, `/admin` lacks `<ProtectedRoute>`, and 40+ workspace pages still display static mock/`localStorage` data. |
| **Backend Readiness** | **READY WITH LIMITATIONS** | 30 route modules & Phases 21–40 services pass tests in memory (`0` errors on Phase 21/22/23/26/30/33/38–40), **but** `User.role` breaks real PostgreSQL auth and `/intelligence/roadmap` has route shadowing. |
| **Authentication Readiness** | **READY WITH LIMITATIONS** | Email/Password + Google GIS + Nodemailer 6-digit OTP + JWT rotation pass `64/64` and `50/50` tests; blocked in live deployment until Vercel `/api/v1` (or port `2525` relay) and persistent DB env vars are configured. |
| **Database Readiness** | **NOT VERIFIED / NOT READY** | Local Postgres auth rejected; live Vercel (`unconfigured`) & Render (`disconnected`) lack persistent DB; `mongoStore.js` persists 30/53 collections; Postgres `User.role` schema mismatch exists. |
| **AI Service Readiness** | **READY** | FastAPI `pytest` passes `48/48`; live local service responded healthy during Phase 25 test; `AiClient` circuit breaker and deterministic fallbacks verified. *(Requires hosting deployment if used in prod.)* |
| **Security Readiness** | **NOT READY** | Strong password/OTP/token cryptography, **but** `/admin` frontend route is unguarded, `/future-capabilities/workforce` lacks Org RBAC, `User.role` Prisma mismatch breaks real Postgres admin enforcement, and `docker-compose.yml` carries weak fallback secrets. |
| **Deployment Readiness** | **NOT READY** | Live Vercel still routes auth to Render Free Tier (blocking Gmail SMTP ports) without persistent DB env vars; `docker-compose.yml` has invalid `dependsOn:` syntax. |
| **Overall Release Readiness** | **NOT READY** | Core engine and auth logic are strong, but P0/P1 schema, security, deployment env, and frontend-backend wiring blockers remain before production release. |

---

## 17. Final Recommendation

SkillSetu **is NOT ready for production release today**, but its core backend intelligence algorithms, authentication cryptography, and Python AI microservice provide a strong foundation.

**Immediate next action:** Approve **Phase 42** to fix the P0/P1 security, runtime, route-shadowing, and deployment configuration blockers (`ShieldCheck` crash, `/admin` protection, `User.role` schema/RBAC alignment, `docker-compose.yml` `depends_on`, and live Vercel `/api/v1` + MongoDB/Nodemailer environment configuration) before wiring the remaining frontend pages to live APIs in Phases 43–46.
