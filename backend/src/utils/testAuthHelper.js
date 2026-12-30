import env from '../config/env.js';

/**
 * Configures non-SMTP isolated test mode and deterministic test-only OTP visibility
 * so backend verification suites exercise real auth flows without sending live emails.
 */
export const initIsolatedTestEnv = () => {
  env.isTest = true;
  env.authDevShowOtp = true;
};

/**
 * Completes the mandatory 2-step Email OTP login flow against a running test server.
 * Accepts either a full API prefix base URL (e.g. http://127.0.0.1:5000/api/v1)
 * or root server URL when passing loginPath = '/api/v1/auth/login'.
 */
export const loginWithOtp = async (baseUrl, { email, password, apiPrefix = '/api/v1' }) => {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const prefix = normalizedBase.endsWith(apiPrefix) ? '' : apiPrefix;

  const step1Res = await fetch(`${normalizedBase}${prefix}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const step1Body = await step1Res.json().catch(() => null);

  if (step1Body?.data?.tokens?.accessToken) {
    return { status: step1Res.status, body: step1Body, data: step1Body };
  }

  const loginToken = step1Body?.data?.loginToken;
  const otp = step1Body?.data?.devOtp;
  if (!loginToken || !otp) {
    return { status: step1Res.status, body: step1Body, data: step1Body };
  }

  const step2Res = await fetch(`${normalizedBase}${prefix}/auth/otp/verify-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp, loginToken }),
  });
  const step2Body = await step2Res.json().catch(() => null);
  return { status: step2Res.status, body: step2Body, data: step2Body };
};

export default {
  initIsolatedTestEnv,
  loginWithOtp,
};
