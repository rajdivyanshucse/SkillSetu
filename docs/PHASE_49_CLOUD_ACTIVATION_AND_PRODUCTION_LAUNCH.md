# SKILLSETU — PHASE 49: CLOUD ACTIVATION & PRODUCTION LAUNCH VERIFICATION

**Project:** SkillSetu — Workforce & Career Intelligence Platform  
**Phase:** 49 — Cloud Activation & Production Launch Verification  
**Date:** December 31, 2026  
**Final Cloud Launch Classification:** **`BLOCKED`** *(live Atlas persistence, live FastAPI AI deployment, live SMTP OTP verification, and dashboard env activation remain externally unconfigured)*

---

## 1. Final Verified Architecture

- **Frontend:** Vercel SPA (`dist/` compiled by Vite 8.3.2, rewritten cleanly by [vercel.json](file:///c:/projects/SkillSetu/vercel.json)).
- **Core API:** Vercel Serverless Functions via [api/index.js](file:///c:/projects/SkillSetu/api/index.js) mounting [app.js](file:///c:/projects/SkillSetu/backend/src/app.js) at `/api/v1/*`, `/health`, and `/ready`.
- **Browser-to-Backend Routing ([api.js](file:///c:/projects/SkillSetu/src/services/api.js)):** Updated `resolveApiBaseUrl()` so `.vercel.app` deployments enforce same-origin `/api/v1` (unless `VITE_USE_EXTERNAL_API === 'true'` is explicitly set), preventing an obsolete Render backend URL configured in Vercel build env vars from hijacking production API calls.
- **Primary Database:** MongoDB Atlas (`MONGODB_URI`, optional `MONGODB_DB_NAME`) via [mongoStore.js](file:///c:/projects/SkillSetu/backend/src/config/mongoStore.js) (`53` collections, `27` indexes, `globalThis` connection reuse).
- **AI Microservice:** Separately hosted Python FastAPI container ([ai-service/Dockerfile](file:///c:/projects/SkillSetu/ai-service/Dockerfile)) reached strictly server-to-server from Node using `AI_SERVICE_URL` and `X-AI-Service-Key` ([aiClient.service.js](file:///c:/projects/SkillSetu/backend/src/services/aiClient.service.js)).

### Root Cause of Live Bundle Render URL Embedding
Source inspection confirmed zero hardcoded `onrender.com` URLs exist in `src/`. However, inspecting live `https://skill-setu-ten.vercel.app/` showed bundle `/assets/index-D2QO0PJp.js` contained `"https://skillsetu-1-fbd1.onrender.com".split("||")...` injected at build time by Vite from Vercel Project Environment Variables (`VITE_API_BASE_URL` or `VITE_API_URL`). While [api.js](file:///c:/projects/SkillSetu/src/services/api.js) now enforces same-origin `/api/v1` on `.vercel.app`, the operator must also delete `VITE_API_BASE_URL` / `VITE_API_URL` from Vercel Project Settings before redeploying so Vite stops baking the obsolete Render string into the compiled JavaScript bundle.

---

## 2. Cloud Environment Configuration Status

- **Vercel CLI / Cloud Dashboard Access:** `VERCEL_CLI=False`, `RENDER_CLI=False` — no authorized cloud dashboard tokens exist locally, and per Phase 49 security/authorization rules, dashboard changes require explicit operator execution.
- **`SMTP_FROM` Fix Applied ([env.js](file:///c:/projects/SkillSetu/backend/src/config/env.js), [backend/.env.example](file:///c:/projects/SkillSetu/backend/.env.example)):** `env.smtp.from` now reads `process.env.SMTP_FROM || process.env.EMAIL_FROM`, resolving a discrepancy where setting `SMTP_FROM` on Vercel would have been ignored.

### Required Variables Pending Operator Configuration

| Target Host | Required Environment Variable Names (No Values Logged) | Status on Live Cloud |
|---|---|---|
| **Vercel (Node + Build)** | `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB_NAME` *(opt)*, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `CLIENT_URL`, `CORS_ORIGINS` *(opt)*; **remove** obsolete `VITE_API_BASE_URL` / `VITE_API_URL` Render URL | `MONGODB_URI`, `AI_SERVICE_*`, `SMTP_*` missing/unconfigured; obsolete Render `VITE_API_*` still set |
| **FastAPI AI Container Host** | `ENVIRONMENT=production`, `AI_SERVICE_API_KEY` *(matching Vercel)*, `AI_SERVICE_HOST=0.0.0.0`, `AI_SERVICE_PORT=8001` | Container not yet deployed / URL unconfigured |

---

## 3. Vercel Deployment Status

Read-only probes executed against `https://skill-setu-ten.vercel.app` (already running Phase 48 commit `0edc0b0`):
- `GET /` & `GET /register` -> HTTP `200` (`text/html`), Edge security headers present (`x-content-type-options: nosniff`, `x-frame-options: SAMEORIGIN`, `cross-origin-opener-policy: same-origin-allow-popups`).
- `GET /api/v1/health` -> HTTP `200` (`status: "degraded"`, `environment: "production"`, `database.status: "unconfigured"`, `persistenceMode: "unconfigured"`, `aiService.status: "offline"`).
- `GET /api/v1/health/ready` -> HTTP `503` (`code: "SYSTEM_NOT_READY"`, `persistenceMode: "unconfigured"`).
- `OPTIONS /api/v1/health` (Origin `https://unauthorized.example.com`) -> HTTP `403` (`code: "CORS_ORIGIN_NOT_ALLOWED"`).
- **Bundle Note:** `/assets/index-D2QO0PJp.js` reflects pre-Phase-49 code and still holds the dashboard-injected Render URL until Phase 49 edits are pushed and `VITE_API_BASE_URL`/`VITE_API_URL` are cleared in Vercel settings.

---

## 4. MongoDB Atlas Connectivity and Persistence Evidence

- **Live MongoDB Atlas Verification:** **`BLOCKED`** — Live Vercel health reports `database.status: "unconfigured"`, and no authorized cloud test credentials/Atlas network rules are provisioned for external verification. Zero production database mutations were attempted.
- **Verified Local MongoDB Cold-Restart Persistence (`127.0.0.1:27017`):** [test-mongodb-persistence.js](file:///c:/projects/SkillSetu/backend/src/test-mongodb-persistence.js) (`3/3`, `exit 0`) and [test-phase47-e2e-platform.js](file:///c:/projects/SkillSetu/backend/src/test-phase47-e2e-platform.js) (`2/2`, `exit 0`) verify two-process cold-restart durability, `27` indexes, non-zombie deletes, and tenant isolation against isolated temp databases cleaned up on completion.

---

## 5. FastAPI Deployment and Connectivity Evidence

- **Live Cloud FastAPI Verification:** **`BLOCKED`** — No public or private `AI_SERVICE_URL` is configured; live Vercel `/api/v1/health` reports `aiService: { status: "offline", available: false }`.
- **Verified Local Node-to-FastAPI & Guard Tests:** [test-ai-service.js](file:///c:/projects/SkillSetu/backend/src/test-ai-service.js) (`33/33`, `exit 0` with live local Uvicorn), `ai-service/tests` (`49/49`, `exit 0` including `ENVIRONMENT=production` default-key fail-closed `503`), and `AiClient` empty-key production guard (`503 AI_SERVICE_NOT_CONFIGURED`).

---

## 6. Authentication and Email Verification Results

- **Live Cloud Auth / OTP Email Smoke Test:** **`BLOCKED`** — Cannot run live `/auth/register`, OTP email delivery, Google login, or session persistence checks against Vercel while `MONGODB_URI` is unconfigured (`503 DATABASE_UNAVAILABLE`) and dashboard `SMTP_*` env vars remain unverified.
- **Verified Local Auth & OTP Suites:** `test-auth.js` (`50/50`, `exit 0`), `test-auth-otp-google.js` (`64/64`, `exit 0`), and `SMTP_FROM` resolution in `test-database-production-guard.js` (`4/4`, `exit 0`).

---

## 7. Live Smoke-Test Results (Separated Honestly)

- **Passed (Non-Mutating Live Read-Only Probes on `skill-setu-ten.vercel.app`):**
  - Frontend SPA `/` (`200`), `/register` (`200`), security headers (`nosniff`, `SAMEORIGIN`, `same-origin-allow-popups`).
  - Backend `/api/v1/health` (`200 degraded`), `/api/v1/health/ready` (`503 SYSTEM_NOT_READY` — properly refuses traffic without persistent DB).
  - Disallowed CORS `OPTIONS` origin (`403 CORS_ORIGIN_NOT_ALLOWED`).
- **Blocked (Not Executed — Unconfigured Cloud Dependencies / No Mutation Authorization):**
  - Live registration, OTP email delivery/verification, login/refresh/logout, Google GIS login against live Vercel+Atlas.
  - Live Individual workspace CRUD, Organization RBAC/invitations, Atlas cold-start persistence, and live deployed FastAPI NLP inference.
- **Failed Live Tests:** None observed on implemented endpoints; live DB/AI features fail closed cleanly as designed.

---

## 8. Security Verification

- **Production Secret Fallbacks:** None in Node (`env.js`, `aiClient.service.js`) or FastAPI (`security.py`, `health.py`); `auth.js` / `mongoStore.js` never leak secrets or stack traces.
- **CORS & Auth Boundaries:** Disallowed origin preflight returns `403 CORS_ORIGIN_NOT_ALLOWED` live; `/api/v1/profile` & `/api/v1/admin/metrics` return `401 AUTH_TOKEN_REQUIRED` unauthenticated; `.gitignore` preserves `.env` exclusions.
- **Dependency Advisories (`npm audit --omit=dev` documented in Phase 48):** Root frontend `0` advisories; Backend `4` advisories (`body-parser` high, `qs` moderate, `semver` moderate, `zod` high requiring major `4.6.7`, preserved untouched for Zod compatibility).

---

## 9. Regression Test Results (All Post-Edit Runs, `exit 0`)

### A. Backend & Local MongoDB (`$env:NODE_ENV='test'`)
- `backend/src/test-database-production-guard.js` -> **`exit 0`** (`Passed 4, Failed 0`)
- `backend/src/test-mongodb-persistence.js` -> **`exit 0`** (`Passed 3, Failed 0`)
- `backend/src/test-phase47-e2e-platform.js` -> **`exit 0`** (`Passed 2, Failed 0`)
- `node --test backend/tests/*.test.js` -> **`exit 0`** (`30 passed, 0 failed, 0 skipped`)
- `backend/src/test-auth.js` -> **`exit 0`** (`50 PASSED, 0 FAILED`)
- `backend/src/test-auth-otp-google.js` -> **`exit 0`** (`64 checks passed cleanly!`)
- `backend/src/test-individual-intelligence.js` -> **`exit 0`** (`46 PASSED, 0 FAILED`)
- `backend/src/test-organization-intelligence.js` -> **`exit 0`** (`81 PASSED | 0 FAILED`)
- `backend/src/test-ai-service.js` -> **`exit 0`** (`33 PASSED | 0 FAILED`, live local Uvicorn)
- `backend/src/test-semantic-intelligence.js` -> **`exit 0`** (`22 PASSED / 0 FAILED`)
- `backend/src/test-demand-intelligence.js` -> **`exit 0`** (`43 PASSED | 0 FAILED`)
- `backend/src/test-recommendation-engine.js` -> **`exit 0`** (`33 PASSED | 0 FAILED`)
- `backend/src/test-production-hardening.js` -> **`exit 0`** (`49 PASSED | 0 FAILED`)
- `backend/src/test-data-ingestion.js` -> **`exit 0`** (`52 PASSED, 0 FAILED`)
- `backend/src/test-end-to-end-platform.js` -> **`exit 0`** (`77 PASSED | 0 FAILED`)
- `backend/src/test-phase30-demo-product.js` -> **`exit 0`** (`10 PASSED, 0 FAILED`)
- `backend/src/test-phase33-onet-esco-ingestion.js` -> **`exit 0`** (`52 PASSED, 0 FAILED`)
- `backend/src/test-phase34-multilingual-semantic.js` -> **`exit 0`** (`33 PASSED / 0 FAILED`)

### B. Frontend, AI Microservice & Container Config
- `npm run lint` (`oxlint`) -> **`exit 0`** (`0 errors`, `1178` pre-existing warnings across `587` files)
- `npm run build` (`vite build`) -> **`exit 0`** (clean production bundle)
- `.\ai-service\.venv\Scripts\python.exe -m pytest -q ai-service\tests` -> **`exit 0`** (`49 passed`, `2189` deprecation warnings)
- `docker compose config -q` -> **`exit 0`**

---

## 10. Remaining Blockers

1. **Vercel Env Configuration:** Operator must add `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (or `EMAIL_FROM`), `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, and **remove** the obsolete `VITE_API_BASE_URL` / `VITE_API_URL` Render URL from Vercel Project Settings.
2. **FastAPI Cloud Hosting:** Deploy `ai-service/Dockerfile` to a container host with `ENVIRONMENT=production` and shared `AI_SERVICE_API_KEY`.
3. **Atlas Network Access & Authorized Post-Deploy Smoke Execution:** Allow Vercel egress in MongoDB Atlas Network Access, push/redeploy after user review, and verify `/api/v1/health/ready` returns HTTP `200` (`persistent: true`) plus dedicated test-account auth/CRUD/AI smoke tests.

---

## 11. Rollback Procedure

- If a Vercel deployment introduces regressions, promote the previous green deployment in the Vercel Dashboard (`Deployments -> Instant Rollback / Promote to Production`). For FastAPI container updates, roll back to the previous healthy container image tag. Preserve existing MongoDB Atlas collections without running destructive drops or resets.

---

## 12. Final Release Classification

- **Classification:** **`BLOCKED`**
- **Rationale:** All code, config guards (`SMTP_FROM`, `.vercel.app` same-origin `/api/v1`, fail-closed DB & AI keys, CORS `403`, edge headers), and local/isolated-MongoDB regression suites pass with `0` failures, **but** live Vercel persistence (`MONGODB_URI`), live FastAPI (`AI_SERVICE_URL`), and live email OTP (`SMTP_*`) remain unconfigured in the external cloud dashboard and cannot be claimed `PRODUCTION VERIFIED` until activated and verified live.
