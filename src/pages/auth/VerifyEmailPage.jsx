import React, { useState, useEffect, useRef } from 'react';
import { Mail, ArrowRight, RotateCw, AlertCircle, ArrowLeft } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { resolvePostLoginRoute } from '../../utils/authRedirect';

export const VerifyEmailPage = () => {
  const { navigate, currentSearch } = useRouter();
  const { addToast } = useToast();
  const { verifyEmailOtp, verifyLoginOtp, resendOtp } = useAuth();

  const [email, setEmail] = useState('');
  const [mode, setMode] = useState('register'); // 'register' | 'login'
  const [provider, setProvider] = useState('EMAIL'); // 'EMAIL' | 'GOOGLE'
  const [loginToken, setLoginToken] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isLocked, setIsLocked] = useState(false);

  const inputRefs = useRef([]);

  // Read email & verification mode (signup vs login/Google OTP) from URL and sessionStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(currentSearch || window.location.search);
    const urlMode = params.get('mode');
    const urlProvider = (params.get('provider') || '').toUpperCase();
    let targetEmail = params.get('email') || '';

    let pendingLogin = null;
    try {
      const rawPending = sessionStorage.getItem('skillsetu_pending_login');
      if (rawPending) pendingLogin = JSON.parse(rawPending);
    } catch {
      pendingLogin = null;
    }

    if (urlMode === 'login' || (pendingLogin && (!targetEmail || pendingLogin.email === targetEmail))) {
      setMode('login');
      setProvider(urlProvider || pendingLogin?.provider || 'EMAIL');
      setLoginToken(pendingLogin?.loginToken || '');
      if (!targetEmail && pendingLogin?.email) {
        targetEmail = pendingLogin.email;
      }
      if (!pendingLogin?.loginToken) {
        setErrorMessage('Sign-in verification session expired or missing. Please return to Sign In and try again.');
      }
    } else {
      setMode('register');
      if (!targetEmail) {
        try {
          targetEmail = sessionStorage.getItem('skillsetu_registered_email') || '';
        } catch {
          // ignore
        }
      }
    }

    setEmail(targetEmail || 'user@skillsetu.com');
  }, [currentSearch]);

  // Countdown timer for resend (60s)
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    setCanResend(true);
    return undefined;
  }, [countdown]);

  // Handle individual digit input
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
    if (errorMessage) setErrorMessage(null);

    // Auto-advance to next input
    if (digit && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1].focus();
    }
  };

  // Handle keyboard navigation (Backspace / Arrow keys)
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

  // Handle paste of 6-digit code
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
    if (errorMessage) setErrorMessage(null);

    const nextIndex = Math.min(digits.length, 5);
    inputRefs.current[nextIndex]?.focus();
  };

  // Submit OTP Verification
  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    const code = otp.join('');

    if (code.length < 6) {
      setErrorMessage('Please enter all 6 numeric digits of your verification code.');
      return;
    }

    if (mode === 'login' && !loginToken) {
      setErrorMessage('Sign-in session expired. Please return to Sign In.');
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);

    try {
      if (mode === 'login') {
        const res = await verifyLoginOtp({
          email,
          otp: code,
          loginToken,
        });

        try {
          sessionStorage.removeItem('skillsetu_pending_login');
        } catch {
          // ignore
        }

        addToast({
          title: 'Sign-In Verified',
          message: provider === 'GOOGLE'
            ? 'Google Sign-In verified successfully. Welcome to SkillSetu!'
            : 'Welcome back to SkillSetu Intelligence OS.',
          type: 'success',
        });

        navigate(resolvePostLoginRoute(res.user, { isNewUser: Boolean(res.isNewUser) }));
        return;
      }

      await verifyEmailOtp({
        email,
        otp: code,
      });

      addToast({
        title: 'Email Verified',
        message: 'Your SkillSetu account has been successfully verified.',
        type: 'success',
      });

      navigate('/account-created');
    } catch (err) {
      const msg = err.message || 'Verification failed. Please try again.';
      setErrorMessage(msg);

      if (err.code === 'OTP_TOO_MANY_ATTEMPTS' || msg.toLowerCase().includes('too many failed attempts')) {
        setIsLocked(true);
      }

      addToast({
        title: 'Verification Failed',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  // Resend code with cooldown
  const handleResend = async () => {
    if (!canResend || isResending) return;

    setIsResending(true);
    setErrorMessage(null);

    try {
      await resendOtp({
        email,
        purpose: mode === 'login' ? 'LOGIN_OTP' : 'EMAIL_VERIFICATION',
        ...(mode === 'login' && loginToken ? { loginToken } : {}),
      });

      setCanResend(false);
      setCountdown(60);
      setIsLocked(false);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();

      addToast({
        title: 'New Code Dispatched',
        message: `A fresh 6-digit verification code has been sent to ${email}`,
        type: 'info',
      });
    } catch (err) {
      const msg = err.message || 'Failed to resend verification code.';
      setErrorMessage(msg);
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
  const isLoginMode = mode === 'login';
  const badgeText = isLoginMode
    ? (provider === 'GOOGLE' ? 'Google Sign-In Verification' : 'Sign-In OTP Required')
    : 'Email Verification Required';
  const titleText = isLoginMode ? 'Verify your sign-in' : 'Verify your email';
  const subtitleText = isLoginMode
    ? `Enter the 6-digit verification code sent to your ${provider === 'GOOGLE' ? 'Google ' : ''}email address to finish signing in.`
    : 'Enter the 6-digit numeric verification code sent to your inbox.';

  return (
    <AuthLayout>
      <div className="space-y-6 text-center sm:text-left">
        {/* Envelope Icon */}
        <div className="w-12 h-12 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center mx-auto sm:mx-0 shadow-subtle">
          <Mail className="w-6 h-6" />
        </div>

        <AuthHeader
          badge={badgeText}
          title={titleText}
          subtitle={subtitleText}
        />

        {/* Email Display Banner */}
        <div className="p-3 bg-canvas-subtle rounded-md border border-surface-border text-center sm:text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-body-sm font-semibold text-charcoal-900 truncate">
            {email}
          </span>
          <Link
            href={isLoginMode ? '/login' : '/signup'}
            className="text-xs text-brand-700 hover:text-brand-900 underline shrink-0 font-medium"
          >
            {isLoginMode ? 'Use another account' : 'Change email'}
          </Link>
        </div>

        {/* Error Alert Box */}
        {errorMessage && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-red-700 text-xs flex items-start gap-2 text-left">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-medium">{errorMessage}</span>
              {isLocked && (
                <p className="mt-1 text-[11px] text-red-600">
                  Please click "Resend Code" below to request a fresh verification code.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 6 OTP Input Boxes */}
        <form onSubmit={handleVerify} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-charcoal-600">
              6-Digit Verification Code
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
                  disabled={isVerifying || (isLocked && !canResend)}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  className={`
                    w-12 h-14 sm:w-13 sm:h-14 text-center font-mono text-2xl font-bold rounded-md border transition-all duration-150
                    bg-surface text-charcoal-900 shadow-subtle
                    focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500
                    disabled:opacity-50 disabled:bg-canvas-subtle
                    ${errorMessage ? 'border-red-400 bg-red-50/30' : digit ? 'border-brand-600 bg-brand-50/20' : 'border-surface-border'}
                  `}
                />
              ))}
            </div>
            <p className="text-[11px] text-charcoal-500 pt-1">
              Code expires in 10 minutes. Check your spam folder if not received.
            </p>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isVerifying}
            disabled={otp.join('').length < 6 || isLocked || (isLoginMode && !loginToken)}
            rightIcon={<ArrowRight className="w-4 h-4" />}
            className="w-full justify-center"
          >
            {isLoginMode ? 'Verify & Sign In' : 'Verify Code'}
          </Button>
        </form>

        {/* Resend Actions */}
        <div className="pt-2 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          {canResend ? (
            <button
              type="button"
              onClick={handleResend}
              disabled={isResending || (isLoginMode && !loginToken)}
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

          <Link
            href="/login"
            className="inline-flex items-center gap-1 text-charcoal-600 hover:text-charcoal-900 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
