# SkillSetu — Complete Project Memory & Engineering Handoff

Use this document as complete project context when starting a new AI / ChatGPT session so you can generate accurate prompts without losing architectural history, routes, files, or recent fixes.

> **Security Notice:** Never paste real `.env` secrets (`GOOGLE_CLIENT_SECRET`, `SMTP_PASS`, `JWT_*`, `MONGODB_URI` passwords) into public chats or commits. This file lists environment variable **names only**.

---

## 1. Platform Overview & Repository Layout

**SkillSetu** (*Workforce & Career Intelligence Platform*) is a full-stack multi-service platform connecting industry skill demand with individual and organizational capability intelligence.

### Top-Level Services & Entrypoints
- **Frontend (`/` → `src/`):** React 19 + Vite + Tailwind CSS v3 + Framer Motion + Lucide React SPA.
  - Key directories: `src/pages/`, `src/components/`, `src/context/`, `src/hooks/`, `src/services/api.js`, `src/data/`, `src/utils/`
- **Vercel Serverless API Entry (`api/index.js`, `vercel.json`):** Exposes Express app (`backend/src/app.js`) at `/api/*`, `/health`, `/ready` alongside static SPA hosting from `dist/`.
- **Backend Core API (`backend/`):** Node.js (ESM) + Express + Zod + JWT + bcryptjs + `google-auth-library` + Nodemailer + Prisma (`postgresql`) + MongoDB (`mongodb` driver adapter).
  - Key directories: `backend/src/routes/`, `backend/src/controllers/`, `backend/src/services/`, `backend/src/validators/`, `backend/src/middleware/`, `backend/src/config/`, `backend/prisma/`
- **Python AI Microservice (`ai-service/`):** FastAPI + Uvicorn + Pydantic v2 + NumPy + PyTorch + `sentence-transformers` (384-dim embeddings: `all-MiniLM-L6-v2` and `paraphrase-multilingual-MiniLM-L12-v2`).
  - Communicates **strictly server-to-server** with the Node.js backend via `X-AI-Service-Key` (never called directly by browser clients, never accesses DB directly).
- **Documentation (`docs/`):** Technical whitepapers, setup guides (`authentication.md`, `google-auth-setup.md`, `email-otp-setup.md`, `deployment.md`), and Phase 30–40 design specs.

---

## 2. Complete Phase-by-Phase Build History

### Frontend Product & UI Architecture (Phases 1–17)
- **Phase 1–2 (`src/pages/`):** Design system & public marketing site (`/`, `/features`, `/how-it-works`, `/about`, `/contact`, `/pricing`, `PublicLayout`, `Navbar`).
- **Phase 3 (`src/pages/auth/`):** Authentication UI routes (`/login`, `/signup`, `/signup/individual`, `/signup/organization`, `/verify-email`, `/account-created`, `/forgot-password`, `/reset-password`).
- **Phase 4 (`src/pages/onboarding/`, `src/components/onboarding/OnboardingContext.jsx`):** 10-step individual onboarding workflow (`/onboarding` through `/onboarding/complete`).
- **Phase 5 (`src/pages/dashboard/DashboardHomePage.jsx`, `SkillIntelligencePage.jsx`, `CareerIntelligencePage.jsx`):** Individual Career Intelligence Home, Skill Intelligence, Career Fit views, `DashboardLayout`, `DashboardSidebar`, `DashboardTopbar`.
- **Phase 6 (`SkillGapPage.jsx`, `SkillGapDetailPage.jsx`):** Skill gap diagnostic breakdown and remediation visualization.
- **Phase 7 (`CareerRoadmapPage.jsx`, `RoadmapDetailPage.jsx`, `RoadmapSkillPage.jsx`):** Interactive career roadmap and milestone tracking.
- **Phase 8 (`OpportunitiesPage.jsx`, `OpportunityDetailPage.jsx`, `SavedOpportunitiesPage.jsx`, `ApplicationsPage.jsx`):** Opportunity matching, saving, and application tracker.
- **Phase 9–10 (`src/pages/organization/`):** Enterprise Organization onboarding (`/organization/onboarding/*`), `OrganizationDashboardPage`, `WorkforceOverviewPage`, and `OrganizationProfilePage`.
- **Phase 11 (`TalentDiscoveryPage.jsx`, `CandidateDetailPage.jsx`, `TalentComparePage.jsx`, `TalentShortlistPage.jsx`, `TalentRolesPage.jsx`):** Talent discovery, side-by-side candidate comparison, and role benchmarking.
- **Phase 12 (`WorkforcePlanningPage.jsx`, `WorkforcePlanningScenariosPage.jsx`, `WorkforcePlanningRoadmapPage.jsx`):** Future skills horizon, workforce scenario planning, and roadmap actions.
- **Phase 13 (`CompensationIntelligencePage.jsx`, `OrganizationCompensationPage.jsx`):** Role, skill, and location compensation benchmarks & comparisons.
- **Phase 14 (`ProfessionalGrowthPage.jsx`, `OrganizationGrowthPage.jsx`):** Growth skills, projects, milestones, and capability growth insights.
- **Phase 15 (`LearningIntelligencePage.jsx`, `OrganizationLearningPage.jsx`):** Personalized learning recommendations, paths, catalogs, and enterprise learning programs.
- **Phase 16 (`SettingsPage.jsx`, `AccountSettingsPage.jsx`, `OrganizationSettingsPage.jsx`, etc.):** Account, profile, career, notifications, learning, opportunity, privacy, appearance, activity logs, support, and account deletion pages.
- **Phase 17:** Cross-phase UI consistency & component polish.

