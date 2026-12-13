# SkillSetu Google OAuth 2.0 Setup Guide

## 1. Overview

SkillSetu integrates **Google Identity Services (GIS)** for Google Sign-In and Registration. This architecture provides seamless, one-tap and button-driven authentication with the following properties:
- **Zero Secrets on Client**: The browser receives only a public `VITE_GOOGLE_CLIENT_ID`.
- **Backend Cryptographic Verification**: The backend validates the Google OpenID Connect ID Token using Google's public certificates via `google-auth-library`.
- **Automatic Account Linking**: Existing email/password accounts can link their Google identity without losing data or permissions.

---

## 2. Google Cloud Console Configuration

### Step 1: Create or Select a Google Cloud Project
1. Navigate to the [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project dropdown at the top and click **New Project**.
3. Name your project (e.g., `SkillSetu-Production` or `SkillSetu-Staging`) and click **Create**.

### Step 2: Configure OAuth Consent Screen
1. In the left navigation, go to **APIs & Services** > **OAuth consent screen**.
2. Select **External** (available to any user with a Google account) and click **Create**.
3. Fill in the App Information:
   - **App name**: `SkillSetu Intelligence OS`
   - **User support email**: Your support or administrator email.
   - **Developer contact information**: Your contact email.
4. Click **Save and Continue**.
5. Under **Scopes**, click **Add or Remove Scopes** and select:
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `openid`
6. Click **Update** > **Save and Continue**.
7. If your app is in "Testing" mode, add your test Google accounts under **Test users**.

### Step 3: Create OAuth 2.0 Web Client ID
1. In the left navigation, go to **APIs & Services** > **Credentials**.
2. Click **Create Credentials** > **OAuth client ID**.
3. Select **Application type**: **Web application**.
4. Set **Name**: `SkillSetu Web Client`.
5. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (Vite development server)
   - `http://localhost:5000` (Backend origin)
   - `https://your-production-domain.com` (Your production domain)
6. Under **Authorized redirect URIs**, add:
   - `http://localhost:5173`
   - `https://your-production-domain.com`
7. Click **Create**.
8. Copy the **Client ID** (format: `xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com`).

---

## 3. Environment Variables Configuration

### Frontend Configuration (`.env`)
Add the public Client ID to your root `.env` file:
```env
VITE_GOOGLE_CLIENT_ID="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
```

### Backend Configuration (`backend/.env`)
Add the Client ID and Client Secret to `backend/.env`:
```env
GOOGLE_CLIENT_ID="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
```

---

## 4. Architectural Verification Flow

```
+----------+              +-----------------------+              +-------------------+
| Browser  |              | Google Identity Server|              | SkillSetu Backend |
+----+-----+              +-----------+-----------+              +---------+---------+
     |                                |                                    |
     | 1. Trigger Google Sign-In      |                                    |
     |------------------------------->|                                    |
     |                                |                                    |
     | 2. User consents & logs in     |                                    |
     |<-------------------------------|                                    |
     |    Returns ID Token (JWT)      |                                    |
     |                                                                     |
     | 3. POST /api/v1/auth/google { credential: ID_TOKEN }                |
     |-------------------------------------------------------------------->|
     |                                                                     |
     |                                | 4. Fetch Google Public Certs       |
     |                                |<-----------------------------------|
     |                                |----------------------------------->|
     |                                                                     |
     |                                                                     | 5. Verify Claims:
     |                                                                     |    - audience matches
     |                                                                     |    - email_verified = true
     |                                                                     |    - sub extracted
     |                                                                     | 6. Upsert User & Issue
     |                                                                     |    SkillSetu JWT Session
     | 7. Return { accessToken, user }                                     |
     |<--------------------------------------------------------------------|
```

---

## 5. Troubleshooting & FAQ

| Symptom | Probable Cause | Resolution |
|---|---|---|
| `Google Sign-In is not configured yet` | `VITE_GOOGLE_CLIENT_ID` is empty | Set `VITE_GOOGLE_CLIENT_ID` in `.env` and restart Vite. |
| `[GSI_LOGGER]: The given origin is not allowed` | JavaScript origin not registered | Add `http://localhost:5173` to Authorized JavaScript Origins in GCP. |
| `GOOGLE_AUTH_FAILED: Invalid Google ID token` | `GOOGLE_CLIENT_ID` mismatch | Ensure `GOOGLE_CLIENT_ID` in `backend/.env` matches `VITE_GOOGLE_CLIENT_ID`. |
| Popup closes immediately | Third-party cookies blocked | Enable cookies for `accounts.google.com` or use redirect mode. |
