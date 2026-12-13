import React, { useState } from 'react';
import { ArrowRight, AlertCircle } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { Input } from '../../components/ui/Input';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { AuthDivider } from '../../components/auth/AuthDivider';
import { SocialAuthButton } from '../../components/auth/SocialAuthButton';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';

export const IndividualSignupPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { register } = useAuth();
  const { isGoogleLoading, isGsiReady, hasClientId, triggerGoogleSignIn, hiddenButtonRef } = useGoogleAuth({
    accountType: 'INDIVIDUAL',
    buttonText: 'signup_with',
  });

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    currentRole: '',
    password: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const validate = () => {
    const errs = {};
    if (!formData.fullName.trim()) {
      errs.fullName = 'This field is required.';
    }

    if (!formData.email.trim()) {
      errs.email = 'This field is required.';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      errs.email = 'Enter a valid email address.';
    }

    if (!formData.password) {
      errs.password = 'This field is required.';
    } else if (formData.password.length < 8) {
      errs.password = 'Password must be at least 8 characters.';
    } else if (!/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
      errs.password = 'Password must contain at least one letter and one number.';
    }

    if (!formData.confirmPassword) {
      errs.confirmPassword = 'This field is required.';
    } else if (formData.password !== formData.confirmPassword) {
      errs.confirmPassword = "Passwords don't match.";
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
      await register({
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
        accountType: 'INDIVIDUAL',
      });

      try {
        sessionStorage.setItem('skillsetu_registered_email', formData.email);
        sessionStorage.setItem('skillsetu_account_type', 'individual');
      } catch (err) {}

      addToast({
        title: 'Account Registered',
        message: 'A 6-digit verification code has been sent to your email.',
        type: 'success',
      });
      navigate(`/verify-email?email=${encodeURIComponent(formData.email)}`);
    } catch (err) {
      const msg = err.message || 'Registration failed. Please try again.';
      setApiError(msg);
      addToast({
        title: 'Registration Failed',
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
        <AuthHeader
          badge="Individual Account"
          title="Create your individual account"
          subtitle="Begin mapping your verified competencies and exploring target role fit."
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
              label="Sign up with Google"
              onClick={triggerGoogleSignIn}
              disabled={isLoading || isGoogleLoading}
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 z-0">
              <SocialAuthButton
                provider="google"
                label="Sign up with Google"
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

        <AuthDivider text="OR WITH EMAIL" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Full Name"
            placeholder="e.g. Maya Chen"
            value={formData.fullName}
            onChange={(e) => {
              setFormData({ ...formData, fullName: e.target.value });
              if (errors.fullName) setErrors({ ...errors, fullName: null });
              if (apiError) setApiError(null);
            }}
            error={errors.fullName}
            required
            disabled={isLoading || isGoogleLoading}
          />

          <Input
            label="Email Address"
            type="email"
            placeholder="name@domain.com"
            value={formData.email}
            onChange={(e) => {
              setFormData({ ...formData, email: e.target.value });
              if (errors.email) setErrors({ ...errors, email: null });
              if (apiError) setApiError(null);
            }}
            error={errors.email}
            required
            disabled={isLoading || isGoogleLoading}
          />

          <Input
            label="Current Role or Field of Study (Optional)"
            placeholder="e.g. Software Engineer / CS Student"
            value={formData.currentRole}
            onChange={(e) => setFormData({ ...formData, currentRole: e.target.value })}
            disabled={isLoading || isGoogleLoading}
            hint="Helps calibrate your initial skill ontology baseline"
          />

          <div className="space-y-1">
            <PasswordInput
              label="Create Password"
              placeholder="••••••••"
              value={formData.password}
              onChange={(e) => {
                setFormData({ ...formData, password: e.target.value });
                if (errors.password) setErrors({ ...errors, password: null });
                if (apiError) setApiError(null);
              }}
              error={errors.password}
              required
              disabled={isLoading || isGoogleLoading}
            />
            <PasswordStrength password={formData.password} />
          </div>

          <PasswordInput
            label="Confirm Password"
            placeholder="••••••••"
            value={formData.confirmPassword}
            onChange={(e) => {
              setFormData({ ...formData, confirmPassword: e.target.value });
              if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: null });
              if (apiError) setApiError(null);
            }}
            error={errors.confirmPassword}
            required
            disabled={isLoading || isGoogleLoading}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            disabled={isGoogleLoading}
            rightIcon={<ArrowRight className="w-4 h-4" />}
            className="w-full justify-center mt-2"
          >
            Create Account
          </Button>
        </form>

        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-charcoal-600 pt-2 gap-2">
          <Link
            href="/signup/organization"
            className="text-charcoal-500 hover:text-brand-700 underline"
          >
            Registering as an Organization?
          </Link>
          <div>
            <span>Already registered? </span>
            <Link
              href="/login"
              className="font-bold text-brand-700 hover:text-brand-900 underline ml-0.5"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};

export default IndividualSignupPage;