### Backend Core, Database, Security & AI Microservice (Phases 18–30)
- **Phase 18:** Node.js + Express backend scaffold, Helmet, CORS, health/readiness endpoints (`/health`, `/ready`, `/api/v1/health`), centralized error handling, and logging.
- **Phase 19:** Prisma PostgreSQL schema (`backend/prisma/schema.prisma`, 53 models) + hybrid `createSmartDbClient` & `MemoryStore` seed engine (`backend/src/config/db.js`).
- **Phase 20:** Auth & Security foundation (`JWT` access + refresh rotation, `bcryptjs` 12 rounds, `AuthSession`, `EmailVerificationToken`, `PasswordResetToken`, `AuthAuditLog`, RBAC, rate limiting).
- **Phase 21:** Core Individual Intelligence APIs (`/api/v1/profile`, `/skills`, `/intelligence`, `/opportunities`, `/applications`, `/dashboard`).
- **Phase 22:** Organization & Workforce Intelligence APIs (`/api/v1/organization/*`, members, departments, workforce, future-skills, talent, roles, planning, compensation, growth, learning).
- **Phase 23:** Python FastAPI AI microservice (`ai-service/`) + Node `aiClient.service.js` with `X-AI-Service-Key`, circuit breaker, timeouts, and deterministic fallback.
- **Phase 24:** Semantic Skill Matching + 384-dim Embeddings + PostgreSQL `pgvector` HNSW migration (`20261002_pgvector_skill_embeddings`).
- **Phase 25:** Demand Intelligence, Skill Trends & Forecasting (`demandIntelligence.service.js`, `demandForecast.service.js`).
- **Phase 26:** Explainable Multi-Signal Recommendation Engine (`recommendation.service.js` — **frozen deterministic weights:** Skill Gap 30%, Role Importance 20%, Market Demand 15%, Semantic Similarity 10%, Emerging Velocity 10%, Learning Priority 10%, User Progress 5%).
- **Phase 27:** Production Hardening, Observability, Metrics (`metrics.service.js`), slow-request logging, and security boundaries.
- **Phase 28:** Data Ingestion & Quality Pipeline (`backend/src/services/ingestion/` — CSV/JSON chunk import, validation, normalization, deduplication, quality reports, quarantine).
- **Phase 29:** End-to-End platform regression & real-data verification (`test-end-to-end-platform.js`).
- **Phase 30:** Executive Intelligence Synthesis (`/intelligence`), Explainable Recommendations (`/dashboard/recommendations`), and Admin Data Quality UI (`/admin/data-quality`, `test-phase30-demo-product.js`).

