import React, { useState, useEffect, useCallback } from 'react';
import { Link } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import OrganizationGrowthKpiGrid from '../../components/growth/OrganizationGrowthKpiGrid';
import OrganizationCapabilityDevelopment from '../../components/growth/OrganizationCapabilityDevelopment';
import OrganizationDevelopmentPrograms from '../../components/growth/OrganizationDevelopmentPrograms';
import OrganizationGrowthInsights from '../../components/growth/OrganizationGrowthInsights';
import GrowthDisclaimer from '../../components/growth/GrowthDisclaimer';
import api from '../../services/api';
import { adaptBackendLearningProgram } from '../../utils/organizationWorkspaceAdapter';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import {
  TrendingUp,
  ArrowRight,
  GraduationCap,
  Users,
  Compass,
  DollarSign,
  Target,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  ORGANIZATION_GROWTH_KPIS,
  ORGANIZATION_CAPABILITIES,
  ORGANIZATION_DEVELOPMENT_PROGRAMS,
  ORGANIZATION_GROWTH_INSIGHTS,
} from '../../data/growthData';

export default function OrganizationGrowthPage() {
  const { user, isAuthenticated } = useAuth();

  const [growthOverview, setGrowthOverview] = useState(null);
  const [milestones, setMilestones] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadGrowth = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [gRes, mRes, pRes] = await Promise.allSettled([
        api.organization.getGrowthOverview(),
        api.organization.getGrowthMilestones({ limit: 50 }),
        api.organization.getLearningPrograms({ limit: 50 }),
      ]);

      if (gRes.status === 'fulfilled' && gRes.value?.data) {
        setGrowthOverview(gRes.value.data.growth || gRes.value.data);
      } else if (gRes.status === 'rejected') {
        setLoadError(gRes.reason?.message || 'Unable to load organization growth telemetry.');
      }

      if (mRes.status === 'fulfilled' && Array.isArray(mRes.value?.data?.items)) {
        setMilestones(mRes.value.data.items);
      }

      if (pRes.status === 'fulfilled' && Array.isArray(pRes.value?.data?.programs)) {
        setPrograms(pRes.value.data.programs.map(adaptBackendLearningProgram));
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load organization growth telemetry.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadGrowth();
  }, [loadGrowth]);

  const kpiMetrics = growthOverview
    ? {
        workforceCoverage: growthOverview.developmentActivity?.developmentCoveragePct ?? 0,
        skillsInDevelopment: growthOverview.capabilityDevelopment?.strategicReadinessTracks ?? 0,
        learningParticipation: growthOverview.developmentActivity?.totalEnrolledLearners ?? 0,
        developmentPrioritiesCount: growthOverview.capabilityDevelopment?.activeUpskillingActions ?? 0,
        capabilityProgress: growthOverview.milestonesSummary?.targetCompletionRatePct ?? 0,
        roadmapAlignment: growthOverview.developmentActivity?.activeLearningProgramsCount ?? 0,
      }
    : ORGANIZATION_GROWTH_KPIS;

  const displayPrograms = isAuthenticated ? programs : ORGANIZATION_DEVELOPMENT_PROGRAMS.slice(0, 3);
  const displayCapabilities =
    isAuthenticated && milestones.length > 0
      ? milestones.slice(0, 4).map((m) => ({
          id: m.id,
          skill: m.skillArea || m.title,
          department: m.department || 'Organization',
          currentCoverage: m.progressPct || 0,
          targetCoverage: 100,
          priority: m.status === 'COMPLETED' ? 'Completed' : 'High',
        }))
      : isAuthenticated
        ? []
        : ORGANIZATION_CAPABILITIES.slice(0, 4);

  return (
    <OrganizationLayout activeRoute="/organization/growth">
      <div className="space-y-6 animate-fade-in">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadGrowth} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-charcoal-light/10 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="primary" size="sm" className="gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Workforce Capability Development
              </Badge>
              <Badge variant="neutral" size="sm">
                Aggregate View
              </Badge>
            </div>
            <h1 className="text-2xl font-bold text-warm-charcoal tracking-tight">
              Professional Growth & Workforce Development
            </h1>
            <p className="text-sm text-charcoal-muted mt-1 max-w-2xl">
              Monitor aggregate capability development, learning cohorts, and organizational milestones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/organization/growth/capabilities">
              <Button variant="secondary" size="sm" className="gap-1.5 text-xs">
                <Target className="w-3.5 h-3.5" />
                Capabilities ({displayCapabilities.length})
              </Button>
            </Link>
            <Link to="/organization/growth/development">
              <Button variant="secondary" size="sm" className="gap-1.5 text-xs">
                <GraduationCap className="w-3.5 h-3.5" />
                Learning Programs ({displayPrograms.length})
              </Button>
            </Link>
            <Link to="/organization/planning">
              <Button variant="primary" size="sm" className="gap-1.5 text-xs">
                <Compass className="w-3.5 h-3.5" />
                Workforce Plan
              </Button>
            </Link>
          </div>
        </div>

        {isLoading && !growthOverview ? (
          <div className="h-44 rounded-xl bg-surface border border-surface-border animate-pulse" />
        ) : (
          <>
            <OrganizationGrowthKpiGrid metrics={kpiMetrics} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                {displayCapabilities.length === 0 ? (
                  <Card className="p-6 text-center text-xs text-charcoal-500">
                    No organizational milestones or development tracks recorded yet. Add learning programs or workforce planning actions to populate aggregate growth signals.
                  </Card>
                ) : (
                  <OrganizationCapabilityDevelopment capabilities={displayCapabilities} />
                )}

                {displayPrograms.length === 0 ? (
                  <Card className="p-6 text-center text-xs text-charcoal-500">
                    No development programs configured for this organization yet.
                  </Card>
                ) : (
                  <OrganizationDevelopmentPrograms programs={displayPrograms.slice(0, 4)} />
                )}
              </div>

              <div className="space-y-6">
                <Card className="p-5 border-charcoal-light/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-warm-brown flex items-center gap-1.5">
                      <Compass className="w-4 h-4" />
                      Workforce Planning
                    </span>
                    <Badge variant="warning" size="sm">Planning</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-warm-charcoal mb-1">
                    Planning Capability Gaps
                  </h4>
                  <p className="text-xs text-charcoal-muted mb-4">
                    Connect capability development cohorts directly with multi-horizon scenario forecasts.
                  </p>
                  <Link to="/organization/planning">
                    <Button variant="secondary" size="sm" className="w-full justify-between text-xs">
                      <span>View Workforce Plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </Card>

                <Card className="p-5 border-charcoal-light/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-warm-brown flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      Talent Discovery
                    </span>
                    <Badge variant="primary" size="sm">Talent</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-warm-charcoal mb-1">
                    External Talent Signals
                  </h4>
                  <p className="text-xs text-charcoal-muted mb-4">
                    Explore aligned candidate pools for strategic capability shortages.
                  </p>
                  <Link to="/organization/talent">
                    <Button variant="secondary" size="sm" className="w-full justify-between text-xs">
                      <span>Explore Talent Pool</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </Card>

                <Card className="p-5 border-charcoal-light/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-warm-brown flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4" />
                      Market Benchmarks
                    </span>
                    <Badge variant="neutral" size="sm">Compensation</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-warm-charcoal mb-1">
                    Compensation Intelligence
                  </h4>
                  <p className="text-xs text-charcoal-muted mb-4">
                    Authorized editors/admins can review advertised compensation spreads.
                  </p>
                  <Link to="/organization/compensation">
                    <Button variant="secondary" size="sm" className="w-full justify-between text-xs">
                      <span>View Compensation Patterns</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </Card>
              </div>
            </div>

            <OrganizationGrowthInsights insights={ORGANIZATION_GROWTH_INSIGHTS} />
            <GrowthDisclaimer isOrganization={true} />
          </>
        )}
      </div>
    </OrganizationLayout>
  );
}
