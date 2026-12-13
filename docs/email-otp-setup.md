# SkillSetu Email OTP Verification & SMTP Setup Guide

## 1. Overview

SkillSetu uses cryptographically secure, single-use, 6-digit Email One-Time Passwords (OTPs) for:
1. **Account Registration Verification**: Ensuring that every registered user owns the email address provided.
2. **Self-Service Password Reset**: Granting access to set a new password only after validating possession of the registered email address.

---

## 2. Cryptographic Security Standards

1. **Random Number Generation**: Generated using Node.js `crypto.randomInt(100000, 1000000)`, guaranteeing uniform distribution and resisting pseudo-random number generator (PRNG) predictability attacks.
2. **SHA-256 Hash Storage**: The raw 6-digit OTP code is **never** saved in the database. Only its `SHA-256` hexadecimal digest is stored in the `AuthOtp` model. If a database compromise occurs, the attacker cannot reverse the OTPs within their 10-minute validity window.
3. **Timing-Safe Comparison**: Verification computes the SHA-256 hash of the user-supplied code and executes `crypto.timingSafeEqual()` against the stored hash to eliminate timing side-channel attacks.
4. **Brute-Force Rate Limiting**:
   - Maximum **5 failed attempts** per OTP. On the 5th failed attempt, the OTP is permanently invalidated (`isUsed = true`), and the user must request a new code.
   - An application-level rate limiter restricts authentication attempts to 20 requests per 15-minute sliding window.
5. **Resend Cooldown**:
   - A strict **60-second cooldown** is enforced on `/api/v1/auth/otp/resend`. Attempting to resend before the cooldown expires returns HTTP 429 (`OTP_COOLDOWN`).
   - Requesting a new OTP automatically invalidates all previous active OTPs for the same user and purpose.
6. **10-Minute TTL**: OTP codes expire automatically 10 minutes after generation (`expiresAt = now + 10m`).

---

## 3. Environment Variables Configuration

Set these variables in `backend/.env`:

```env
# ==========================================
# SMTP Email Dispatch Configuration
# ==========================================
SMTP_HOST="smtp.sendgrid.net"       # Your SMTP server hostname
SMTP_PORT=587                       # 587 (TLS/STARTTLS) or 465 (SSL)
SMTP_SECURE=false                   # true for port 465, false for port 587
SMTP_USER="apikey"                  # SMTP username
SMTP_PASS="SG.your-sendgrid-api-key" # SMTP password or API token
EMAIL_FROM="SkillSetu Security <no-reply@skillsetu.com>"

# ==========================================
# OTP Parameters
# ==========================================
OTP_EXPIRY_MINUTES=10
OTP_MAX_ATTEMPTS=5
OTP_RESEND_COOLDOWN_SECONDS=60

# Developer Safety Toggle (NEVER set to true in production!)
AUTH_DEV_SHOW_OTP=false
```

---

## 4. SMTP Provider Configurations

### Option A: SendGrid
- `SMTP_HOST`: `smtp.sendgrid.net`
- `SMTP_PORT`: `587`
- `SMTP_SECURE`: `false`
- `SMTP_USER`: `apikey`
- `SMTP_PASS`: Your SendGrid API Key (starts with `SG.`)

### Option B: AWS Simple Email Service (SES)
- `SMTP_HOST`: `email-smtp.us-east-1.amazonaws.com` (replace with your region)
- `SMTP_PORT`: `587`
- `SMTP_SECURE`: `false`
- `SMTP_USER`: Your SES SMTP Username
- `SMTP_PASS`: Your SES SMTP Password

### Option C: Resend
- `SMTP_HOST`: `smtp.resend.com`
- `SMTP_PORT`: `465`
- `SMTP_SECURE`: `true`
- `SMTP_USER`: `resend`
- `SMTP_PASS`: Your Resend API Key (starts with `re_`)

### Option D: Gmail SMTP (Development / Small Scale)
- `SMTP_HOST`: `smtp.gmail.com`
- `SMTP_PORT`: `465`
- `SMTP_SECURE`: `true`
- `SMTP_USER`: `your-email@gmail.com`
- `SMTP_PASS`: Your 16-character Google App Password (generated in Google Account Security)

---

## 5. Development Fallback Mode (No SMTP Server Required)

When `SMTP_HOST` is left empty or undefined:
- SkillSetu's `email.service.js` automatically activates **Development Fallback Mode**.
- No external network connections are attempted.
- The verification code is printed directly to the backend terminal log with ANSI formatting:
  ```
  [EMAIL DEV FALLBACK] To: user@example.com
  [EMAIL DEV FALLBACK] Subject: Verify your SkillSetu account
  [EMAIL DEV FALLBACK] OTP CODE: 849201 (Valid for 10 minutes)
  ```
- If `AUTH_DEV_SHOW_OTP=true` is set, the API will additionally return `devOtp: "849201"` in the JSON response payload for automated testing workflows.

---

## 6. Verification & Automated Test Suites

To verify OTP issuance, hashing, attempt lockout, cooldown, and email verification in your environment, run:

```bash
cd backend
node src/test-auth-otp-google.js
```

All 48 test assertions should pass with 0 failures:
- Cryptographic OTP generation (6-digit, numeric)
- SHA-256 hashed database storage
- Verification with valid OTP
- Rejection of invalid OTP
- Max 5 failed attempts lockout
- 60-second resend cooldown enforcement
- Invalidation of prior active OTPs
- Anti-enumeration forgot password behavior
- Password reset token grant issuance
- Complete password update & session revocation