### Taxonomies, Multilingual Semantics & Adaptive Capability Engines (Phases 31–40)
- **Phase 33:** Official **O*NET 29.1** & **ESCO v1.2.0** occupational/skill taxonomy ingestion & external taxonomy mapping (`ExternalTaxonomyMapping`, `test-phase33-onet-esco-ingestion.js`).
- **Phase 34:** Multilingual Semantic Intelligence across English, Hindi, German, French, and Spanish using `paraphrase-multilingual-MiniLM-L12-v2` (`embedding.service.js`, `docs/semantic-intelligence.md`, `test-phase34-multilingual-semantic.js`).
- **Phase 35–36:** Release candidate capability matrix & verification (`docs/capability-matrix.md`, `docs/release-checklist.md`).
- **Phase 37:** Capability & Future Horizon Frontend Visualizations (`src/components/capability/`: `FutureCapabilityHorizon.jsx`, `FutureRelevantGaps.jsx`, `MarketSignalBadge.jsx`, `TargetRoleChangesCard.jsx`, `WorkforceCapabilityHorizon.jsx`, `AdaptiveRoadmapPreview.jsx`).
- **Phase 38:** Evidence-Based Capability Intelligence Engine (`capabilityIntelligence.service.js`, `CapabilityEvidence` model, `DEMONSTRATED` / `DEVELOPING` / `SELF_REPORTED` / `EVIDENCE_NEEDED` deterministic evaluation, `docs/capability-intelligence.md`).
- **Phase 39:** Future Capability Intelligence Engine (`futureCapabilityIntelligence.service.js`, `docs/future-capability-intelligence.md`).
- **Phase 40:** Adaptive Gap-to-Growth Roadmap Orchestration & Progress Preservation (`adaptiveRoadmap.service.js`, `DevelopmentRoadmap`, `CapabilityDevelopmentPlan`, `RoadmapStageProgress`, `RoadmapReevaluation`, `docs/adaptive-gap-to-growth.md`).

---

## 3. Recent Production Integration Work (Post-Phase 40)

All recent commits (`c86b70f` → `f226e87`) completed production authentication, deployment, MongoDB support, and UI polish:

1. **Full Real Authentication (`backend/src/services/auth.service.js`, `src/context/AuthContext.jsx`, `src/services/api.js`):**
   - Email + Password registration & login, `AuthContext` unified single source of truth, JWT access token (`15m`) + rotating refresh token (`7d`) backed by `AuthSession`, RBAC (`INDIVIDUAL` vs `ORGANIZATION`), logout & session revocation.
   - `VerifyEmailPage` and `ResetPasswordPage` query-string routing fixed in `src/router/Router.jsx` (`currentPath` separated from `currentSearch`).

2. **Google Identity Services (GIS) + Account Linking (`src/hooks/useGoogleAuth.js`, `backend/src/services/googleAuth.service.js`):**
   - Uses official Google Identity Services (`https://accounts.google.com/gsi/client`) singleton initialization and FedCM-compatible `renderButton`.
   - Backend cryptographically verifies ID tokens via `google-auth-library` (`OAuth2Client.verifyIdToken` matching `GOOGLE_CLIENT_ID`), validates `sub`, `email`, and `email_verified === true`, and safely links verified Google accounts without duplicating users.
   - Duplicate overlapping placeholder Google button removed from `LoginPage.jsx`, `IndividualSignupPage.jsx`, and `OrganizationSignupPage.jsx`.

3. **Mandatory 6-Digit Email OTP via Nodemailer (`backend/src/services/otp.service.js`, `backend/src/services/email.service.js`):**
   - Cryptographic 6-digit OTP (`crypto.randomInt`) stored only as SHA-256 hash in `AuthOtp` (never raw OTP).
   - Separate purposes: `EMAIL_VERIFICATION`, `PASSWORD_RESET`, and `LOGIN_OTP`.
   - Mandatory `LOGIN_OTP` verification + short-lived signed `loginToken` challenge enforced for **both** Email+Password login and Google Sign-In (`POST /api/v1/auth/otp/verify-login`).
   - Enforces 10-minute expiry, max 5 failed attempts, 60-second resend cooldown, previous OTP invalidation, and automatic OTP invalidation if Nodemailer email dispatch throws an error.
   - `EmailService` uses **Nodemailer** (`nodemailer`) exclusively with IPv4 forcing (`family: 4`), timeouts, quote-stripping for env vars, `smpt.gmail.com` typo correction, and port `587` STARTTLS fallback for Gmail. Automated tests (`env.isTest`) skip real SMTP so tests do not trigger bounce emails.

