import React, { useState, useEffect, useCallback } from 'react';
import { Edit2, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { OrganizationReviewSection } from '../../components/organization-onboarding/OrganizationReviewSection';
import { OrganizationCompleteness } from '../../components/organization-onboarding/OrganizationCompleteness';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { Button } from '../../components/ui/Button';
import { useRouter } from '../../router/Router';

export const OrganizationProfilePage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { data, completeness, isLoading } = useOrganizationOnboarding();

  const [snapshot, setSnapshot] = useState(null);
  const [liveProfile, setLiveProfile] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const loadSnapshot = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setLoadError(null);
    try {
      const [profRes, snapRes] = await Promise.allSettled([
        api.organization.getProfile(),
        api.organization.getSnapshot(),
      ]);
      if (profRes.status === 'fulfilled' && profRes.value?.data?.profile) {
        setLiveProfile(profRes.value.data.profile);
      } else if (profRes.status === 'rejected') {
        setLoadError(profRes.reason?.message || 'Unable to load organization profile.');
      }
      if (snapRes.status === 'fulfilled' && snapRes.value?.data?.snapshot) {
        setSnapshot(snapRes.value.data.snapshot);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load organization profile.');
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const orgName = liveProfile?.name || data.company?.name || 'Organization Profile';
  const orgType = liveProfile?.organizationType || data.company?.type || 'Enterprise';
  const industry = liveProfile?.industry || data.industry?.primaryIndustry || 'Information Technology';
  const location = liveProfile?.location || data.company?.primaryLocation || 'Location not set';
  const effectiveCompleteness = liveProfile?.completeness ?? completeness;
  const lastUpdated = liveProfile?.updatedAt
    ? new Date(liveProfile.updatedAt).toLocaleDateString()
    : 'Synced';

  return (
    <OrganizationLayout
      activeRoute="/organization/profile"
      breadcrumbItems={[
        { label: 'Enterprise Workspace' },
        { label: 'Organization Profile' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadSnapshot} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Top Header */}
        <div className="bg-surface border border-surface-border rounded-xl p-6 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold text-brand-800 bg-brand-50 px-2 py-0.5 rounded-xs border border-brand-200">
                {orgType} Entity
              </span>
              <span className="text-xs text-charcoal-400">•</span>
              <span className="text-xs font-semibold text-charcoal-600">
                {industry}
              </span>
              {snapshot && (
                <>
                  <span className="text-xs text-charcoal-400">•</span>
                  <span className="text-xs text-charcoal-500">
                    {snapshot.departmentCount} Depts · {snapshot.activeMembersCount} Members
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900 tracking-tight">
              {isLoading ? 'Loading organization...' : orgName}
            </h1>

            <div className="flex items-center gap-3 text-xs text-charcoal-500 pt-0.5">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-charcoal-400" />
                Last updated: {lastUpdated}
              </span>
              <span>•</span>
              <span>Headquarters: {location}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Edit2 className="w-3.5 h-3.5" />}
              onClick={() => navigate('/organization/onboarding/review')}
            >
              Edit All Parameters
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/organization/dashboard')}
            >
              Go to Dashboard
            </Button>
          </div>
        </div>

        {/* Completeness Card */}
        <OrganizationCompleteness completeness={effectiveCompleteness} />

        {/* Structured Sections */}
        <OrganizationReviewSection data={data} />
      </div>
    </OrganizationLayout>
  );
};

export default OrganizationProfilePage;
