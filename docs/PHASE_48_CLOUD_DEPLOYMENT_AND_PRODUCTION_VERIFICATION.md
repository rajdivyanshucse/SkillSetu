# SKILLSETU — PHASE 48: CLOUD DEPLOYMENT, PRODUCTION CONFIGURATION & LIVE RELEASE VERIFICATION

**Project:** SkillSetu — Workforce & Career Intelligence Platform  
**Phase:** 48 — Cloud Deployment, Production Configuration & Live Release Verification  
**Date:** December 31, 2026  
**Local Integrated Stack Classification:** `READY WITH LIMITATIONS` *(remediated & verified across local test + isolated MongoDB suites)*  
**Live Cloud Deployment & Managed Persistence Classification:** `BLOCKED` *(external Vercel/Render env configuration, Atlas connectivity, SMTP relay, and FastAPI hosting remain unconfigured/unverified)*

---

## 1. Executive Summary

Phase 48 audited SkillSetu's live cloud deployment topology, serverless entrypoints, Dockerfiles, CORS/security headers, dependency advisories, environment variable requirements, and read-only production health probes across `https://skill-setu-ten.vercel.app` and `https://skillsetu-1-fbd1.onrender.com`.

### Key Cloud Findings & Repository Fixes
1. **Live Frontend Still Targets Legacy Render URL:** Inspecting the live HTML/JS bundle on `https://skill-setu-ten.vercel.app` (`/assets/index-DP_893gN.js`) confirmed it contains an `onrender.com` API URL, routing browser traffic to the older Render instance (`https://skillsetu-1-fbd1.onrender.com`, which sleeps on Free Tier and returned `503 SYSTEM_NOT_READY` with `persistenceMode: "ephemeral_memory"`) instead of using same-origin Vercel Serverless (`/api/v1`).
2. **Vercel Serverless API Unconfigured (`mongodb` & `ai-service`):** Live `GET https://skill-setu-ten.vercel.app/api/v1/health` reports `environment: "production"`, `status: "degraded"`, `database.status: "unconfigured"`, `persistenceMode: "unconfigured"`, and `aiService.status: "offline"`; `GET /api/v1/health/ready` correctly fails closed with HTTP `503 SYSTEM_NOT_READY`.
3. **Hardened FastAPI Production Key Gate ([security.py](file:///c:/projects/SkillSetu/ai-service/app/utils/security.py), [health.py](file:///c:/projects/SkillSetu/ai-service/app/routers/health.py)):** FastAPI previously kept `sk-skillsetu-ai-dev-secret-key` active even when `ENVIRONMENT=production`. Updated `verify_ai_service_key` and `/ready` to fail closed (`503`) if `ENVIRONMENT=production` still has a blank or dev default key.
4. **Hardened Express CORS Denial ([app.js](file:///c:/projects/SkillSetu/backend/src/app.js)):** Live `OPTIONS` preflight from an unauthorized origin returned HTTP `500` because `corsOptions` passed a plain `Error`. Updated to `ApiError.forbidden(..., 'CORS_ORIGIN_NOT_ALLOWED')` (`403` JSON error).
5. **Added Vercel Edge Security & GIS Headers ([vercel.json](file:///c:/projects/SkillSetu/vercel.json)):** Live Vercel SPA HTML lacked security headers. Added `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups` on `/((?!api).*)`.
6. **Added `/register` Route Alias ([App.jsx](file:///c:/projects/SkillSetu/src/App.jsx)):** Mapped `/register` -> `<SignupSelectPage />` alongside `/signup`.

---

## 2. Final Cloud Architecture

| Component | Intended Host | Responsibility | Notes |
|---|---|---|---|
| **React 19 SPA** | **Vercel (CDN / `dist/`)** | Serves static SPA bundle + deep-link rewrites (`vercel.json`) | Leave `VITE_API_BASE_URL` unset on Vercel so `resolveApiBaseUrl()` uses same-origin `/api/v1` |
| **Node.js / Express Core API** | **Vercel Serverless (`api/index.js`)** | Auth, OTP/Nodemailer, Google GIS, RBAC, Workspace CRUD, Intelligence proxy | Avoids Render Free Tier sleep (`50s`+) & SMTP port `465`/`587` blocks; shares origin with SPA |
| **MongoDB Atlas** | **MongoDB Atlas Managed Cluster** | Primary persistent database (`53` collections + `27` indexes via `mongoStore.js`) | Serverless `globalThis` pooled `MongoClient` (`maxPoolSize: 10`) |
| **Python FastAPI AI Service** | **Dedicated Container Host (Render Docker / Railway / Cloud Run)** | Semantic embeddings (`all-MiniLM-L6-v2` / `paraphrase-multilingual-MiniLM-L12-v2`), skill NLP, demand forecasts | Too heavy for Vercel 250 MB serverless limit; private server-to-server via `X-AI-Service-Key` |
| **Transactional Email (OTP / Invites)** | **Nodemailer SMTP / Relay** | `EMAIL_VERIFICATION`, `LOGIN_OTP`, `PASSWORD_RESET`, optional org invites | Requires unblocked SMTP port (`465`/`587` on Vercel/host or port `2525` relay) |

**Architecture Note on Render Backend:** Keeping a duplicate Node backend URL configured in `VITE_API_BASE_URL` causes CORS complexity, Render cold-start latency, and SMTP `ETIMEDOUT`. The recommended topology routes frontend `/api/v1/*` directly to Vercel Serverless `api/index.js` while hosting only the Python AI container (`ai-service/Dockerfile`) separately if AI microservice inference is enabled in cloud production.

---

## 3. Hosting Configuration

- **Vercel Build & Rewrites ([vercel.json](file:///c:/projects/SkillSetu/vercel.json)):**
  - `installCommand`: `npm install && npm --prefix backend install`
  - `buildCommand`: `npm --prefix backend run prisma:generate && npm run build`
  - `outputDirectory`: `dist`
  - `functions`: `api/index.js` with `includeFiles: "backend/**"`
  - Rewrites: `/api/(.*)` -> `/api`, `/health` -> `/api`, `/ready` -> `/api`, SPA fallback `/(.*)` -> `/index.html`.
- **Docker / Container Startup ([backend/Dockerfile](file:///c:/projects/SkillSetu/backend/Dockerfile), [ai-service/Dockerfile](file:///c:/projects/SkillSetu/ai-service/Dockerfile), [docker-compose.yml](file:///c:/projects/SkillSetu/docker-compose.yml)):**
  - Verified cleanly via `docker compose config -q` (`exit 0`).
  - `backend/Dockerfile` executes `prisma migrate deploy` only when `DATABASE_URL` begins with `postgres://` or `postgresql://`.

---

## 4. Environment Variable Checklist (Zero Secret Values Included)

### Vercel / Node Production Variables
| Variable | Requirement | Purpose |
|---|---|---|
| `NODE_ENV` | **Mandatory (`production`)** | Disables fallback secrets, disables `devOtp`/`devResetToken`, enables fail-closed DB & AI guards |
| `MONGODB_URI` | **Mandatory** | MongoDB Atlas `mongodb+srv://...` connection string (do NOT place in `DATABASE_URL`) |
| `MONGODB_DB_NAME` | Optional | Explicit Atlas database name override |
| `DATABASE_URL` | Optional (Legacy SQL only) | Keep unset when using MongoDB Atlas; reserve strictly for managed `postgresql://...` |
| `JWT_ACCESS_SECRET` | **Mandatory** | Cryptographic secret (`>= 32` chars); zero production fallback |
| `JWT_REFRESH_SECRET` | **Mandatory** | Distinct cryptographic secret (`>= 32` chars); zero production fallback |
| `CLIENT_URL` | **Mandatory** | `https://skill-setu-ten.vercel.app` (primary allowed origin & email links) |
| `CORS_ORIGINS` | Optional | Comma-separated extra allowed origins (never wildcard `*` in production) |
| `GOOGLE_CLIENT_ID` & `VITE_GOOGLE_CLIENT_ID` | **Mandatory for Google Login** | Must share the exact same Google OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Optional (Server only) | Never prefix with `VITE_` |
| `SMTP_SERVICE` / `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | **Mandatory for live OTP delivery** | Server-side Nodemailer transport credentials |
| `AUTH_DEV_SHOW_OTP` | **Mandatory `false`/unset** | Never expose raw OTPs in production responses or logs |
| `AI_SERVICE_URL` | **Mandatory for live AI** | HTTPS origin of deployed FastAPI container |
| `AI_SERVICE_API_KEY` | **Mandatory for live AI** | Shared random secret matching FastAPI `AI_SERVICE_API_KEY` (never dev default) |
| `VITE_API_BASE_URL` | Optional (`unset` or `/api/v1`) | Must NOT point to legacy sleeping `onrender.com` URL when using Vercel `/api/v1` |

### Python FastAPI Container Variables (`ai-service`)
- **Mandatory in production:** `ENVIRONMENT=production`, `AI_SERVICE_API_KEY=<shared-secret>`, `AI_SERVICE_HOST=0.0.0.0`, `AI_SERVICE_PORT=8001`.

---

## 5. MongoDB Atlas Verification

- **Live Atlas Status:** **`BLOCKED`** — Workspace `backend/.env` contains `DATABASE_URL` without `MONGODB_URI`, and live `https://skill-setu-ten.vercel.app/api/v1/health` confirms `database.status: "unconfigured"` (`persistenceMode: "unconfigured"`). Per safety policy, no production DB mutations or Atlas settings changes were executed.
- **Adapter & Cold-Restart Readiness (Verified Locally):** `mongoStore.js` caches `MongoClient` and index initialization on `globalThis`, sets `serverSelectionTimeoutMS: 5000`, `maxPoolSize: 10`, enforces `27` unique/query indexes (`MONGODB_INDEX_SPECS`), handles non-zombie deletes, and preserves all `53` collections across separate OS process restarts (`test-mongodb-persistence.js`, `test-phase47-e2e-platform.js`).

---

## 6. Backend Deployment Verification (Read-Only Live Probes)

| Probe | Target | Observed HTTP & Payload | Assessment |
|---|---|---|---|
| Frontend Root & Deep Link | `GET https://skill-setu-ten.vercel.app/` & `/login`, `/onboarding/start`, `/admin` | `200` (`text/html`) | SPA & deep-link rewrites active |
| Live Vercel API Health | `GET https://skill-setu-ten.vercel.app/api/v1/health` | `200` (`status: "degraded"`, `environment: "production"`, `persistenceMode: "unconfigured"`, `aiService.status: "offline"`, Node `v26.15.1`) | Phase 46+ API active; awaiting env vars |
| Live Vercel API Readiness | `GET https://skill-setu-ten.vercel.app/api/v1/health/ready` | `503` (`SYSTEM_NOT_READY`, `persistenceMode: "unconfigured"`) | Correctly fails closed |
| Live Vercel Auth Guard | `GET /api/v1/profile` & `/api/v1/admin/metrics` (unauthenticated) | `401` (`AUTH_TOKEN_REQUIRED`) | Protected routes reject anonymous callers |
| Live Render API Health | `GET https://skillsetu-1-fbd1.onrender.com/api/v1/health` | Timeout (first call, `>12s`), `503 SYSTEM_NOT_READY` on `/health/ready` (`persistenceMode: "ephemeral_memory"`) | Stale pre-Phase-46 build; sleeping Free Tier |

---

## 7. AI Service Deployment Verification

- **Live Cloud AI Status:** **`BLOCKED (Not Deployed / Unreachable)`** — Live Vercel `/api/v1/health` reports `aiService: { status: "offline", available: false }`.
- **Browser Isolation:** Browser never communicates directly with FastAPI; all `/api/v1/ai/*` traffic proxies server-side through `aiClient.service.js` with `X-AI-Service-Key`.
- **Hardening Verified Locally:** `ai-service/tests/test_health.py` (49/49 passing) now proves that `ENVIRONMENT=production` with an unconfigured or default dev key rejects `/ready` and `/ai/v1/skills/extract` with `503`, while `test-ai-service.js` (33/33 passing) verifies live FastAPI inference over `X-AI-Service-Key` locally.

---

## 8. Authentication and Email Verification

- **Live Auth & Email Status:** **`BLOCKED` for live cloud execution** — Cannot verify live registration/login OTP round-trip or MongoDB session persistence until `MONGODB_URI` is added on Vercel and `VITE_API_BASE_URL` is switched off the sleeping/SMTP-blocked Render instance.
- **Verified Local Auth Controls:** Mandatory 6-digit `LOGIN_OTP` (for both password and Google GIS), `EMAIL_VERIFICATION` OTP hashing (SHA-256), `PASSWORD_RESET` single-use invalidation, `google-auth-library` backend token verification, and `AuthSession` revocation verified via `test-auth.js` (`50/50`), `test-auth-otp-google.js` (`64/64`), and `test-phase47-e2e-platform.js` (`2/2` cold restarts).

---

## 9. Frontend Connectivity and CORS

- **Live Allowed Preflight (`https://skill-setu-ten.vercel.app`):** `OPTIONS /api/v1/health` returned `204` with `Access-Control-Allow-Origin: https://skill-setu-ten.vercel.app` and `Access-Control-Allow-Headers` including `X-Organization-Id`.
- **Live Disallowed Origin (`https://unauthorized.example.com`):** Returned `500` on pre-Phase-48 deployment because `corsOptions` passed a plain `Error`; fixed in `backend/src/app.js` to return `403 CORS_ORIGIN_NOT_ALLOWED` (verified locally in `test-database-production-guard.js`).
- **Live Built Bundle Finding:** Live `index-DP_893gN.js` currently embeds `onrender.com` — removing/updating `VITE_API_BASE_URL` in Vercel env settings and redeploying aligns frontend traffic to same-origin `/api/v1`.
- **Route Aliases:** `/login`, `/register`, `/signup`, `/onboarding/start`, `/organization/onboarding/start`, `/dashboard`, `/organization`, `/intelligence`, and `/admin` (`ProtectedRoute allowedRoles={['ADMIN']}`) verified in `src/App.jsx`.

---

## 10. Production Smoke-Test Results

- **Authorized Non-Mutating Live Probes Executed:** Root SPA, `/login`, `/onboarding/start`, `/admin`, `/api/v1/health`, `/api/v1/health/ready`, unauthenticated `/api/v1/profile` (`401`), `/api/v1/admin/metrics` (`401`), and CORS preflights (`204` allowed, `500` pre-fix disallowed).
- **Authenticated Mutating Live Smoke Journeys (Individual 12-step, Organization 9-step, Atlas Persistence):** **`BLOCKED`** — Blocked by missing live `MONGODB_URI` on Vercel, legacy `VITE_API_BASE_URL` pointing to Render, and prohibition on unauthorized cloud mutations.

---

## 11. Security Audit

- **Security Headers:** Helmet (`X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`) active on `/api/v1/*`; matching edge headers added to `vercel.json` for static HTML routes.
- **Secret Hygiene:** Zero `.env` files tracked by Git (`.gitignore` excludes `.env`, `.env.*`, `*.env` while preserving `.env.example`); zero production fallback secrets allowed in Node (`env.js`, `aiClient.service.js`) or FastAPI (`security.py`, `health.py`).
- **Dependency Audit (`npm audit --omit=dev`):**
  - Root frontend (`package.json`): **`0` vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
  - Backend (`backend/package.json`): **`4` advisories** (`body-parser` high, `qs` moderate, `semver` moderate, `zod` high requiring semver-major `4.6.7`). Left untouched rather than forcing breaking `zod` v4 upgrade; minor `npm --prefix backend audit fix` (without `--force`) can address `body-parser`/`qs`/`semver` separately.

---

## 12. Operational Deployment, Troubleshooting, Rollback & Secret Rotation Runbook

1. **Step-by-Step Cloud Activation (Manual Operator Steps):**
   - **MongoDB Atlas:** Create M0/dedicated cluster -> create DB user -> copy `mongodb+srv://` URI -> add Atlas Network Access rules for Vercel/Render egress IPs.
   - **FastAPI AI Container (Render / Railway / Cloud Run):** Deploy `ai-service/Dockerfile` with `ENVIRONMENT=production` and `AI_SERVICE_API_KEY=<random-secret>`; confirm `GET https://<ai-host>/health` & `/ready` return `200`.
   - **Vercel Project Settings (`skill-setu-ten`):** Move Atlas URI into `MONGODB_URI` (unset `DATABASE_URL`), unset `VITE_API_BASE_URL` (or set `/api/v1`), configure `NODE_ENV=production`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `SMTP_*`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `CLIENT_URL=https://skill-setu-ten.vercel.app`.
   - **Trigger Redeploy (User Git Push + Vercel Deploy):** Verify `/api/v1/health` (`persistent: true, persistenceMode: "mongodb"`) and `/api/v1/health/ready` (`200`).
2. **Rollback Procedure:** Use Vercel Deployments UI (`Promote to Production` on previous green deployment) and/or restore prior Render AI image digest; never run destructive database resets during rollback.
3. **Secret Rotation Procedure:** Generate new `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (invalidates active sessions safely) or `AI_SERVICE_API_KEY` (update FastAPI first or overlap during maintenance window, then update Vercel Node backend); rotate Atlas DB credentials and update `MONGODB_URI` in Vercel immediately.

---

## 13. Files Changed (Phase 48)

### Modified
- [backend/src/app.js](file:///c:/projects/SkillSetu/backend/src/app.js) — Returned `ApiError.forbidden(..., 'CORS_ORIGIN_NOT_ALLOWED')` (`403`) instead of `500` on disallowed origins.
- [vercel.json](file:///c:/projects/SkillSetu/vercel.json) — Added security & Google-Identity-compatible headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`) on static routes.
- [src/App.jsx](file:///c:/projects/SkillSetu/src/App.jsx) — Added `/register` alias mapping to `<SignupSelectPage />`.
- [ai-service/app/utils/security.py](file:///c:/projects/SkillSetu/ai-service/app/utils/security.py) — Failed closed (`503`) in `production` when `AI_SERVICE_API_KEY` is missing or dev default.
- [ai-service/app/routers/health.py](file:///c:/projects/SkillSetu/ai-service/app/routers/health.py) — Reported `degraded` (`/health`) and `503 not_ready` (`/ready`) in `production` without a configured key.
- [ai-service/tests/test_health.py](file:///c:/projects/SkillSetu/ai-service/tests/test_health.py) — Added `test_production_fails_closed_without_configured_api_key`.
- [backend/src/test-database-production-guard.js](file:///c:/projects/SkillSetu/backend/src/test-database-production-guard.js) — Added `OPTIONS` disallowed-origin CORS `403 CORS_ORIGIN_NOT_ALLOWED` assertion.

### Created
- [docs/PHASE_48_CLOUD_DEPLOYMENT_AND_PRODUCTION_VERIFICATION.md](file:///c:/projects/SkillSetu/docs/PHASE_48_CLOUD_DEPLOYMENT_AND_PRODUCTION_VERIFICATION.md) — This report.

---

## 14. Exact Post-Edit Test Commands & Results

All local suites ran **after the final Phase 48 edits** and exited cleanly with `0` failures:

| Check / Suite | Command | Exit | Result |
|---|---|---|---|
| Frontend Lint | `npm run lint` | `0` | `0` errors, `1178` pre-existing warnings (`587` files) |
| Frontend Build | `npm run build` | `0` | Clean Vite production bundle |
| AI Microservice Pytest | `.\ai-service\.venv\Scripts\python.exe -m pytest -q ai-service\tests` | `0` | **`49 passed`** (`2189` warnings, `3.99s`) |
| Docker Compose Config | `docker compose config -q` | `0` | Valid multi-service Compose schema |
| Phase 46+48 Prod Guard & CORS | `$env:NODE_ENV='test'; node backend/src/test-database-production-guard.js` | `0` | `Passed 4, Failed 0` |
| Phase 46 Local MongoDB | `$env:NODE_ENV='test'; node backend/src/test-mongodb-persistence.js` | `0` | `Passed 3, Failed 0` |
| Phase 47 Local MongoDB E2E | `$env:NODE_ENV='test'; node backend/src/test-phase47-e2e-platform.js` | `0` | `Passed 2, Failed 0` |
| Phases 38–40 Engines | `$env:NODE_ENV='test'; node --test backend/tests/*.test.js` | `0` | `30 passed, 0 failed, 0 skipped` |
| Phase 20 Auth | `$env:NODE_ENV='test'; node backend/src/test-auth.js` | `0` | `50 PASSED, 0 FAILED` |
| OTP & Google Auth | `$env:NODE_ENV='test'; node backend/src/test-auth-otp-google.js` | `0` | `64 checks passed cleanly!` |
| Phase 21 Individual Intel | `$env:NODE_ENV='test'; node backend/src/test-individual-intelligence.js` | `0` | `46 PASSED, 0 FAILED` |
| Phase 22 Org Intel | `$env:NODE_ENV='test'; node backend/src/test-organization-intelligence.js` | `0` | `81 PASSED, 0 FAILED` |
| Phase 23 AI Service (w/ Uvicorn) | `$env:NODE_ENV='test'; node backend/src/test-ai-service.js` | `0` | `33 PASSED, 0 FAILED` |
| Phase 24 Semantic Intel | `$env:NODE_ENV='test'; node backend/src/test-semantic-intelligence.js` | `0` | `22 PASSED, 0 FAILED` |
| Phase 25 Demand Intel | `$env:NODE_ENV='test'; node backend/src/test-demand-intelligence.js` | `0` | `43 PASSED, 0 FAILED` |
| Phase 26 Recommendations | `$env:NODE_ENV='test'; node backend/src/test-recommendation-engine.js` | `0` | `33 PASSED, 0 FAILED` |
| Phase 27 Prod Hardening | `$env:NODE_ENV='test'; node backend/src/test-production-hardening.js` | `0` | `49 PASSED, 0 FAILED` |
| Phase 28 Data Ingestion | `$env:NODE_ENV='test'; node backend/src/test-data-ingestion.js` | `0` | `52 PASSED, 0 FAILED` |
| Phase 29 E2E Platform | `$env:NODE_ENV='test'; node backend/src/test-end-to-end-platform.js` | `0` | `77 PASSED, 0 FAILED` |
| Phase 30 Demo Product | `$env:NODE_ENV='test'; node backend/src/test-phase30-demo-product.js` | `0` | `10 PASSED, 0 FAILED` |
| Phase 33 O*NET / ESCO | `$env:NODE_ENV='test'; node backend/src/test-phase33-onet-esco-ingestion.js` | `0` | `52 PASSED, 0 FAILED` |
| Phase 34 Multilingual | `$env:NODE_ENV='test'; node backend/src/test-phase34-multilingual-semantic.js` | `0` | `33 PASSED, 0 FAILED` |

---

## 15. External Blockers & Production Launch Assessment

- **Outstanding Cloud Blockers:**
  1. Missing `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SMTP_*`, and `GOOGLE_CLIENT_ID` on Vercel Project Settings (`skill-setu-ten`).
  2. Live frontend bundle on Vercel currently injects a legacy `onrender.com` URL (`VITE_API_BASE_URL`) targeting an outdated/sleeping Render service.
  3. Python FastAPI AI service not yet deployed in cloud (`AI_SERVICE_URL` / `AI_SERVICE_API_KEY` unset on Vercel).
- **Production Launch Classification:**
  - **Codebase & Container Configurations:** **`READY WITH LIMITATIONS`** (`0` test failures locally across MemoryStore, local MongoDB cold restarts, live local Uvicorn AI, lint, and production Vite build).
  - **Live Cloud Hosting Environment:** **`BLOCKED`** — Not ready for live public traffic until the external Vercel/Atlas/FastAPI environment variables listed in Sections 4 and 12 are configured, redeployed by the user, and verified via post-deploy `/api/v1/health`, `/api/v1/health/ready`, and live smoke tests.
