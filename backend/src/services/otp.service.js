import crypto from 'node:crypto';
import prisma from '../config/db.js';
import env from '../config/env.js';
import { hashToken, verifyLoginChallengeToken } from '../utils/token.js';
import { ApiError } from '../utils/apiError.js';
import emailService from './email.service.js';

export const OTP_PURPOSES = {
  EMAIL_VERIFICATION: 'EMAIL_VERIFICATION',
  PASSWORD_RESET: 'PASSWORD_RESET',
  LOGIN_OTP: 'LOGIN_OTP',
};

class OtpService {
  /**
   * Generates a cryptographically secure 6-digit numeric OTP string
   * e.g., '482910'
   */
  generateNumericOtp() {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Creates, hashes, persists, and emails an OTP code.
   * Enforces 60-second cooldown on active OTPs.
   * Invalidates previously active codes for this email + purpose.
   */
  async createAndSendOtp({ email, userId = null, purpose, providerLabel = 'Sign-In', skipCooldown = false }) {
    if (!email || typeof email !== 'string') {
      throw ApiError.badRequest('Valid email address is required', 'EMAIL_REQUIRED');
    }

    if (!Object.values(OTP_PURPOSES).includes(purpose)) {
      throw ApiError.badRequest('Invalid OTP purpose specified', 'INVALID_PURPOSE');
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 1. Check for active OTP within resend cooldown window
    if (!skipCooldown) {
      const recentOtp = await prisma.authOtp.findFirst({
        where: {
          email: normalizedEmail,
          purpose,
          consumedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (recentOtp && recentOtp.lastSentAt) {
        const elapsedSeconds = Math.floor((Date.now() - new Date(recentOtp.lastSentAt).getTime()) / 1000);
        const cooldown = env.otp.resendCooldownSeconds;
        if (elapsedSeconds < cooldown) {
          const remaining = cooldown - elapsedSeconds;
          throw ApiError.tooManyRequests(
            `Please wait ${remaining} second${remaining === 1 ? '' : 's'} before requesting a new code.`,
            'OTP_COOLDOWN'
          );
        }
      }
    }

    // 2. Invalidate any previously active OTPs for this email and purpose
    await prisma.authOtp.updateMany({
      where: {
        email: normalizedEmail,
        purpose,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    // 3. Generate raw 6-digit OTP and secure SHA-256 hash
    const rawOtp = this.generateNumericOtp();
    const codeHash = hashToken(rawOtp);
    const expiresAt = new Date(Date.now() + env.otp.expiresMinutes * 60 * 1000);

    // 4. Persist in database
    const otpRecord = await prisma.authOtp.create({
      data: {
        userId,
        email: normalizedEmail,
        purpose,
        codeHash,
        expiresAt,
        attemptCount: 0,
        maxAttempts: env.otp.maxAttempts,
        lastSentAt: new Date(),
      },
    });

    // 5. Send Email via Nodemailer (EmailService); invalidate OTP if dispatch fails so cooldown isn't triggered
    try {
      if (purpose === OTP_PURPOSES.EMAIL_VERIFICATION) {
        await emailService.sendVerificationOtpEmail({ to: normalizedEmail, otp: rawOtp });
      } else if (purpose === OTP_PURPOSES.PASSWORD_RESET) {
        await emailService.sendPasswordResetOtpEmail({ to: normalizedEmail, otp: rawOtp });
      } else if (purpose === OTP_PURPOSES.LOGIN_OTP) {
        await emailService.sendLoginOtpEmail({ to: normalizedEmail, otp: rawOtp, providerLabel });
      }
    } catch (mailError) {
      await prisma.authOtp
        .update({
          where: { id: otpRecord.id },
          data: { consumedAt: new Date() },
        })
        .catch(() => {});
      throw mailError;
    }

    return {
      success: true,
      expiresAt,
      // Dev helper for automated tests and offline inspection
      ...(env.authDevShowOtp && !env.isProduction && { devOtp: rawOtp }),
    };
  }

  /**
   * Verifies an OTP submitted by the user.
   * Performs timing-safe constant-time comparison on hashes.
   * Tracks and enforces attempt limit (max 5 failed attempts).
   * Enforces expiration (10 minutes).
   */
  async verifyOtp({ email, otp, purpose }) {
    if (!email || !otp) {
      throw ApiError.badRequest('Email and 6-digit verification code are required', 'MISSING_OTP_FIELDS');
    }

    const normalizedEmail = email.toLowerCase().trim();
    const cleanOtp = String(otp).trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      throw ApiError.badRequest('Verification code must be exactly 6 numeric digits', 'INVALID_OTP_FORMAT');
    }

    // 1. Fetch latest active OTP for this email and purpose
    const otpRecord = await prisma.authOtp.findFirst({
      where: {
        email: normalizedEmail,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw ApiError.badRequest(
        'Invalid or expired verification code. Please request a new code.',
        'INVALID_OTP'
      );
    }

    // 2. Check if attempt count already exceeded
    if (otpRecord.attemptCount >= otpRecord.maxAttempts) {
      await prisma.authOtp.update({
        where: { id: otpRecord.id },
        data: { consumedAt: new Date() },
      });
      throw ApiError.badRequest(
        'Too many failed verification attempts. This code is now invalid. Please request a new one.',
        'OTP_TOO_MANY_ATTEMPTS'
      );
    }

    // 3. Check expiration
    if (new Date() > new Date(otpRecord.expiresAt)) {
      await prisma.authOtp.update({
        where: { id: otpRecord.id },
        data: { consumedAt: new Date() },
      });
      throw ApiError.badRequest('OTP has expired. Request a new code.', 'OTP_EXPIRED');
    }

    // 4. Constant-time hash comparison
    const submittedHash = hashToken(cleanOtp);
    const storedHashBuf = Buffer.from(otpRecord.codeHash, 'hex');
    const submittedHashBuf = Buffer.from(submittedHash, 'hex');

    const isMatch =
      storedHashBuf.length === submittedHashBuf.length &&
      crypto.timingSafeEqual(storedHashBuf, submittedHashBuf);

    if (!isMatch) {
      const newAttemptCount = otpRecord.attemptCount + 1;
      const isLocked = newAttemptCount >= otpRecord.maxAttempts;

      await prisma.authOtp.update({
        where: { id: otpRecord.id },
        data: {
          attemptCount: newAttemptCount,
          ...(isLocked && { consumedAt: new Date() }),
        },
      });

      if (isLocked) {
        throw ApiError.badRequest(
          'Too many failed verification attempts. This code is now invalid. Please request a new one.',
          'OTP_TOO_MANY_ATTEMPTS'
        );
      }

      const attemptsRemaining = otpRecord.maxAttempts - newAttemptCount;
      throw ApiError.badRequest(
        `Incorrect verification code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
        'INVALID_OTP'
      );
    }

    // 5. Successful verification — consume OTP
    await prisma.authOtp.update({
      where: { id: otpRecord.id },
      data: { consumedAt: new Date() },
    });

    return {
      verified: true,
      userId: otpRecord.userId,
      email: normalizedEmail,
    };
  }

  /**
   * Resend OTP for email verification, login verification, or password reset.
   */
  async resendOtp({ email, purpose, loginToken = null }) {
    if (!email || !purpose) {
      throw ApiError.badRequest('Email and purpose are required', 'MISSING_RESEND_FIELDS');
    }

    const normalizedEmail = email.toLowerCase().trim();

    let providerLabel = 'Sign-In';
    if (purpose === OTP_PURPOSES.LOGIN_OTP) {
      if (!loginToken) {
        throw ApiError.unauthorized(
          'Sign-in session expired. Please sign in again to request a new code.',
          'INVALID_LOGIN_CHALLENGE'
        );
      }
      try {
        const challenge = verifyLoginChallengeToken(loginToken);
        if (challenge.email.toLowerCase().trim() !== normalizedEmail) {
          throw new Error('Challenge email mismatch');
        }
        providerLabel = challenge.provider === 'GOOGLE' ? 'Google Sign-In' : 'Email Sign-In';
      } catch {
        throw ApiError.unauthorized(
          'Sign-in verification session has expired. Please sign in again.',
          'INVALID_LOGIN_CHALLENGE'
        );
      }
    }

    // Look up user if registered
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, status: true },
    });

    // For password reset, don't throw if user not found (anti-enumeration)
    if (purpose === OTP_PURPOSES.PASSWORD_RESET && (!user || user.status === 'SUSPENDED')) {
      return {
        message: 'If an account exists for this email, a new code has been sent.',
      };
    }

    return this.createAndSendOtp({
      email: normalizedEmail,
      userId: user?.id || null,
      purpose,
      providerLabel,
    });
  }
}

export const otpService = new OtpService();
export default otpService;
