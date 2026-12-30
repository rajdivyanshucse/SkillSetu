import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  TrendingUp,
  Layers,
  Sparkles,
  MapPin,
  ArrowRight,
  CalendarCheck,
  Briefcase,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import api from '../../services/api';
import { adaptBackendCompensationOverview } from '../../utils/organizationWorkspaceAdapter';
import { mockOrganizationProfile } from '../../data/organizationData';
import {
  normalizedRoles,
  fictionalOpportunityRecords,
  experienceBands,
  locationBenchmarks,
  skillCompensationAssociations,
  compensationDistributionBuckets,
} from '../../data/compensationData';
import {
  calculateOpportunitySignals,
  generateCompensationInsights,
} from '../../utils/compensationIntelligence';

import { CompensationKpiGrid } from '../../components/compensation/CompensationKpiGrid';
import { RoleCompensationOverview } from '../../components/compensation/RoleCompensationOverview';
import { CompensationDistribution } from '../../components/compensation/CompensationDistribution';
import { ExperienceCompensationChart } from '../../components/compensation/ExperienceCompensationChart';
import { SkillCompensationSignals } from '../../components/compensation/SkillCompensationSignals';
import { LocationCompensation } from '../../components/compensation/LocationCompensation';
import { CompensationInsights } from '../../components/compensation/CompensationInsights';
import { CompensationMethodology } from '../../components/compensation/CompensationMethodology';
import { CompensationDisclaimer } from '../../components/compensation/CompensationDisclaimer';
import { Button } from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export const OrganizationCompensationPage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData } = useOrganizationOnboarding();

  const [liveComp, setLiveComp] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadCompensation = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    setAccessDenied(false);
    try {
      const res = await api.organization.getCompensationOverview();
      if (res?.data) {
        setLiveComp(adaptBackendCompensationOverview(res.data.compensation || res.data));
      }
    } catch (err) {
      if (err.status === 403 || err.code === 'INSUFFICIENT_ORG_PERMISSIONS') {
        setAccessDenied(true);
      } else {
        setLoadError(err.message || 'Unable to load compensation intelligence.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadCompensation();
  }, [loadCompensation]);

  const orgName = onboardingData?.company?.name || mockOrganizationProfile.name;

  const fallbackKpiData = useMemo(
    () => calculateOpportunitySignals(fictionalOpportunityRecords),
    []
  );
  const insights = useMemo(
    () => generateCompensationInsights(fictionalOpportunityRecords),
    []
  );

  if (accessDenied) {
    return (
      <OrganizationLayout activeRoute="/organization/compensation">
        <div className="max-w-2xl mx-auto my-12 p-8 rounded-xl bg-surface border border-rose-200 text-center space-y-4 shadow-subtle">
          <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-charcoal-900">
            Compensation Intelligence Restricted
          </h2>
          <p className="text-sm text-charcoal-600 leading-relaxed">
            Access to organizational compensation intelligence requires <strong>Editor</strong>, <strong>Administrator</strong>, or <strong>Owner</strong> role permissions. Contact your workspace administrator to request elevated access.
          </p>
          <Button variant="outline" size="sm" onClick={() => navigate('/organization/dashboard')}>
            Return to Organization Dashboard
          </Button>
        </div>
      </OrganizationLayout>
    );
  }

  const effectiveRoles = liveComp?.rolePatterns?.length > 0 ? liveComp.rolePatterns : normalizedRoles;
  const effectiveLocations = liveComp?.locationBenchmarks?.length > 0 ? liveComp.locationBenchmarks : locationBenchmarks;

  return (
    <OrganizationLayout activeRoute="/organization/compensation">
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span>{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadCompensation} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="bg-surface p-5 sm:p-6 rounded-lg border border-surface-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-bold text-brand-700 uppercase tracking-wider">
                Workforce Intelligence
              </span>
              <Badge variant="brand" size="sm">
                {liveComp ? 'Advertised Pattern Telemetry' : 'Prototype Compensation Layer'}
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-charcoal-900 tracking-tight">
              Compensation Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-charcoal-600 max-w-2xl leading-relaxed">
              Explore role-level advertised compensation patterns and skill-associated opportunity signals for <strong>{orgName}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/organization/compensation/roles')}
              className="text-xs flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              Role Analysis
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/organization/compensation/skills')}
              className="text-xs flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Skill Analysis
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/organization/planning')}
              className="text-xs flex items-center gap-1.5"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              Workforce Planning
            </Button>
          </div>
        </div>

        <CompensationDisclaimer type="organizationPlanning" compact />

        {isLoading && !liveComp ? (
          <div className="h-32 rounded-xl bg-surface border border-surface-border animate-pulse" />
        ) : (
          <>
            <section aria-label="Organization Compensation Summary Metrics">
              <CompensationKpiGrid kpiData={liveComp?.kpiData || fallbackKpiData} />
            </section>

            <div className="p-4 rounded-lg bg-surface border border-surface-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-brand-600" />
                  <h3 className="text-sm font-bold text-charcoal-900">
                    Connected with Workforce Planning & Headcount Modeling
                  </h3>
                </div>
                <p className="text-xs text-charcoal-600 max-w-2xl leading-relaxed">
                  Advertised compensation patterns reflect curated market opportunity benchmarks and do not disclose individual employee compensation.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/organization/talent')}
                  className="text-xs flex items-center gap-1.5"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  Explore Talent Pools
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/organization/planning')}
                  className="text-xs flex items-center gap-1.5"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  View Planning Gaps
                </Button>
              </div>
            </div>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-charcoal-900 tracking-tight flex items-center gap-2">
                    <Layers className="w-4 h-4 text-brand-600" />
                    Department & Role Compensation Benchmarks
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    Advertised compensation spans across key engineering, data, and product capability areas.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/organization/compensation/roles')}
                  className="text-xs text-brand-700 hover:text-brand-900 flex items-center gap-1"
                >
                  View Full Table ({effectiveRoles.length})
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>

              <RoleCompensationOverview
                roles={effectiveRoles}
                maxDisplay={6}
                showSearch={false}
              />
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <CompensationDistribution buckets={compensationDistributionBuckets} />
              <ExperienceCompensationChart bands={experienceBands} />
            </div>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-charcoal-900 tracking-tight flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-brand-600" />
                    Skill-Associated Opportunity Signals
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    Opportunity volume and advertised compensation associations for critical technical competencies.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/organization/compensation/skills')}
                  className="text-xs text-brand-700 hover:text-brand-900 flex items-center gap-1"
                >
                  View All Skills ({skillCompensationAssociations.length})
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>

              <SkillCompensationSignals skills={skillCompensationAssociations.slice(0, 6)} />
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-charcoal-900 tracking-tight flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-brand-600" />
                    Geographic & Remote Compensation Patterns
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    Observational spreads across major tech corridors and distributed work arrangements.
                  </p>
                </div>
              </div>

              <LocationCompensation locations={effectiveLocations} />
            </section>

            <CompensationInsights insights={insights} />
            <CompensationMethodology />
            <CompensationDisclaimer type="organizationPlanning" />
          </>
        )}
      </div>
    </OrganizationLayout>
  );
};

export default OrganizationCompensationPage;
