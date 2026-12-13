# SkillSetu Real Authentication Architecture

## 1. System Overview

SkillSetu implements an enterprise-grade, deterministic, production-ready authentication and identity verification system. The system combines:
1. **Traditional Email & Password Authentication** with bcrypt password hashing (12 rounds) and email verification.
2. **Google Identity Services (GIS)** OAuth 2.0 / OpenID Connect authentication with cryptographic backend ID token validation via `google-auth-library`.
3. **Cryptographically Secure Email OTP Verification** for both new account onboarding and self-service password recovery.
4. **Rotating JWT Sessions** utilizing short-lived access tokens (15m) and database-backed long-lived refresh tokens (7d) with full revocation capabilities.
5. **Anti-Enumeration and Brute-Force Safeguards**, including sliding-window rate limiting, timing-safe hash comparisons, attempt tracking, and automatic lockout.

---

## 2. Authentication Flows

```
+-----------------------------------------------------------------------------------+
|                           AUTHENTICATION CONTINUUM                                |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  [Registration] ---> (Pending Verify) ---> [OTP Verification] ---> (Active User)  |
|         |                                          ^                              |
|         v                                          |                              |
|  [Email Dispatch] ---------------------------------+                              |
|                                                                                   |
|  [Google Sign-In] -> [Token Verification] --------> [Account Link] -> (Active)    |
|                                                                                   |
|  [Forgot Password] -> [Reset OTP] -> [Verify OTP] -> [Reset Token] -> [New Pwd]   |
|                                                                                   |
+-----------------------------------------------------------------------------------+
```

### Flow 1: Email + Password Registration & Verification
1. User submits registration form (`/api/v1/auth/register`) specifying `email`, `password`, `accountType` (`INDIVIDUAL` or `ORGANIZATION`), and initial profile metadata.
2. Password is validated for minimum 8 characters, containing uppercase, lowercase, number, and special character.
3. System hashes the password using `bcrypt` (12 salt rounds) and creates the user with `emailVerified: false` and `status: 'ACTIVE'`.
4. A cryptographically secure 6-digit OTP is generated using Node.js `crypto.randomInt(100000, 999999)`.
5. The OTP is hashed via `SHA-256` and stored in `AuthOtp` with a 10-minute expiry (`expiresAt`), 0 failed attempts, and `purpose: 'EMAIL_VERIFICATION'`.
6. An HTML email with the OTP code is dispatched via the configured SMTP transport (or logged to development console).
7. The user is redirected to `/verify-email`. Upon submission of the 6-digit code, the backend verifies the OTP in constant time, marks `user.emailVerified = true`, marks the OTP as used, issues an active JWT session, and signs the user in automatically.

### Flow 2: Email + Password Login
1. User submits credentials to `/api/v1/auth/login`.
2. The account is checked for temporary lockouts (`lockedUntil > now`).
3. Bcrypt verifies the supplied password against the stored `passwordHash`.
4. On failed attempt: failed attempt counter increments. At 5 consecutive failures, the account is locked for 15 minutes.
5. On successful match: failed attempt counter is cleared, `lastLoginAt` updated, an `AuthSession` is recorded, and signed JWT access + refresh tokens are issued.

### Flow 3: Google Sign-In & Registration
1. Frontend renders the Google Identity Services client (`https://accounts.google.com/gsi/client`).
2. When the user signs in with Google, Google returns a cryptographically signed OpenID Connect ID Token (`credential`).
3. Frontend sends `{ credential, accountType }` to `/api/v1/auth/google`.
4. Backend verifies the token using Google's official `OAuth2Client.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID })`.
5. The claims `sub` (Google user ID), `email`, `name`, `picture`, and `email_verified` are verified:
   - If a user exists with matching `googleId`, they are logged in.
   - If a user exists with matching `email` but no `googleId`, their account is automatically linked to their `googleId`, avatar is updated, and `emailVerified` is set to `true`.
   - If no account exists, a new user is created with `accountType`, `emailVerified: true`, `googleId`, and matching profile records.
6. A standard JWT session is created and returned with access and refresh tokens.

### Flow 4: Forgot Password & Secure Reset
1. User enters their email address at `/api/v1/auth/forgot-password`.
2. **Anti-Enumeration Guarantee**: The API always responds with `{ success: true, message: "If an account exists with this email, a verification code has been dispatched." }`, regardless of whether the email exists.
3. If the account exists, any existing active password reset OTPs are invalidated, and a new 6-digit OTP is generated, hashed, and sent to the user.
4. User enters OTP at `/api/v1/auth/otp/verify-password-reset`.
5. If valid: The system generates a single-use, cryptographically secure 15-minute `resetToken` (stored as SHA-256 in `User.passwordResetToken`) and returns it to the client.
6. Client submits `{ resetToken, newPassword }` to `/api/v1/auth/reset-password`.
7. Backend validates the reset grant, hashes the new password, clears the reset token, updates `passwordHash`, and **revokes all existing `AuthSession` records** to terminate any stolen sessions across devices.

---

## 3. Security Specifications

| Parameter | Value | Security Mechanism |
|---|---|---|
| OTP Format | 6-digit numeric string (`000000`–`999999`) | `crypto.randomInt(100000, 1000000).toString()` |
| OTP Storage | SHA-256 Hash (`hex`) | Raw code is NEVER persisted in database |
| OTP Expiration | 10 minutes | Strict timestamp checking (`expiresAt > now`) |
| OTP Max Attempts | 5 attempts | Lockout after 5 invalid tries (`isUsed = true`) |
| OTP Resend Cooldown | 60 seconds | Rate-limiting based on `createdAt` of last OTP |
| Password Hashing | Bcrypt (12 rounds) | Adaptive work factor |
| Access Token | JWT (HS256), 15 min TTL | Signed with `JWT_ACCESS_SECRET` |
| Refresh Token | JWT (HS256), 7 day TTL | Stored in `AuthSession` table, allows revocation |
| Rate Limiting | 20 requests per 15 min | Applied to sensitive endpoints via `express-rate-limit` |
| Google Verification | RSA SHA-256 Signature | Verified against Google's public JWKS certificates |

---

## 4. API Endpoints Reference

### Authentication Endpoints
- `POST /api/v1/auth/register` — Create account & dispatch email verification OTP.
- `POST /api/v1/auth/login` — Authenticate email/password & issue tokens.
- `POST /api/v1/auth/google` — Authenticate or register with Google ID token.
- `POST /api/v1/auth/otp/verify-email` — Verify email OTP and establish session.
- `POST /api/v1/auth/otp/resend` — Resend verification OTP (60s cooldown enforced).
- `POST /api/v1/auth/forgot-password` — Request password reset OTP (anti-enumeration).
- `POST /api/v1/auth/otp/verify-password-reset` — Validate reset OTP & receive `resetToken`.
- `POST /api/v1/auth/reset-password` — Set new password using `resetToken`.
- `POST /api/v1/auth/refresh` — Rotate refresh token & receive new access token.
- `POST /api/v1/auth/logout` — Revoke active `AuthSession`.
- `GET /api/v1/auth/me` — Retrieve authenticated user identity & profile.
