import React, { useState } from 'react';
import { ArrowRight, AlertCircle } from 'lucide-react';
import { useRouter, Link } from '../../router/Router';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthHeader } from '../../components/auth/AuthHeader';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { AuthDivider } from '../../components/auth/AuthDivider';
import { SocialAuthButton } from '../../components/auth/SocialAuthButton';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';

export const OrganizationSignupPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { register } = useAuth();
  const { isGoogleLoading, isGsiReady, hasClientId, triggerGoogleSignIn, hiddenButtonRef } = useGoogleAuth({
    accountType: 'ORGANIZATION',
    buttonText: 'signup_with',
  });

  const [formData, setFormData] = useState({
    orgName: '',
    workEmail: '',
    industry: 'technology',
    orgSize: '51-200',
    password: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const validate = () => {
    const errs = {};
    if (!formData.orgName.trim()) {
      errs.orgName = 'This field is required.';
    }

    if (!formData.workEmail.trim()) {
      errs.workEmail = 'This field is required.';
    } else if (!/\S+@\S+\.\S+/.test(formData.workEmail)) {
      errs.workEmail = 'Enter a valid work email address.';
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
        email: formData.workEmail,
        password: formData.password,
        organizationName: formData.orgName,
        industry: formData.industry,
        companySize: formData.orgSize,
        accountType: 'ORGANIZATION',
      });

      try {
        sessionStorage.setItem('skillsetu_registered_email', formData.workEmail);
        sessionStorage.setItem('skillsetu_account_type', 'organization');
      } catch (err) {}

      addToast({
        title: 'Organization Workspace Initialized',
        message: 'A 6-digit verification code has been dispatched to your work address.',
        type: 'success',
      });
      navigate(`/verify-email?email=${encodeURIComponent(formData.workEmail)}`);
    } catch (err) {
      const msg = err.message || 'Organization registration failed. Please try again.';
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
          badge="Enterprise Workforce"
          title="Set up your organization"
          subtitle="Empower your HR, recruiting, and engineering leadership with real-time capability telemetry."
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
              label="Sign up with Google Workspace"
              onClick={triggerGoogleSignIn}
              disabled={isLoading || isGoogleLoading}
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 z-0">
              <SocialAuthButton
                provider="google"
                label="Sign up with Google Workspace"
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

        <AuthDivider text="OR WITH WORK EMAIL" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Organization Name"
            placeholder="e.g. Acme Global Systems"
            value={formData.orgName}
            onChange={(e) => {
              setFormData({ ...formData, orgName: e.target.value });
              if (errors.orgName) setErrors({ ...errors, orgName: null });
              if (apiError) setApiError(null);
            }}
            error={errors.orgName}
            required
            disabled={isLoading || isGoogleLoading}
          />

          <Input
            label="Work Email Address"
            type="email"
            placeholder="director.talent@company.com"
            value={formData.workEmail}
            onChange={(e) => {
              setFormData({ ...formData, workEmail: e.target.value });
              if (errors.workEmail) setErrors({ ...errors, workEmail: null });
              if (apiError) setApiError(null);
            }}
            error={errors.workEmail}
            hint="Please use your corporate email domain"
            required
            disabled={isLoading || isGoogleLoading}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Primary Industry"
              value={formData.industry}
              onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
              disabled={isLoading || isGoogleLoading}
              options={[
                { value: 'technology', label: 'Technology & Software' },
                { value: 'fintech', label: 'Financial Services & Banking' },
                { value: 'healthcare', label: 'Healthcare & Life Sciences' },
                { value: 'manufacturing', label: 'Advanced Manufacturing' },
                { value: 'telecom', label: 'Telecom & Cloud Infra' },
                { value: 'other', label: 'Other Enterprise Domain' },
              ]}
            />

            <Select
              label="Organization Size"
              value={formData.orgSize}
              onChange={(e) => setFormData({ ...formData, orgSize: e.target.value })}
              disabled={isLoading || isGoogleLoading}
              options={[
                { value: '1-10', label: '1–10 employees' },
                { value: '11-50', label: '11–50 employees' },
                { value: '51-200', label: '51–200 employees' },
                { value: '201-500', label: '201–500 employees' },
                { value: '500+', label: '500+ employees' },
              ]}
            />
          </div>

          <div className="space-y-1">
            <PasswordInput
              label="Admin Password"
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
            label="Confirm Admin Password"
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
            Create Organization Account
          </Button>
        </form>

        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-charcoal-600 pt-2 gap-2">
          <Link
            href="/signup/individual"
            className="text-charcoal-500 hover:text-brand-700 underline"
          >
            Looking for Individual Account?
          </Link>
          <div>
            <span>Already have an account? </span>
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

export default OrganizationSignupPage;
