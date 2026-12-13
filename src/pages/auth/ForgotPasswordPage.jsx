import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, KeyRound, Mail, CheckCircle2, AlertCircle, RotateCw } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';

export const ForgotPasswordPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { forgotPassword, verifyPasswordResetOtp, resendOtp } = useAuth();

  const [step, setStep] = useState(1); // 1: Email, 2: OTP verification
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  const inputRefs = useRef([]);

  // Countdown timer for Step 2 resend
  useEffect(() => {
    if (step === 2 && countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    if (countdown === 0) {
      setCanResend(true);
    }
  }, [step, countdown]);

  // Step 1: Request Password Reset OTP
  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setIsLoading(true);
    try {
      await forgotPassword({ email: email.trim().toLowerCase() });
      addToast({
        title: 'Reset Code Sent',
        message: 'If an account exists for this email, a verification code has been dispatched.',
        type: 'info',
      });
      setStep(2);
      setCountdown(60);
      setCanResend(false);
    } catch (err) {
      setError(err.message || 'Unable to process reset request.');
      addToast({
        title: 'Request Failed',
        message: err.message || 'Unable to process reset request.',
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Handle OTP input
  const handleDigitChange = (index, value) => {
    const cleanVal = value.replace(/\D/g, '');

    if (!cleanVal) {
      const newOtp = [...otp];
      newOtp[index] = '';
      setOtp(newOtp);
      return;
    }

    const digit = cleanVal.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);
    if (error) setError(null);

    if (digit && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otp[index] && index > 0 && inputRefs.current[index - 1]) {
        inputRefs.current[index - 1].focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const digits = pasted.split('');
    const newOtp = [...otp];
    digits.forEach((d, i) => {
      if (i < 6) newOtp[i] = d;
    });
    setOtp(newOtp);
    if (error) setError(null);

    const nextIndex = Math.min(digits.length, 5);
    inputRefs.current[nextIndex]?.focus();
  };

  // Step 2: Submit OTP to verify and obtain short-lived reset grant
  const handleOtpSubmit = async (e) => {
    if (e) e.preventDefault();
    const code = otp.join('');

    if (code.length < 6) {
      setError('Please enter all 6 numeric digits of your reset code.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await verifyPasswordResetOtp({
        email: email.trim().toLowerCase(),
        otp: code,
      });

      addToast({
        title: 'Code Verified',
        message: 'Identity verified. You may now set your new password.',
        type: 'success',
      });

      // Save token in sessionStorage as fallback and pass via URL
      if (res?.resetToken) {
        try {
          sessionStorage.setItem('skillsetu_reset_token', res.resetToken);
          sessionStorage.setItem('skillsetu_reset_email', email);
        } catch {}
        navigate(`/reset-password?token=${encodeURIComponent(res.resetToken)}`);
      } else {
        navigate('/reset-password');
      }
    } catch (err) {
      const msg = err.message || 'Invalid or expired verification code.';
      setError(msg);

      if (err.code === 'OTP_TOO_MANY_ATTEMPTS' || msg.toLowerCase().includes('too many failed attempts')) {
        setIsLocked(true);
      }

      addToast({
        title: 'Verification Failed',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Resend password reset OTP
  const handleResend = async () => {
    if (!canResend || isResending) return;

    setIsResending(true);
    setError(null);

    try {
      await resendOtp({
        email: email.trim().toLowerCase(),
        purpose: 'PASSWORD_RESET',
      });

      setCanResend(false);
      setCountdown(60);
      setIsLocked(false);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();

      addToast({
        title: 'Reset Code Resent',
        message: 'A fresh 6-digit code has been sent to your email.',
        type: 'info',
      });
    } catch (err) {
      const msg = err.message || 'Unable to resend code.';
      setError(msg);
      addToast({
        title: 'Resend Failed',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsResending(false);
    }
  };

  const formattedCountdown = `00:${countdown < 10 ? `0${countdown}` : countdown}`;

  return (
    <AuthLayout>
      <div className="space-y-6">
        <AnimatePresence mode="wait">
          {step === 1 ? (
            /* STEP 1: Enter Email */
            <motion.form
              key="step1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleEmailSubmit}
              className="space-y-6"
            >
              <div className="w-12 h-12 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shadow-subtle">
                <KeyRound className="w-6 h-6" />
              </div>

              <AuthHeader
                badge="Account Recovery"
                title="Forgot your password?"
                subtitle="Enter your verified account email to receive a 6-digit password reset code."
              />

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-red-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="flex-1 font-medium">{error}</div>
                </div>
              )}

              <Input
                label="Registered email address"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                required
                disabled={isLoading}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full justify-center"
              >
                Send Reset Code
              </Button>

              <div className="text-center pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs text-charcoal-600 hover:text-charcoal-900 font-semibold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Sign In</span>
                </Link>
              </div>
            </motion.form>
          ) : (
            /* STEP 2: Enter 6-digit Reset OTP */
            <motion.div
              key="step2"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6 text-center sm:text-left"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto sm:mx-0 shadow-subtle">
                <Mail className="w-6 h-6" />
              </div>

              <AuthHeader
                badge="Password Reset Code"
                title="Enter 6-digit code"
                subtitle={`We've dispatched a reset verification code to ${email}.`}
              />

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-red-700 text-xs flex items-start gap-2 text-left">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="flex-1 font-medium">{error}</div>
                </div>
              )}

              <form onSubmit={handleOtpSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-charcoal-600">
                    Verification Code
                  </label>
                  <div
                    className="flex items-center justify-between gap-2 sm:gap-3 max-w-[360px] mx-auto sm:mx-0"
                    onPaste={handlePaste}
                  >
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => (inputRefs.current[idx] = el)}
                        type="text"
                        inputMode="numeric"
                        pattern="\d*"
                        maxLength={1}
                        autoComplete="one-time-code"
                        value={digit}
                        disabled={isLoading || (isLocked && !canResend)}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(idx, e)}
                        className={`
                          w-12 h-14 sm:w-13 sm:h-14 text-center font-mono text-2xl font-bold rounded-md border transition-all duration-150
                          bg-surface text-charcoal-900 shadow-subtle
                          focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500
                          disabled:opacity-50 disabled:bg-canvas-subtle
                          ${error ? 'border-red-400 bg-red-50/30' : digit ? 'border-brand-600 bg-brand-50/20' : 'border-surface-border'}
                        `}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-charcoal-500 pt-1">
                    Code expires in 10 minutes.
                  </p>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  disabled={otp.join('').length < 6 || isLocked}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  className="w-full justify-center"
                >
                  Verify & Reset Password
                </Button>
              </form>

              <div className="pt-2 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                {canResend ? (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={isResending}
                    className="inline-flex items-center gap-1.5 text-brand-700 hover:text-brand-900 font-semibold cursor-pointer underline disabled:opacity-50"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                    <span>{isResending ? 'Sending...' : 'Resend Code'}</span>
                  </button>
                ) : (
                  <span className="text-charcoal-500 font-mono">
                    Resend code in {formattedCountdown}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-charcoal-600 hover:text-charcoal-900 font-medium cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change email</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AuthLayout>
  );
};

export default ForgotPasswordPage;