4. **Authenticated User Profile Sync (`src/components/onboarding/OnboardingContext.jsx`, `src/data/dashboardData.js`, dashboard components):**
   - Removed stale hardcoded mock names (`"Rahul"` / `"Rahul Sharma"` / `"Arjun Mehta"`) from `DashboardHeader`, `DashboardSidebar`, `DashboardTopbar`, `ProfileSummaryCard`, `AccountSettingsPage`, and `ProfilePreviewModal`.
   - Scoped onboarding `localStorage` per `user.id`, hydrated real Google/registered name, email, avatar photo (`<img>` with `referrerPolicy="no-referrer"` + initials fallback), and ensured `googleAuth.service.js` populates `IndividualProfile.fullName` for existing Google users too.

5. **MongoDB Persistence Adapter (`backend/src/config/mongoStore.js`, `backend/src/config/db.js`):**
   - Installed official `mongodb` driver in `backend/` so SkillSetu works persistently with MongoDB Atlas (`MONGODB_URI`, optional `MONGODB_DB_NAME`) **without needing PostgreSQL** (while preserving PostgreSQL/Prisma compatibility if `DATABASE_URL` is configured).
   - Serverless-safe sync/persist queue syncs users, profiles, organizations, OTPs, verification/reset tokens, sessions, audit logs, and mutable workspace collections to MongoDB on every read/write and updates `/api/v1/health` to report `"provider": "mongodb"`.

6. **Vercel Serverless, Render CORS & Deployment Fixes (`api/index.js`, `vercel.json`, `backend/src/app.js`, `src/services/api.js`):**
   - Added `api/index.js` and `vercel.json` (`/api/(.*)` → `/api`, SPA fallback rewrite, `prisma:generate` build command, `rhel-openssl-3.0.x` binaryTarget in `schema.prisma`).
   - Added `trust proxy`, `https://skill-setu-ten.vercel.app` CORS allowlist, Chrome Private Network Access header handling, and `crossOriginOpenerPolicy: 'same-origin-allow-popups'` for Google popups.
   - `resolveApiBaseUrl()` in `src/services/api.js` ignores loopback `VITE_API_*` values when running on deployed hosts, auto-appends `/api/v1` to bare origin URLs (e.g. `https://...onrender.com`), and safely splits accidental `||` values in `.env`.

7. **Removed Demo UI Sections (Commit `1c3b6c4`):**
   - Removed `"Demo Evaluation Accounts"` (`Demo Individual` / `Demo Organization` buttons) from `LoginPage.jsx`, `"Demo Mode"` navbar link (`Navbar.jsx`), `/demo*` routes (`App.jsx`), `"Demo Sandbox"` (`DataQualityDashboardPage.jsx`), and `"Launch Demo Mode"` (`ExecutiveIntelligencePage.jsx`).

---

## 4. Environment Variables Reference (Names Only)

### Frontend (Root `.env` / Vercel Env Vars)
- `VITE_API_BASE_URL` — Leave **unset/deleted** on Vercel to use Vercel's built-in `/api/v1` serverless backend; set `http://localhost:5000/api/v1` for local dev.
- `VITE_GOOGLE_CLIENT_ID` — Public Google OAuth Web Client ID (must match backend `GOOGLE_CLIENT_ID`; **never** put `GOOGLE_CLIENT_SECRET` in `VITE_*`).

### Backend (`backend/.env` / Vercel / Render Env Vars)
- **Server & CORS:** `PORT`, `NODE_ENV` (`production` on live), `CLIENT_URL`, `CORS_ORIGINS`, `API_PREFIX` (`/api/v1`)
- **Database (Use MongoDB OR Postgres):**
  - MongoDB: `MONGODB_URI`, `MONGODB_DB_NAME` (default `skillsetu`)
  - Postgres (if used): `DATABASE_URL`
