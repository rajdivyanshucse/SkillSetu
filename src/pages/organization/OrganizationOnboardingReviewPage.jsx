import React, { useState } from 'react';
import { useRouter } from '../../router/Router';
import { OrganizationOnboardingLayout } from '../../components/organization-onboarding/OrganizationOnboardingLayout';
import { OrganizationReviewSection } from '../../components/organization-onboarding/OrganizationReviewSection';
import { OrganizationCompleteness } from '../../components/organization-onboarding/OrganizationCompleteness';
import { OrganizationOnboardingNavigation } from '../../components/organization-onboarding/OrganizationOnboardingNavigation';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import { useToast } from '../../components/ui/Toast';

export const OrganizationOnboardingReviewPage = () => {
  const { navigate } = useRouter();
  const { data, completeness, syncToBackend } = useOrganizationOnboarding();
  const { addToast } = useToast();
  const [isCompleting, setIsCompleting] = useState(false);

  const handleComplete = async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      await syncToBackend({ finalizeOnboarding: true });
      addToast({
        title: 'Organization Profile Calibrated',
        message: 'Workforce intelligence parameters have been saved to your organization workspace.',
        type: 'success',
        duration: 3500,
      });
      navigate('/organization/onboarding/complete');
    } catch (err) {
      addToast({
        title: 'Save Failed',
        message: err.message || 'Unable to save organization profile. Please check required fields.',
        type: 'error',
      });
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <OrganizationOnboardingLayout
      currentStepId="review"
      title="Review Organization Profile"
      subtitle="Verify your organizational structure, current skill inventory, and strategic workforce priorities before finalizing."
    >
      <div className="space-y-6">
        <OrganizationCompleteness completeness={completeness} />

        <OrganizationReviewSection data={data} />

        <OrganizationOnboardingNavigation
          currentStepId="review"
          onNext={handleComplete}
          nextLabel={isCompleting ? 'Saving Organization Profile...' : 'Complete Organization Profile'}
          canContinue={!isCompleting}
        />
      </div>
    </OrganizationOnboardingLayout>
  );
};

export default OrganizationOnboardingReviewPage;
