import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../components/onboarding/OnboardingContext';
import api from '../../services/api';
import { adaptIndividualDashboard } from '../../utils/individualIntelligenceAdapter';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { DashboardHeader } from '../../components/dashboard/DashboardHeader';
import { CareerSnapshot } from '../../components/dashboard/CareerSnapshot';
import { CareerFitCard } from '../../components/dashboard/CareerFitCard';
import { SkillCoverageCard } from '../../components/dashboard/SkillCoverageCard';
import { SkillGapPreview } from '../../components/dashboard/SkillGapPreview';
import { MarketSignals } from '../../components/dashboard/MarketSignals';
import { NextActions } from '../../components/dashboard/NextActions';
import { ProfileSummaryCard } from '../../components/dashboard/ProfileSummaryCard';
import { RecentActivity } from '../../components/dashboard/RecentActivity';
import { IntelligenceExplainer } from '../../components/dashboard/IntelligenceExplainer';
import { DashboardEmptyState } from '../../components/dashboard/DashboardEmptyState';
import { Button } from '../../components/ui/Button';

export const DashboardHomePage = () => {
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData, calculateCompleteness } = useOnboarding();

  const [apiDashboard, setApiDashboard] = useState(null);
  const [apiProfile, setApiProfile] = useState(null);
  const [apiRecommendations, setApiRecommendations] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadDashboard = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) {
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const [dashRes, profRes, recRes] = await Promise.allSettled([
        api.dashboard.getIndividual(),
        api.profile.get(),
        api.recommendations.getRecommendations(),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
        setApiDashboard(dashRes.value.data);
      } else if (dashRes.status === 'rejected') {
        setLoadError(dashRes.reason?.message || 'Unable to load dashboard telemetry.');
      }

      if (profRes.status === 'fulfilled' && profRes.value?.data?.profile) {
        setApiProfile(profRes.value.data.profile);
      }

      if (recRes.status === 'fulfilled' && recRes.value?.data) {
        setApiRecommendations(recRes.value.data);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load dashboard telemetry.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const dashboardData = adaptIndividualDashboard({
    apiDashboard,
    apiProfile,
    apiRecommendations,
    onboardingData,
    authUser: user,
  });

  const completeness = dashboardData.profile.completeness ?? (calculateCompleteness ? calculateCompleteness() : 20);
  const isCompletelyEmpty =
    !isLoading &&
    !dashboardData?.profile?.fullName &&
    (!dashboardData?.skills || dashboardData.skills.length === 0) &&
    completeness < 20;

  if (isCompletelyEmpty) {
    return (
      <DashboardLayout
        activeRoute="/dashboard"
        breadcrumbItems={[{ label: 'Individual Workspace' }, { label: 'Dashboard' }]}
      >
        <DashboardEmptyState />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      activeRoute="/dashboard"
      breadcrumbItems={[{ label: 'Individual Workspace' }, { label: 'Dashboard Overview' }]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{loadError}</span>
            </div>
            <Button variant="outline" size="xs" onClick={loadDashboard} leftIcon={<RefreshCw className="w-3 h-3" />}>
              Retry
            </Button>
          </div>
        )}

        {isLoading && !apiDashboard ? (
          <div className="space-y-4">
            <div className="h-28 rounded-xl bg-surface border border-surface-border animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-surface border border-surface-border animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Dashboard Header */}
            <DashboardHeader
              userName={dashboardData.profile.fullName}
              targetRole={dashboardData.profile.targetRole}
              completeness={dashboardData.profile.completeness}
            />

            {/* SECTION 1 — Career Snapshot KPI Cards */}
            <section aria-label="Career Snapshot KPIs">
              <CareerSnapshot kpiStats={dashboardData.kpiStats} />
            </section>

            {/* SECTION 2 & SECTION 3 — Career Fit & Skill Coverage Grid */}
            <section
              aria-label="Career Fit and Skill Coverage"
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              <CareerFitCard careerFit={dashboardData.careerFit} />
              <SkillCoverageCard skillCoverage={dashboardData.skillCoverage} />
            </section>

            {/* SECTION 4 & SECTION 5 — Priority Skill Gaps & Market Signals */}
            <section
              aria-label="Skill Gaps and Market Signals"
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              <SkillGapPreview skillGaps={dashboardData.skillGaps} />
              <MarketSignals marketSignals={dashboardData.marketSignals} />
            </section>

            {/* SECTION 6 & SECTION 7 — Recommended Next Steps & Profile Summary */}
            <section
              aria-label="Recommendations and Profile Summary"
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              <NextActions
                recommendations={dashboardData.recommendations}
                completeness={dashboardData.profile.completeness}
              />
              <ProfileSummaryCard
                profile={dashboardData.profile}
                skills={dashboardData.skills}
              />
            </section>

            {/* SECTION 8 & SECTION 9 — Recent Activity & Intelligence Explainer */}
            <section
              aria-label="Recent Activity and Intelligence Explainer"
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              <div className="lg:col-span-1">
                <RecentActivity activity={dashboardData.recentActivity} className="h-full" />
              </div>
              <div className="lg:col-span-2">
                <IntelligenceExplainer
                  explainer={dashboardData.intelligenceExplainer}
                  className="h-full"
                />
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default DashboardHomePage;
