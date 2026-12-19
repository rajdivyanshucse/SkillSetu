import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

const SOCKET_TIMEOUT_CONFIG = {
  family: 4, // Force IPv4 to prevent ENETUNREACH/timeout on cloud containers lacking outbound IPv6
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
};

class EmailService {
  constructor() {
    this.transporter = null;
    this.hasSmtpConfigured = Boolean(
      (env.smtp.host || env.smtp.service) && env.smtp.user && env.smtp.pass
    );

    if (this.hasSmtpConfigured) {
      try {
        const transportOptions = env.smtp.host
          ? {
              host: env.smtp.host,
              port: env.smtp.port,
              secure: env.smtp.secure,
              ...(env.smtp.port === 587 && !env.smtp.secure ? { requireTLS: true } : {}),
              auth: {
                user: env.smtp.user,
                pass: env.smtp.pass,
              },
              ...SOCKET_TIMEOUT_CONFIG,
            }
          : {
              service: env.smtp.service,
              auth: {
                user: env.smtp.user,
                pass: env.smtp.pass,
              },
              ...SOCKET_TIMEOUT_CONFIG,
            };

        this.transporter = nodemailer.createTransport(transportOptions);
      } catch (err) {
        console.error('[EmailService] Failed to initialize Nodemailer transporter:', err.message);
        this.transporter = null;
      }
    }
  }

  /**
   * Internal helper to dispatch email via Nodemailer SMTP or dev fallback
   */
  async _sendMail({ to, subject, text, html }) {
    if (env.isTest) {
      return { messageId: `test-${Date.now()}` };
    }

    if (this.transporter && this.hasSmtpConfigured) {
      const mailPayload = {
        from: env.smtp.from || env.smtp.user,
        to,
        subject,
        text,
        html,
      };

      try {
        return await this.transporter.sendMail(mailPayload);
      } catch (err) {
        let activeErr = err;
        const isNetworkOrTimeout = ['ETIMEDOUT', 'ENETUNREACH', 'ECONNREFUSED', 'ESOCKET'].includes(activeErr.code);
        const isGmail =
          env.smtp.service?.toLowerCase() === 'gmail' ||
          env.smtp.host?.toLowerCase() === 'smtp.gmail.com';

        // Retry once via Nodemailer over port 587 STARTTLS when Gmail port 465 socket times out
        if (isNetworkOrTimeout && isGmail && env.smtp.port !== 587) {
          try {
            const fallbackTransport = nodemailer.createTransport({
              host: 'smtp.gmail.com',
              port: 587,
              secure: false,
              requireTLS: true,
              auth: {
                user: env.smtp.user,
                pass: env.smtp.pass,
              },
              ...SOCKET_TIMEOUT_CONFIG,
            });
            return await fallbackTransport.sendMail(mailPayload);
          } catch (fallbackErr) {
            console.error('[EmailService] Nodemailer SMTP 587 fallback failed:', fallbackErr.code, fallbackErr.message);
            activeErr = fallbackErr;
          }
        }

        console.error('[EmailService] Nodemailer SMTP delivery error:', activeErr.code || 'SMTP_ERROR', activeErr.message);

        if (['ETIMEDOUT', 'ENETUNREACH', 'ECONNREFUSED', 'ESOCKET'].includes(activeErr.code)) {
          throw ApiError.internal(
            `Nodemailer could not reach SMTP server (${activeErr.code}). Check SMTP_HOST/SMTP_PORT, or ensure your host does not block outbound SMTP ports 465/587 (use Vercel /api/v1 or an SMTP relay on port 2525).`,
            'EMAIL_DELIVERY_FAILED'
          );
        }

        if (activeErr.code === 'EAUTH' || activeErr.responseCode === 535) {
          throw ApiError.internal(
            'Nodemailer SMTP authentication failed (535/EAUTH). Verify SMTP_USER and your Gmail App Password.',
            'EMAIL_DELIVERY_FAILED'
          );
        }

        throw ApiError.internal(
          `Nodemailer failed to send email (${activeErr.code || 'SMTP_ERROR'}): ${activeErr.message}`,
          'EMAIL_DELIVERY_FAILED'
        );
      }
    }

    // Development fallback when SMTP credentials are not configured yet
    if (!env.isProduction) {
      return { messageId: `dev-${Date.now()}` };
    }

    console.warn('[EmailService] Nodemailer SMTP not configured in production. Cannot send OTP email.');
    throw ApiError.internal(
      'Email OTP service is not configured on this server (SMTP environment variables missing).',
      'EMAIL_SERVICE_NOT_CONFIGURED'
    );
  }