- **JWT & Security:** `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN` (`15m`), `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN` (`7d`), `AUTH_COOKIE_SECURE`
- **Google Auth:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (kept backend-only)
- **Nodemailer SMTP:** `SMTP_SERVICE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
  - *Hosting constraint:* **Render Free Tier blocks outbound SMTP ports `465` and `587`** (so Gmail SMTP fails on Render Free Tier unless using Vercel `/api/v1` or a port-`2525` SMTP relay with `SMTP_SERVICE` blank).
- **OTP:** `OTP_EXPIRY_MINUTES` (or `OTP_EXPIRES_MINUTES`), `OTP_MAX_ATTEMPTS` (`5`), `OTP_RESEND_COOLDOWN_SECONDS` (`60`), `AUTH_DEV_SHOW_OTP` (`true` locally, `false` in production)
- **AI Service Connection:** `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_TIMEOUT_MS`

### Python AI Microservice (`ai-service/.env`)
- `AI_SERVICE_HOST` (`127.0.0.1` local, `0.0.0.0` in Docker/cloud), `AI_SERVICE_PORT` (`8001`), `NODE_BACKEND_URL`, `AI_SERVICE_API_KEY` (must match backend `AI_SERVICE_API_KEY`), `ENVIRONMENT`, `LOG_LEVEL`, `MAX_TEXT_LENGTH` (`50000`)

---

## 5. Key API Endpoints Overview (`/api/v1`)

- **Auth:** `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/otp/verify-email`, `/auth/otp/verify-login`, `/auth/otp/verify-password-reset`, `/auth/otp/resend`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `GET/DELETE /auth/sessions`
- **Individual Intelligence:** `/profile`, `/skills`, `/intelligence`, `/intelligence/demand`, `/intelligence/capabilities`, `/intelligence/future-capabilities`, `/intelligence/roadmap`, `/roadmaps`, `/recommendations`, `/opportunities`, `/applications`, `/dashboard`
- **Organization Intelligence:** `/organization`, `/organization/members`, `/organization/departments`, `/organization/future-skills`, `/organization/talent`, `/organization/roles`, `/organization/planning`, `/organization/compensation`, `/organization/growth`, `/organization/learning`, `/organization/intelligence/demand`, `/organization/recommendations`
- **Admin / Ingestion / AI / Health:** `/health`, `/ai/*`, `/admin/*`, `/admin/ingestion/*`

---

## 6. Architectural Invariants (Rules for Future Prompts)

1. **Do not modify deterministic recommendation weights (Phase 26: 30/20/15/10/10/10/5)** or **Phase 38/39/40 capability/future/roadmap rules** unless explicitly asked.
2. **Never store or log raw OTPs or passwords**, never return `passwordHash`, and never verify Google login without backend `verifyIdToken`.
3. **Browser must never call Python `ai-service` directly** — always proxy through Node.js with `X-AI-Service-Key`.
4. **Never commit `.env` files** (`.gitignore` excludes `.env`, `.env.*`, `*.env` while preserving `*.env.example`).
5. **Key Verification Commands:**
   - Frontend lint & build: `npm run lint` and `npm run build`
   - Backend auth & OTP tests: `node backend/src/test-auth-otp-google.js` and `node backend/src/test-auth.js`

---

## 7. Current Deployment Checklist & Pending Config

- Code changes through commit `f226e87` (`node mailer setup for otp`) are already in Git.
- To run **Gmail + Nodemailer + MongoDB** live on Vercel (`https://skill-setu-ten.vercel.app`):
  1. Allow `0.0.0.0/0` in MongoDB Atlas Network Access.
  2. In **Vercel → Project Settings → Environment Variables**, delete `VITE_API_BASE_URL` (so frontend calls `/api/v1`) and set `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SMTP_*`, `EMAIL_FROM`, `NODE_ENV=production`, `AUTH_DEV_SHOW_OTP=false`, then redeploy Vercel.

---

## 8. Ready-to-Use Prompt Starter for ChatGPT / New AI Chat

Copy-paste this along with the sections above into your new chat:

> "I am working on the **SkillSetu** repository (`React + Vite + Tailwind`, `Node.js + Express + MongoDB/Prisma`, `Python FastAPI ai-service`). Above is the complete verified memory of Phases 1–40 and our post-Phase 40 Auth (Google GIS + Nodemailer Email OTP), MongoDB persistence adapter (`backend/src/config/mongoStore.js`), Vercel serverless setup (`api/index.js`), and Demo UI removal. Preserve all Phase 26/38/39/40 intelligence invariants and security rules. My next goal is: **[DESCRIBE YOUR NEXT TASK HERE]**."
