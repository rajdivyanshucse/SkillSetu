import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Lock, ArrowRight, AlertCircle, ArrowLeft } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';

export const ResetPasswordPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { resetPassword } = useAuth();

  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    let resetToken = '';
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      resetToken = params.get('token') || '';
      if (!resetToken) {
        try {
          resetToken = sessionStorage.getItem('skillsetu_reset_token') || '';
        } catch {}
      }
    }
    setToken(resetToken);
  }, []);

  const validate = () => {
    const errs = {};
    if (!password) {
      errs.password = 'This field is required.';
    } else if (password.length < 8) {
      errs.password = 'Password must be at least 8 characters.';
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      errs.password = 'Password must contain at least one letter and one number.';
    }

    if (!confirmPassword) {
      errs.confirmPassword = 'This field is required.';
    } else if (password !== confirmPassword) {
      errs.confirmPassword = "Passwords don't match.";
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    if (!token) {
      setApiError('Missing reset authorization token. Please request a new code.');
      return;
    }

    setIsLoading(true);
    setApiError(null);

    try {
      await resetPassword({
        token,
        newPassword: password,
      });

      try {
        sessionStorage.removeItem('skillsetu_reset_token');
        sessionStorage.removeItem('skillsetu_reset_email');
      } catch {}

      setIsSuccess(true);
      addToast({
        title: 'Password Reset Successful',
        message: 'Your password has been reset successfully. Please sign in with your new password.',
        type: 'success',
      });
    } catch (err) {
      const msg = err.message || 'Failed to reset password. The reset link or token may have expired.';
      setApiError(msg);
      addToast({
        title: 'Reset Failed',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="space-y-6">
        <AnimatePresence mode="wait">
          {isSuccess ? (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6 text-center sm:text-left"
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto sm:mx-0 shadow-subtle">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-3xl font-bold text-charcoal-900 tracking-tight">
                  Password updated successfully
                </h2>
                <p className="text-body-sm text-charcoal-600 leading-relaxed">
                  Your new password is now active. All previous active sessions have been revoked for security.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  onClick={() => navigate('/login')}
                  className="w-full justify-center"
                >
                  Sign In With New Password
                </Button>
              </div>
            </motion.div>
          ) : !token ? (
            <motion.div
              key="no-token"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6 text-center sm:text-left"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto sm:mx-0 shadow-subtle">
                <AlertCircle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold text-charcoal-900">
                  Reset Token Required
                </h2>
                <p className="text-body-sm text-charcoal-600">
                  No verified reset authorization was detected. Please enter your email to receive a password reset verification code.
                </p>
              </div>

              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/forgot-password')}
                className="w-full justify-center"
              >
                Request Password Reset Code
              </Button>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              <div className="w-12 h-12 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shadow-subtle">
                <Lock className="w-6 h-6" />
              </div>

              <AuthHeader
                badge="Security Credential"
                title="Create new password"
                subtitle="Ensure your new password contains at least 8 characters with letters and numbers."
              />

              {apiError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-red-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="flex-1 font-medium">{apiError}</div>
                </div>
              )}

              <div className="space-y-1">
                <PasswordInput
                  label="New password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors({ ...errors, password: null });
                    if (apiError) setApiError(null);
                  }}
                  error={errors.password}
                  required
                  disabled={isLoading}
                />
                <PasswordStrength password={password} />
              </div>

              <PasswordInput
                label="Confirm new password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: null });
                  if (apiError) setApiError(null);
                }}
                error={errors.confirmPassword}
                required
                disabled={isLoading}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full justify-center mt-2"
              >
                Reset Password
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
          )}
        </AnimatePresence>
      </div>
    </AuthLayout>
  );
};

export default ResetPasswordPage;
