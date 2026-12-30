import { OAuth2Client } from 'google-auth-library';
import prisma from '../config/db.js';
import env from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { generateLoginChallengeToken } from '../utils/token.js';
import { logAuthEvent } from './audit.service.js';
import otpService, { OTP_PURPOSES } from './otp.service.js';

const client = new OAuth2Client(env.google.clientId || undefined);

/**
 * Sanitizes user object to remove sensitive internal fields
 */
const sanitizeUser = (user) => {
  if (!user) return null;
  const { passwordHash, failedLoginAttempts, lockedUntil, ...safeUser } = user;
  return {
    ...safeUser,
    role: safeUser.role || 'USER',
  };
};

/**
 * Verifies a Google ID token / credential using Google Identity Services public keys
 * and validates critical claims (sub, aud, iss, email, email_verified).
 * @param {string} idToken
 * @returns {Promise<Object>} Verified payload
 */
export const verifyGoogleIdToken = async (idToken) => {
  if (!idToken || typeof idToken !== 'string') {
    throw ApiError.badRequest('Google credential / ID token is required', 'GOOGLE_CREDENTIAL_REQUIRED');
  }

  if (!env.google.clientId) {
    throw ApiError.internal(
      'Google authentication is not configured on this server (GOOGLE_CLIENT_ID missing)',
      'GOOGLE_AUTH_NOT_CONFIGURED'
    );
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: env.google.clientId,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      throw ApiError.unauthorized('Invalid Google ID token payload', 'INVALID_GOOGLE_TOKEN');
    }

    // 1. Validate Subject (stable provider ID)
    if (!payload.sub) {
      throw ApiError.unauthorized('Google token missing sub claim', 'INVALID_GOOGLE_SUB');
    }

    // 2. Validate Email
    if (!payload.email) {
      throw ApiError.unauthorized('Google token does not contain an email address', 'MISSING_GOOGLE_EMAIL');
    }

    // 3. Validate Email Verification status from Google
    if (payload.email_verified !== true) {
      throw ApiError.unauthorized(
        'Your Google account email has not been verified by Google. Please verify it with Google first.',
        'UNVERIFIED_GOOGLE_EMAIL'
      );
    }

    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase().trim(),
      emailVerified: true,
      name: payload.name || `${payload.given_name || ''} ${payload.family_name || ''}`.trim(),
      avatar: payload.picture || null,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw ApiError.unauthorized(
      `Google credential verification failed: ${error.message}`,
      'GOOGLE_VERIFICATION_FAILED'
    );
  }
};

export const googleAuthService = {
  verifyGoogleIdToken: (idToken) => verifyGoogleIdToken(idToken),
  authenticateWithGoogle: (params) => authenticateWithGoogle(params),
};

/**
 * Handles Google authentication (Sign-In or Registration).
 * Seamlessly resolves existing Google account, links verified email account,
 * or provisions a new user with verified status.
 * Participates in identical SkillSetu JWT session lifecycle.
 */