  /**
   * Send Email Verification OTP (Registration)
   */
  async sendVerificationOtpEmail({ to, otp }) {
    const subject = 'Verify your SkillSetu email';
    const text = `Your SkillSetu verification code is:\n\n${otp}\n\nThis code expires in ${env.otp.expiresMinutes} minutes.\n\nIf you did not create this account, you can ignore this email.`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <div style="margin-bottom: 24px;">
          <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 22px; font-weight: 700;">Verify your SkillSetu email</h2>
          <p style="margin: 0; color: #64748b; font-size: 14px;">Please use the following 6-digit verification code to complete your registration:</p>
        </div>
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #4338ca;">${otp}</span>
        </div>
        <p style="margin: 0 0 16px 0; color: #64748b; font-size: 13px;">This code expires in <strong>${env.otp.expiresMinutes} minutes</strong>. For your security, never share this code with anyone.</p>
        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
        <p style="margin: 0; color: #94a3b8; font-size: 12px;">If you did not create a SkillSetu account, you can safely ignore this email.</p>
      </div>
    `;

    if (env.authDevShowOtp && !env.isProduction) {
      console.log(`[AUTH DEV ONLY] Email Verification OTP for ${to}: [ ${otp} ]`);
    }

    return this._sendMail({ to, subject, text, html });
  }

  /**
   * Send Login 2FA OTP (Email/Password Sign-In and Google Sign-In)
   */
  async sendLoginOtpEmail({ to, otp, providerLabel = 'Sign-In' }) {
    const subject = 'Your SkillSetu sign-in code';
    const text = `Your SkillSetu ${providerLabel} verification code is:\n\n${otp}\n\nThis code expires in ${env.otp.expiresMinutes} minutes.\n\nIf you did not attempt to sign in, secure your account immediately.`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <div style="margin-bottom: 24px;">
          <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 22px; font-weight: 700;">Verify your SkillSetu sign-in</h2>
          <p style="margin: 0; color: #64748b; font-size: 14px;">Enter this 6-digit verification code to complete your <strong>${providerLabel}</strong>:</p>
        </div>
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #8c5e3c;">${otp}</span>
        </div>
        <p style="margin: 0 0 16px 0; color: #64748b; font-size: 13px;">This code expires in <strong>${env.otp.expiresMinutes} minutes</strong>. Never share this code with anyone.</p>
        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
        <p style="margin: 0; color: #94a3b8; font-size: 12px;">If you did not attempt to sign in to SkillSetu, you can ignore this email or reset your password.</p>
      </div>
    `;

    if (env.authDevShowOtp && !env.isProduction) {
      console.log(`[AUTH DEV ONLY] Login OTP (${providerLabel}) for ${to}: [ ${otp} ]`);
    }

    return this._sendMail({ to, subject, text, html });
  }

  /**
   * Send Password Reset OTP
   */
  async sendPasswordResetOtpEmail({ to, otp }) {
    const subject = 'Reset your SkillSetu password';
    const text = `Your password reset verification code is:\n\n${otp}\n\nThis code expires in ${env.otp.expiresMinutes} minutes.\n\nIf you did not request a password reset, ignore this email.`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <div style="margin-bottom: 24px;">
          <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 22px; font-weight: 700;">Reset your SkillSetu password</h2>
          <p style="margin: 0; color: #64748b; font-size: 14px;">We received a request to reset your password. Use the code below to proceed:</p>
        </div>
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #dc2626;">${otp}</span>
        </div>
        <p style="margin: 0 0 16px 0; color: #64748b; font-size: 13px;">This code expires in <strong>${env.otp.expiresMinutes} minutes</strong>. If you did not request a password reset, you can safely ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
        <p style="margin: 0; color: #94a3b8; font-size: 12px;">SkillSetu Security Team</p>
      </div>
    `;

    if (env.authDevShowOtp && !env.isProduction) {
      console.log(`[AUTH DEV ONLY] Password Reset OTP for ${to}: [ ${otp} ]`);
    }

    return this._sendMail({ to, subject, text, html });
  }
}

export const emailService = new EmailService();
export default emailService;
