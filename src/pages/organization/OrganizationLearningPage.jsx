import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen,
  Users,
  ArrowRight,
  CalendarCheck,
  ExternalLink,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import api from '../../services/api';
import { adaptBackendLearningProgram } from '../../utils/organizationWorkspaceAdapter';
import { mockOrganizationProfile } from '../../data/organizationData';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import OrganizationLearningKpiGrid from '../../components/learning/OrganizationLearningKpiGrid';
import OrganizationLearningPrograms from '../../components/learning/OrganizationLearningPrograms';
import OrganizationLearningCapabilities from '../../components/learning/OrganizationLearningCapabilities';
import OrganizationLearningInsights from '../../components/learning/OrganizationLearningInsights';
import LearningDisclaimer from '../../components/learning/LearningDisclaimer';
import LearningMethodology from '../../components/learning/LearningMethodology';

export const OrganizationLearningPage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData } = useOrganizationOnboarding();

  const [overview, setOverview] = useState(null);
  const [programs, setPrograms] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadLearning = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.organization.getLearningOverview();
      const data = res?.data?.learning || res?.data;
      if (data) {
        setOverview(data);
        setPrograms(Array.isArray(data.programs) ? data.programs.map(adaptBackendLearningProgram) : []);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load organizational learning intelligence.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadLearning();
  }, [loadLearning]);

  const effectiveOrgData = useMemo(
    () => ({
      ...mockOrganizationProfile,
      ...onboardingData,
      company: {
        ...mockOrganizationProfile.company,
        ...(onboardingData.company || {}),
      },
    }),
    [onboardingData]
  );

  const summary = overview?.summary;

  return (
    <OrganizationLayout activeRoute="/organization/learning">
      <div className="space-y-8 pb-16 max-w-7xl mx-auto">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadLearning} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-border pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-amber-100/80 text-amber-900">
                <BookOpen className="w-5 h-5" />
              </span>
              <h1 className="text-2xl md:text-3xl font-serif font-bold text-stone-900">
                Learning & Capability Development
              </h1>
              <Badge variant="outline" className="text-xs font-semibold border-amber-300 text-amber-800 bg-amber-50">
                Workforce Intelligence
              </Badge>
            </div>
            <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
              Connect workforce capability gaps with structured development programs and learning priorities for {effectiveOrgData.company.name || 'your organization'}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/planning')}>
              <CalendarCheck className="w-3.5 h-3.5 mr-1.5" />
              Workforce Planning
            </Button>
            <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/talent')}>
              <Users className="w-3.5 h-3.5 mr-1.5" />
              Talent Discovery
            </Button>
          </div>
        </div>

        {isLoading && !overview ? (
          <div className="h-44 rounded-xl bg-surface border border-surface-border animate-pulse" />
        ) : (
          <>
            <OrganizationLearningKpiGrid
              coverage={`${summary?.overallCompletionRatePct ?? 0}%`}
              activePrograms={String(summary?.activePrograms ?? programs.length)}
              skillsInDevelopment={String(programs.length)}
              learningParticipation={String(summary?.totalEnrolledLearners ?? 0)}
              capabilityGapCoverage={`${summary?.overallCompletionRatePct ?? 0}%`}
              developmentPriorities={String(programs.length)}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="p-5 border-stone-200 bg-gradient-to-br from-stone-900 to-stone-800 text-white flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs">
                      Active Programs
                    </Badge>
                    <span className="text-xs text-stone-400 font-mono">
                      {programs.length} Configured
                    </span>
                  </div>
                  <h3 className="text-lg font-serif font-bold text-white">
                    Enterprise Upskilling Programs
                  </h3>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    Structured internal development curricula mapped to workforce capacity gaps.
                  </p>
                </div>
                <div className="pt-4 mt-2 border-t border-stone-700/60 flex items-center justify-between">
                  <span className="text-xs text-stone-400">
                    Total Enrolled: {summary?.totalEnrolledLearners ?? 0} cohort members
                  </span>
                  <Button
                    size="sm"
                    variant="primary"
                    className="bg-amber-600 hover:bg-amber-500 text-white text-xs"
                    onClick={() => navigate('/organization/learning/programs')}
                  >
                    Manage Programs
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </Card>

              <Card className="p-5 border-stone-200 bg-white flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs">
                      Capability Matrix
                    </Badge>
                    <span className="text-xs text-stone-500 font-mono">
                      Workforce Coverage
                    </span>
                  </div>
                  <h3 className="text-lg font-serif font-bold text-stone-900">
                    Workforce Capability Coverage
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Compare baseline coverage against future target coverage to calibrate Buy vs. Build plans.
                  </p>
                </div>
                <div className="pt-4 mt-2 border-t border-stone-100 flex items-center justify-between">
                  <span className="text-xs text-stone-500">Planning Link: Workforce Scenarios</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs"
                    onClick={() => navigate('/organization/learning/capabilities')}
                  >
                    Inspect Capability Coverage
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </Card>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-serif font-bold text-stone-900">
                    Workforce Development Programs
                  </h3>
                  <p className="text-xs text-stone-500">
                    Persisted enterprise cohorts closing strategic workforce capability gaps.
                  </p>
                </div>
                <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/learning/programs')}>
                  Full Programs View
                  <ExternalLink className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
              {programs.length === 0 ? (
                <Card className="p-6 text-center text-xs text-charcoal-500">
                  No learning programs configured yet. Visit Enterprise Learning Programs to create a cohort.
                </Card>
              ) : (
                <OrganizationLearningPrograms programs={programs.slice(0, 4)} />
              )}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-serif font-bold text-stone-900">
                    Capability Gap vs. Learning Coverage
                  </h3>
                  <p className="text-xs text-stone-500">
                    Strategic alignment between target readiness and active upskilling volume.
                  </p>
                </div>
                <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/learning/capabilities')}>
                  Full Matrix View
                  <ExternalLink className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
              <OrganizationLearningCapabilities />
            </div>

            <OrganizationLearningInsights />
            <div className="space-y-6 pt-6">
              <LearningMethodology />
              <LearningDisclaimer />
            </div>
          </>
        )}
      </div>
    </OrganizationLayout>
  );
};

export default OrganizationLearningPage;
