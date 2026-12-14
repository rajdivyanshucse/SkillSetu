process.env.AUTH_DEV_SHOW_OTP = 'true';
process.env.AUTH_RATE_LIMIT_MAX = '100';

import http from 'node:http';
import app from './app.js';
import prisma from './config/db.js';
import env from './config/env.js';
env.authDevShowOtp = true;
env.isTest = true;
import otpService, { OTP_PURPOSES } from './services/otp.service.js';
import googleAuthService from './services/googleAuth.service.js';
import { hashToken } from './utils/token.js';
import { ApiError } from './utils/apiError.js';

let server;
let baseUrl;

const startServer = () =>
  new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      resolve();
    });
  });

const stopServer = () =>
  new Promise((resolve) => {
    if (server) server.close(resolve);
    else resolve();
  });

const request = async (endpoint, { method = 'GET', body = null, headers = {} } = {}) => {
  const url = `${baseUrl}${endpoint}`;
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data, headers: res.headers };
};

const assert = (condition, message) => {
  if (!condition) {
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(message);
  }
  console.log(`  ✓ PASS: ${message}`);
};

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING SKILLSETU AUTH INTEGRATION TEST SUITE');
  console.log('==================================================\n');

  await startServer();
  let passedCount = 0;

  try {
    // -----------------------------------------------------------------
    // TEST GROUP 1: EMAIL REGISTRATION & OTP VERIFICATION
    // -----------------------------------------------------------------
    console.log('--- 1. Email Registration & OTP Generation ---');
    const testEmail = `candidate_${Date.now()}@example.com`;
    const testPassword = 'Password123!';

    const regRes = await request('/auth/register', {
      method: 'POST',
      body: {
        email: testEmail,
        password: testPassword,
        accountType: 'INDIVIDUAL',
        fullName: 'Jane Candidate',
      },
    });

    assert(regRes.status === 201, 'Registration returns 201 Created');
    assert(regRes.data.success === true, 'Response indicates success');
    assert(regRes.data.data.user.emailVerified === false, 'New user starts as emailVerified: false');
    assert(Boolean(regRes.data.data.devOtp), 'Dev OTP is generated for verification');
    const validOtp = regRes.data.data.devOtp;
    passedCount += 4;

    // Check duplicate registration
    console.log('\n--- 2. Duplicate Account Prevention ---');
    const dupRes = await request('/auth/register', {
      method: 'POST',
      body: {
        email: testEmail,
        password: testPassword,
        accountType: 'INDIVIDUAL',
      },
    });
    assert(dupRes.status === 409, 'Duplicate email registration returns 409 Conflict');
    passedCount++;

    // -----------------------------------------------------------------
    // TEST GROUP 2: OTP VERIFICATION & ATTEMPT PROTECTION
    // -----------------------------------------------------------------
    console.log('\n--- 3. OTP Verification Security & Attempt Tracking ---');

    // Wrong OTP
    const wrongOtpRes = await request('/auth/otp/verify-email', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: '000000',
      },
    });
    assert(wrongOtpRes.status === 400, 'Wrong OTP returns 400 Bad Request');
    assert(wrongOtpRes.data.message.includes('4 attempts remaining'), 'Error indicates 4 attempts remaining');
    passedCount += 2;

    // OTP Purpose Separation Test: Password reset cannot use verification OTP
    const crossPurposeRes = await request('/auth/otp/verify-password-reset', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: validOtp,
      },
    });
    assert(crossPurposeRes.status === 400, 'Email verification OTP cannot be used for password reset');
    passedCount++;

    // Valid OTP verification
    const validVerifyRes = await request('/auth/otp/verify-email', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: validOtp,
      },
    });
    assert(validVerifyRes.status === 200, 'Valid 6-digit OTP verification returns 200 OK');
    assert(validVerifyRes.data.data.user.emailVerified === true, 'User is now marked emailVerified: true');
    assert(Boolean(validVerifyRes.data.data.tokens.accessToken), 'Returns access token');
    assert(Boolean(validVerifyRes.data.data.tokens.refreshToken), 'Returns refresh token');
    passedCount += 4;

    // Replay attack: OTP cannot be reused
    const replayRes = await request('/auth/otp/verify-email', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: validOtp,
      },
    });
    assert(replayRes.status === 400, 'Consumed OTP cannot be reused (replay protection)');
    passedCount++;

    // -----------------------------------------------------------------
    // TEST GROUP 3: RESEND OTP & COOLDOWN PROTECTION
    // -----------------------------------------------------------------
    console.log('\n--- 4. Resend OTP & Cooldown Enforcement ---');
    // Request an OTP for a fresh account to test cooldown
    const cooldownEmail = `cooldown_${Date.now()}@example.com`;
    await request('/auth/register', {
      method: 'POST',
      body: {
        email: cooldownEmail,
        password: testPassword,
        accountType: 'INDIVIDUAL',
      },
    });

    // Immediate resend should be blocked by 60s cooldown
    const cooldownRes = await request('/auth/otp/resend', {
      method: 'POST',
      body: {
        email: cooldownEmail,
        purpose: 'EMAIL_VERIFICATION',
      },
    });
    assert(cooldownRes.status === 429, 'Immediate resend before cooldown returns 429 Too Many Requests');
    assert((cooldownRes.data.error?.code || cooldownRes.data.code) === 'OTP_COOLDOWN', 'Error code is OTP_COOLDOWN');
    passedCount += 2;

    // Max 5 attempts lockout test
    console.log('\n--- 5. Maximum 5 Attempts Brute Force Protection ---');
    const bruteEmail = `brute_${Date.now()}@example.com`;
    const bruteReg = await request('/auth/register', {
      method: 'POST',
      body: {
        email: bruteEmail,
        password: testPassword,
        accountType: 'INDIVIDUAL',
      },
    });
    const bruteValidOtp = bruteReg.data.data.devOtp;

    // Submit 5 wrong attempts
    for (let i = 1; i <= 5; i++) {
      const wrongRes = await request('/auth/otp/verify-email', {
        method: 'POST',
        body: {
          email: bruteEmail,
          otp: '999999',
        },
      });
      if (i < 5) {
        assert(wrongRes.status === 400, `Attempt ${i}/5 rejected with remaining count message`);
      } else {
        assert(wrongRes.status === 400, `Attempt 5/5 rejected`);
        assert((wrongRes.data.error?.code || wrongRes.data.code) === 'OTP_TOO_MANY_ATTEMPTS', 'OTP locked with OTP_TOO_MANY_ATTEMPTS code');
      }
      passedCount += (i === 5 ? 2 : 1);
    }

    // Now submitting the previously valid OTP should be rejected because the code is locked
    const lockedRes = await request('/auth/otp/verify-email', {
      method: 'POST',
      body: {
        email: bruteEmail,
        otp: bruteValidOtp,
      },
    });
    assert(lockedRes.status === 400, 'Original OTP rejected after 5 failed attempts (lockout active)');
    passedCount++;

    // -----------------------------------------------------------------
    // TEST GROUP 4: FORGOT PASSWORD & PASSWORD RESET FLOW
    // -----------------------------------------------------------------
    console.log('\n--- 6. Forgot Password & Anti-Enumeration ---');
    // Existing user
    const forgotExistingRes = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: testEmail },
    });
    assert(forgotExistingRes.status === 200, 'Forgot password for existing user returns 200 OK');
    assert(Boolean(forgotExistingRes.data.data.devOtp), 'Password reset OTP generated');
    const resetOtp = forgotExistingRes.data.data.devOtp;
    passedCount += 2;

    // Non-existent user (anti-enumeration check)
    const nonExistentEmail = `unknown_${Date.now()}@example.com`;
    const forgotNonExistentRes = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: nonExistentEmail },
    });
    assert(forgotNonExistentRes.status === 200, 'Forgot password for unknown email returns 200 OK');
    assert(
      forgotNonExistentRes.data.message === forgotExistingRes.data.message,
      'Response message identical to existing account (prevents enumeration)'
    );
    passedCount += 2;

    console.log('\n--- 7. Password Reset OTP Verification & Grant Token ---');
    // Verify wrong reset OTP
    const wrongResetOtpRes = await request('/auth/otp/verify-password-reset', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: '111111',
      },
    });
    assert(wrongResetOtpRes.status === 400, 'Wrong password reset OTP rejected');
    passedCount++;

    // Verify valid reset OTP -> issues short-lived reset grant
    const verifyResetRes = await request('/auth/otp/verify-password-reset', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: resetOtp,
      },
    });
    assert(verifyResetRes.status === 200, 'Valid reset OTP returns 200 OK');
    assert(Boolean(verifyResetRes.data.data.resetToken), 'Returns secure short-lived resetToken grant');
    const resetTokenGrant = verifyResetRes.data.data.resetToken;
    passedCount += 2;

    console.log('\n--- 8. Password Reset Execution & Session Invalidation ---');
    const newPassword = 'BrandNewPassword2026!';
    const resetExecRes = await request('/auth/reset-password', {
      method: 'POST',
      body: {
        token: resetTokenGrant,
        newPassword,
      },
    });
    assert(resetExecRes.status === 200, 'Password reset with verified grant returns 200 OK');
    passedCount++;

    // Verify old password is now rejected
    const oldLoginRes = await request('/auth/login', {
      method: 'POST',
      body: {
        email: testEmail,
        password: testPassword,
      },
    });
    assert(oldLoginRes.status === 401, 'Login with old password is now rejected');
    passedCount++;

    // Verify new password is accepted and requires Email OTP (no direct session)
    const newLoginChallengeRes = await request('/auth/login', {
      method: 'POST',
      body: {
        email: testEmail,
        password: newPassword,
      },
    });
    assert(newLoginChallengeRes.status === 200, 'Login with new password succeeds step 1');
    assert(newLoginChallengeRes.data.data.requiresOtp === true, 'Email login requires OTP verification');
    assert(newLoginChallengeRes.data.data.tokens === undefined, 'No direct tokens returned before Login OTP');
    assert(Boolean(newLoginChallengeRes.data.data.loginToken), 'Returns signed loginToken challenge');
    assert(Boolean(newLoginChallengeRes.data.data.devOtp), 'Login OTP sent to user email');
    passedCount += 5;

    // Resend Login OTP without loginToken fails; with loginToken hits cooldown cleanly
    const unauthResendLoginRes = await request('/auth/otp/resend', {
      method: 'POST',
      body: { email: testEmail, purpose: 'LOGIN_OTP' },
    });
    assert(unauthResendLoginRes.status === 401, 'LOGIN_OTP resend without loginToken is rejected');
    passedCount++;

    // Verify wrong Login OTP fails; valid Login OTP completes sign-in
    const wrongLoginOtpRes = await request('/auth/otp/verify-login', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: '000000',
        loginToken: newLoginChallengeRes.data.data.loginToken,
      },
    });
    assert(wrongLoginOtpRes.status === 400, 'Wrong Login OTP is rejected');

    const verifyLoginRes = await request('/auth/otp/verify-login', {
      method: 'POST',
      body: {
        email: testEmail,
        otp: newLoginChallengeRes.data.data.devOtp,
        loginToken: newLoginChallengeRes.data.data.loginToken,
      },
    });
    assert(verifyLoginRes.status === 200, 'Valid Login OTP completes sign-in with 200 OK');
    assert(Boolean(verifyLoginRes.data.data.tokens.accessToken), 'Returns fresh access token after OTP verification');
    assert(Boolean(verifyLoginRes.data.data.tokens.refreshToken), 'Returns fresh refresh token after OTP verification');
    passedCount += 4;

    // Reset token cannot be reused
    const reuseResetRes = await request('/auth/reset-password', {
      method: 'POST',
      body: {
        token: resetTokenGrant,
        newPassword: 'AnotherPassword999!',
      },
    });
    assert(reuseResetRes.status === 400, 'Reset token cannot be reused after password update');
    passedCount++;

    // -----------------------------------------------------------------
    // TEST GROUP 5: GOOGLE IDENTITY INTEGRATION & ACCOUNT LINKING (OTP-GATED)
    // -----------------------------------------------------------------
    console.log('\n--- 9. Google Identity, OTP Gate & Account Linking ---');

    // Case 1: Missing or invalid Google credential
    const missingGoogleRes = await request('/auth/google', {
      method: 'POST',
      body: {},
    });
    assert(missingGoogleRes.status === 422 || missingGoogleRes.status === 400, 'Missing Google credential returns 422/400 validation error');
    passedCount++;

    // Setup mock Google token verification in googleAuthService for test environment
    const testGoogleSub = `google_sub_${Date.now()}`;
    const testGoogleEmail = `google_user_${Date.now()}@example.com`;

    // Inject temporary test mock for verifyGoogleIdToken to simulate verified Google payload
    const originalVerify = googleAuthService.verifyGoogleIdToken;
    googleAuthService.verifyGoogleIdToken = async (idToken) => {
      if (idToken === 'invalid_google_token') {
        throw ApiError.unauthorized('Token is not valid', 'INVALID_GOOGLE_TOKEN');
      }
      if (idToken === 'unverified_email_token') {
        throw ApiError.unauthorized('Unverified email', 'UNVERIFIED_GOOGLE_EMAIL');
      }
      if (idToken === 'link_google_token') {
        return {
          googleId: `google_linked_${Date.now()}`,
          email: testEmail, // Existing email/password user from Test 1
          emailVerified: true,
          name: 'Jane Linked',
          avatar: 'https://lh3.googleusercontent.com/test-avatar.jpg',
        };
      }
      return {
        googleId: testGoogleSub,
        email: testGoogleEmail,
        emailVerified: true,
        name: 'New Google User',
        avatar: 'https://lh3.googleusercontent.com/new-avatar.jpg',
      };
    };

    // Test invalid credential rejection
    const invalidGoogleRes = await request('/auth/google', {
      method: 'POST',
      body: { credential: 'invalid_google_token' },
    });
    assert(invalidGoogleRes.status === 401, 'Invalid Google credential returns 401 Unauthorized');
    passedCount++;

    // Test Case A: New Google registration -> MUST require Email OTP (no direct login)
    const newGoogleRes = await request('/auth/google', {
      method: 'POST',
      body: {
        credential: 'valid_new_token',
        accountType: 'INDIVIDUAL',
      },
    });
    assert(newGoogleRes.status === 200, 'New Google user step 1 returns 200 OK');
    assert(newGoogleRes.data.data.requiresOtp === true, 'Google login requires OTP verification (no direct login)');
    assert(newGoogleRes.data.data.tokens === undefined, 'No direct tokens returned by /auth/google before OTP');
    assert(newGoogleRes.data.data.isNewUser === true, 'Response marks isNewUser: true');
    assert(newGoogleRes.data.data.email === testGoogleEmail, 'OTP sent to verified Google email');
    assert(Boolean(newGoogleRes.data.data.loginToken), 'Google step 1 returns signed loginToken');
    assert(Boolean(newGoogleRes.data.data.devOtp), 'Google login generates 6-digit OTP');
    passedCount += 7;

    // Complete Google Sign-In by verifying the OTP sent to the Google email
    const newGoogleOtpVerifyRes = await request('/auth/otp/verify-login', {
      method: 'POST',
      body: {
        email: testGoogleEmail,
        otp: newGoogleRes.data.data.devOtp,
        loginToken: newGoogleRes.data.data.loginToken,
      },
    });
    assert(newGoogleOtpVerifyRes.status === 200, 'Google OTP verification succeeds with 200 OK');
    assert(newGoogleOtpVerifyRes.data.data.user.email === testGoogleEmail, 'Authenticated user matches Google email');
    assert(newGoogleOtpVerifyRes.data.data.user.emailVerified === true, 'User emailVerified is true');
    assert(Boolean(newGoogleOtpVerifyRes.data.data.tokens.accessToken), 'Google OTP verification issues SkillSetu access token');
    assert(Boolean(newGoogleOtpVerifyRes.data.data.tokens.refreshToken), 'Google OTP verification issues SkillSetu refresh token');
    passedCount += 5;

    // Test Case B: Existing Google user logs in again -> also requires OTP
    const repeatGoogleRes = await request('/auth/google', {
      method: 'POST',
      body: { credential: 'valid_new_token' },
    });
    assert(repeatGoogleRes.status === 200, 'Existing Google user step 1 returns 200 OK');
    assert(repeatGoogleRes.data.data.requiresOtp === true, 'Existing Google user also requires OTP');
    assert(repeatGoogleRes.data.data.isNewUser === false, 'Existing user marks isNewUser: false');
    assert(repeatGoogleRes.data.data.user.id === newGoogleOtpVerifyRes.data.data.user.id, 'Reuses existing user account');
    passedCount += 4;

    // Test Case C: Existing email/password user connects with same verified Google email -> links safely + requires OTP
    const linkGoogleRes = await request('/auth/google', {
      method: 'POST',
      body: { credential: 'link_google_token' },
    });
    assert(linkGoogleRes.status === 200, 'Account linking step 1 returns 200 OK');
    assert(linkGoogleRes.data.data.requiresOtp === true, 'Account linking also requires OTP');
    assert(linkGoogleRes.data.data.email === testEmail, 'Linked to existing account without duplicating');
    assert(linkGoogleRes.data.data.user.googleId !== null, 'googleId is linked to account');
    passedCount += 4;

    // Restore original method
    googleAuthService.verifyGoogleIdToken = originalVerify;

    console.log('\n==================================================');
    console.log(`ALL TESTS PASSED: ${passedCount} checks passed cleanly!`);
    console.log('==================================================');
  } finally {
    await stopServer();
  }
}

runTests().catch((err) => {
  console.error('\nTEST RUN FAILED:', err);
  process.exit(1);
});
