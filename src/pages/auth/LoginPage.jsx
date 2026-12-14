import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { Input } from '../../components/ui/Input';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { Checkbox } from '../../components/ui/Checkbox';
import { Button } from '../../components/ui/Button';
import { AuthDivider } from '../../components/auth/AuthDivider';
import { SocialAuthButton } from '../../components/auth/SocialAuthButton';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';

export const LoginPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { login } = useAuth();
  const { isGoogleLoading, isGsiReady, hasClientId, triggerGoogleSignIn, hiddenButtonRef } = useGoogleAuth({
    accountType: 'INDIVIDUAL',
    buttonText: 'continue_with',
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const validate = () => {
    const errs = {};
    if (!email.trim()) {
      errs.email = 'This field is required.';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      errs.email = 'Enter a valid email address.';
    }

    if (!password) {
      errs.password = 'This field is required.';
    } else if (password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    setApiError(null);

    try {
      const data = await login({ email, password });

      if (data?.requiresOtp) {
        try {
          sessionStorage.setItem(
            'skillsetu_pending_login',
            JSON.stringify({
              email: data.email,
              loginToken: data.loginToken,
              purpose: data.purpose || 'LOGIN_OTP',
              provider: data.provider || 'EMAIL',
            })
          );
        } catch {
          // ignore storage errors
        }

        addToast({
          title: 'Verification Code Sent',
          message: `We sent a 6-digit login code to ${data.email}.`,
          type: 'info',
        });

        navigate(`/verify-email?mode=login&provider=email&email=${encodeURIComponent(data.email)}`);
        return;
      }

      addToast({
        title: 'Authentication Successful',
        message: 'Welcome back to SkillSetu Intelligence OS.',
        type: 'success',
      });

      if (data.user?.accountType === 'ORGANIZATION') {
        navigate('/organization');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      const errorMessage = err.message || 'Invalid email or password.';
      setApiError(errorMessage);
      addToast({
        title: 'Sign In Failed',
        message: errorMessage,
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="space-y-6">
        <AuthHeader
          badge="Secure Account Entry"
          title="Welcome back"
          subtitle="Continue your SkillSetu career & workforce intelligence journey."
        />

        {apiError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-medium">{apiError}</span>
            </div>
          </div>
        )}

        <div className="relative w-full min-h-[40px]">
          {(!hasClientId || !isGsiReady) ? (
            <SocialAuthButton
              provider="google"
              label="Continue with Google"
              onClick={triggerGoogleSignIn}
              disabled={isLoading || isGoogleLoading}
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 z-0">
              <SocialAuthButton
                provider="google"
                label="Continue with Google"
                disabled={isLoading || isGoogleLoading}
              />
            </div>
          )}
          <div
            ref={hiddenButtonRef}
            className={`relative z-10 w-full flex justify-center ${
              isLoading || isGoogleLoading ? 'pointer-events-none opacity-60' : ''
            }`}
          />
        </div>

        <AuthDivider text="OR" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email address"
            type="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors({ ...errors, email: null });
              if (apiError) setApiError(null);
            }}
            error={errors.email}
            required
            disabled={isLoading || isGoogleLoading}
          />

          <div className="space-y-1">
            <PasswordInput
              label="Password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors({ ...errors, password: null });
                if (apiError) setApiError(null);
              }}
              error={errors.password}
              required
              disabled={isLoading || isGoogleLoading}
            />
          </div>

          <div className="flex items-center justify-between text-xs pt-1">
            <Checkbox
              label="Remember this browser"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={isLoading || isGoogleLoading}
            />
            <Link
              href="/forgot-password"
              className="text-brand-700 hover:text-brand-900 font-medium transition-colors"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            disabled={isGoogleLoading}
            className="w-full justify-center mt-2"
          >
            Sign In
          </Button>
        </form>

        <div className="text-center text-xs text-charcoal-600 pt-2">
          <span>Don't have an account? </span>
          <Link
            href="/signup"
            className="font-bold text-brand-700 hover:text-brand-900 underline ml-1"
          >
            Create account
          </Link>
        </div>

        {/* Demo Credentials Quick-Fill for Evaluators */}
        <div className="pt-2 border-t border-surface-border space-y-2">
          <p className="text-[11px] font-semibold text-charcoal-500 uppercase tracking-wider text-center">
            Demo Evaluation Accounts
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('alex.morgan@candidate.example.com');
                setPassword('Password123!');
                setErrors({});
                if (apiError) setApiError(null);
              }}
              className="flex-1 py-1.5 px-2 bg-canvas-subtle hover:bg-canvas border border-surface-border rounded text-[11px] text-charcoal-700 hover:text-charcoal-900 font-medium transition-colors cursor-pointer text-center"
            >
              Demo Individual
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('admin@apextech.example.com');
                setPassword('Password123!');
                setErrors({});
                if (apiError) setApiError(null);
              }}
              className="flex-1 py-1.5 px-2 bg-canvas-subtle hover:bg-canvas border border-surface-border rounded text-[11px] text-charcoal-700 hover:text-charcoal-900 font-medium transition-colors cursor-pointer text-center"
            >
              Demo Organization
            </button>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};

export default LoginPage;