export const authenticateWithGoogle = async ({
  credential,
  accountType = 'INDIVIDUAL',
  ipAddress = null,
  userAgent = null,
}) => {
  // 1. Verify credential cryptographically with Google
  const googleData = await googleAuthService.verifyGoogleIdToken(credential);

  const { googleId, email, name, avatar } = googleData;

  // 2. Case A: Existing user already linked by googleId
  let user = await prisma.user.findUnique({
    where: { googleId },
    include: {
      profile: true,
      organizationMemberships: {
        include: {
          organization: true,
        },
      },
    },
  });

  let isNewUser = false;

  if (user) {
    // Check if suspended
    if (user.status === 'SUSPENDED') {
      throw ApiError.forbidden('Your account has been suspended. Please contact support.', 'ACCOUNT_SUSPENDED');
    }

    // Ensure INDIVIDUAL Google user has a populated IndividualProfile fullName
    if (user.accountType === 'INDIVIDUAL' && !user.profile) {
      await prisma.individualProfile.create({
        data: {
          userId: user.id,
          fullName: name || email.split('@')[0],
          completeness: 25,
        },
      });
    } else if (user.accountType === 'INDIVIDUAL' && user.profile && !user.profile.fullName && name) {
      await prisma.individualProfile.update({
        where: { userId: user.id },
        data: { fullName: name },
      });
    }

    // Update avatar if newly available & last login
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        avatar: user.avatar || avatar,
      },
      include: {
        profile: true,
        organizationMemberships: {
          include: {
            organization: true,
          },
        },
      },
    });

    await logAuthEvent({
      userId: user.id,
      action: 'GOOGLE_LOGIN',
      ipAddress,
      userAgent,
      metadata: { googleId, email },
    });
  } else {
    // 3. Case B: Existing user with same verified email -> safely link Google identity
    const existingEmailUser = await prisma.user.findUnique({
      where: { email },
      include: {
        profile: true,
        organizationMemberships: {
          include: {
            organization: true,
          },
        },
      },
    });

    if (existingEmailUser) {
      if (existingEmailUser.status === 'SUSPENDED') {
        throw ApiError.forbidden('Your account has been suspended. Please contact support.', 'ACCOUNT_SUSPENDED');
      }

      // Safely link Google identity to existing verified email user
      user = await prisma.user.update({
        where: { id: existingEmailUser.id },
        data: {
          googleId,
          avatar: existingEmailUser.avatar || avatar,
          emailVerified: true,
          emailVerifiedAt: existingEmailUser.emailVerifiedAt || new Date(),
          lastLoginAt: new Date(),
        },
        include: {
          profile: true,
          organizationMemberships: {
            include: {
              organization: true,
            },
          },
        },
      });

      await logAuthEvent({
        userId: user.id,
        action: 'GOOGLE_ACCOUNT_LINKED',
        ipAddress,
        userAgent,
        metadata: { googleId, email },
      });
    } else {
      // 4. Case C: New Google user -> provision account
      isNewUser = true;

      user = await prisma.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            email,
            googleId,
            avatar,
            passwordHash: null,
            accountType: accountType || 'INDIVIDUAL',
            role: 'USER',
            status: 'ACTIVE',
            emailVerified: true,
            emailVerifiedAt: new Date(),
            lastLoginAt: new Date(),
          },
        });

        if (accountType === 'ORGANIZATION') {
          const orgName = `${email.split('@')[0]} Org`;
          const org = await tx.organization.create({
            data: {
              name: orgName,
              industry: 'Technology',
              companySize: '11-50',
              status: 'ACTIVE',
            },
          });

          await tx.organizationMember.create({
            data: {
              userId: newUser.id,
              organizationId: org.id,
              role: 'ADMIN',
              accessLevel: 'Admin',
              status: 'ACTIVE',
            },
          });
        } else {
          await tx.individualProfile.create({
            data: {
              userId: newUser.id,
              fullName: name || email.split('@')[0],
              completeness: 25,
            },
          });
        }

        return tx.user.findUnique({
          where: { id: newUser.id },
          include: {
            profile: true,
            organizationMemberships: {
              include: {
                organization: true,
              },
            },
          },
        });
      });

      await logAuthEvent({
        userId: user.id,
        action: 'GOOGLE_REGISTER',
        ipAddress,
        userAgent,
        metadata: { googleId, email, accountType },
      });
    }
  }

  // 5. Do NOT create an authenticated session directly with Google — require Email OTP verification
  const otpResult = await otpService.createAndSendOtp({
    email: user.email,
    userId: user.id,
    purpose: OTP_PURPOSES.LOGIN_OTP,
    providerLabel: 'Google Sign-In',
    skipCooldown: true,
  });

  const loginToken = generateLoginChallengeToken({
    userId: user.id,
    email: user.email,
    provider: 'GOOGLE',
    isNewUser,
  });

  await logAuthEvent({
    userId: user.id,
    action: 'GOOGLE_OTP_SENT',
    ipAddress,
    userAgent,
    metadata: { googleId, email: user.email, isNewUser },
  });

  return {
    requiresOtp: true,
    purpose: OTP_PURPOSES.LOGIN_OTP,
    provider: 'GOOGLE',
    email: user.email,
    loginToken,
    isNewUser,
    user: {
      id: user.id,
      email: user.email,
      accountType: user.accountType,
      role: user.role || 'USER',
      googleId: user.googleId,
    },
    ...(otpResult?.devOtp && { devOtp: otpResult.devOtp }),
  };
};

export default googleAuthService;
