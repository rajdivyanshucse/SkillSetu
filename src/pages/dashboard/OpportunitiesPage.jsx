import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Bookmark,
  Send,
  Info,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../components/onboarding/OnboardingContext';
import { OpportunityFilters } from '../../components/opportunities/OpportunityFilters';
import { OpportunityList } from '../../components/opportunities/OpportunityList';
import { OpportunityCard } from '../../components/opportunities/OpportunityCard';
import { OpportunityIntelligence } from '../../components/opportunities/OpportunityIntelligence';
import api from '../../services/api';
import { adaptBackendOpportunity } from '../../utils/opportunityAdapter';
import {
  opportunitiesData,
  filterOpportunities,
  sortOpportunities,
  getStoredSavedOpportunities,
  getStoredApplicationStatuses,
  OPPORTUNITY_DATA_DISCLAIMER,
} from '../../data/opportunityData';

export const OpportunitiesPage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData } = useOnboarding();

  const targetRole =
    user?.profile?.targetRole?.name ||
    onboardingData?.goals?.targetRole ||
    onboardingData?.interests?.roles?.[0] ||
    'Backend Software Engineer';

  const [opportunities, setOpportunities] = useState([]);
  const [savedIds, setSavedIds] = useState(() => getStoredSavedOpportunities());
  const [applicationsCount, setApplicationsCount] = useState(
    () => Object.keys(getStoredApplicationStatuses()).length
  );
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [isSeededCatalog, setIsSeededCatalog] = useState(false);

  const [filters, setFilters] = useState({
    searchQuery: '',
    roleCategory: 'all',
    location: 'all',
    workMode: 'all',
    experience: 'all',
    employmentType: 'all',
    skill: 'all',
  });

  const [sortBy, setSortBy] = useState('recommended');

  const loadOpportunities = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) {
      setOpportunities(opportunitiesData);
      setIsSeededCatalog(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const [oppRes, savedRes, appRes] = await Promise.allSettled([
        api.opportunities.list({ limit: 50 }),
        api.opportunities.getSaved(),
        api.applications.list(),
      ]);

      if (oppRes.status === 'fulfilled' && Array.isArray(oppRes.value?.data?.opportunities)) {
        const rawList = oppRes.value.data.opportunities;
        if (rawList.length > 0) {
          // Fetch compatibility telemetry in parallel for accurate match percentages
          const compatResults = await Promise.allSettled(
            rawList.map((opp) => api.opportunities.getCompatibility(opp.id))
          );
          const adapted = rawList.map((opp, idx) => {
            const compatData =
              compatResults[idx]?.status === 'fulfilled' ? compatResults[idx].value?.data : null;
            return adaptBackendOpportunity(opp, compatData);
          });
          setOpportunities(adapted);
          setIsSeededCatalog(true);
        } else {
          setOpportunities([]);
          setIsSeededCatalog(true);
        }
      } else {
        if (oppRes.status === 'rejected') {
          setLoadError(oppRes.reason?.message || 'Unable to load opportunities from server.');
        }
        setOpportunities(opportunitiesData);
        setIsSeededCatalog(false);
      }

      if (savedRes.status === 'fulfilled' && Array.isArray(savedRes.value?.data?.savedOpportunities)) {
        setSavedIds(
          savedRes.value.data.savedOpportunities.map((s) => s.opportunityId || s.opportunity?.id || s.id)
        );
      }

      if (appRes.status === 'fulfilled' && Array.isArray(appRes.value?.data?.applications)) {
        setApplicationsCount(appRes.value.data.applications.length);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load opportunities.');
      setOpportunities(opportunitiesData);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  const handleToggleSave = (nextSavedState, updatedList, toggledId) => {
    if (Array.isArray(updatedList)) {
      setSavedIds(updatedList);
      return;
    }
    if (toggledId) {
      setSavedIds((prev) =>
        nextSavedState
          ? Array.from(new Set([...prev, toggledId]))
          : prev.filter((id) => id !== toggledId)
      );
    }
  };

  const handleResetFilters = () => {
    setFilters({
      searchQuery: '',
      roleCategory: 'all',
      location: 'all',
      workMode: 'all',
      experience: 'all',
      employmentType: 'all',
      skill: 'all',
    });
  };

  const activeCatalog = opportunities;
  const filteredJobs = filterOpportunities(activeCatalog, filters);
  const sortedJobs = sortOpportunities(filteredJobs, sortBy);

  const recommendedMatches = activeCatalog
    .filter((j) => j.compatibility >= 75)
    .slice(0, 3);

  const strongMatchesCount = activeCatalog.filter((j) => j.compatibility >= 80).length;
  const avgCompatibility =
    activeCatalog.length > 0
      ? Math.round(activeCatalog.reduce((sum, j) => sum + (j.compatibility || 0), 0) / activeCatalog.length)
      : 0;

  return (
    <DashboardLayout
      activeRoute="/dashboard/jobs"
      breadcrumbItems={[
        { label: 'Individual Workspace' },
        { label: 'Opportunities & Jobs' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadOpportunities} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Top Header Banner */}
        <section aria-label="Opportunities Header" className="space-y-1.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900 tracking-tight">
                Jobs & Opportunities
              </h1>
              <p className="text-body-sm text-charcoal-600 mt-1">
                Explore opportunities aligned with your skills, career goals, and development path.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Bookmark className="w-3.5 h-3.5" />}
                onClick={() => navigate('/dashboard/saved')}
              >
                Saved ({savedIds.length})
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Send className="w-3.5 h-3.5" />}
                onClick={() => navigate('/dashboard/applications')}
              >
                Applications ({applicationsCount})
              </Button>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-canvas-subtle/80 border border-surface-border flex items-center gap-2 text-xs text-charcoal-600">
            <Info className="w-3.5 h-3.5 text-charcoal-400 shrink-0" />
            <span className="text-[11px] leading-normal">
              {isSeededCatalog
                ? 'Source: SkillSetu seeded platform catalog (database-persisted opportunities for compatibility evaluation; not live external third-party job listings).'
                : OPPORTUNITY_DATA_DISCLAIMER}
            </span>
          </div>
        </section>

        {/* SECTION — Profile Opportunity Summary KPIs */}
        <section aria-label="Opportunity Summary Metrics" className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-surface space-y-1">
            <span className="text-[10px] uppercase font-bold text-charcoal-400 tracking-wider">
              Relevant Opportunities
            </span>
            <div className="text-2xl font-black text-charcoal-900">
              {activeCatalog.length}
            </div>
            <span className="text-[11px] text-charcoal-500 block">
              Evaluated for {targetRole}
            </span>
          </Card>

          <Card className="p-4 bg-surface space-y-1">
            <span className="text-[10px] uppercase font-bold text-charcoal-400 tracking-wider">
              Strong Matches
            </span>
            <div className="text-2xl font-black text-emerald-700">
              {strongMatchesCount}
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold block">
              ≥80% Compatibility Fit
            </span>
          </Card>

          <Card className="p-4 bg-surface space-y-1">
            <span className="text-[10px] uppercase font-bold text-charcoal-400 tracking-wider">
              Saved Opportunities
            </span>
            <div className="text-2xl font-black text-brand-700">
              {savedIds.length}
            </div>
            <span className="text-[11px] text-brand-700 font-semibold block">
              Tracked in Workspace
            </span>
          </Card>

          <Card className="p-4 bg-surface space-y-1">
            <span className="text-[10px] uppercase font-bold text-charcoal-400 tracking-wider">
              Average Compatibility
            </span>
            <div className="text-2xl font-black text-charcoal-900">
              {avgCompatibility}%
            </div>
            <span className="text-[11px] text-charcoal-500 block">
              Profile Alignment Model
            </span>
          </Card>
        </section>

        {isLoading && opportunities.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-52 rounded-xl bg-surface border border-surface-border animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* SECTION — Relevant for Your Profile */}
            {!filters.searchQuery && filters.roleCategory === 'all' && recommendedMatches.length > 0 && (
              <section aria-label="Relevant for Your Profile" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-sm bg-brand-50 text-brand-700 border border-brand-200">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h2 className="text-body-md font-bold text-charcoal-900">
                        Relevant for Your Profile
                      </h2>
                      <p className="text-xs text-charcoal-500">
                        Highest alignment with your verified competencies and active roadmap stages.
                      </p>
                    </div>
                  </div>

                  <span className="hidden sm:inline text-xs text-charcoal-500">
                    Target Role: <strong>{targetRole}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {recommendedMatches.map((job) => (
                    <OpportunityCard
                      key={`rec-${job.id}`}
                      opportunity={job}
                      isSaved={savedIds.includes(job.id)}
                      onToggleSave={handleToggleSave}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* SECTION — Filters & Searchable Opportunity List */}
            <section aria-label="Opportunity Search and Filter" className="space-y-4">
              <OpportunityFilters
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
                totalCount={sortedJobs.length}
              />

              <OpportunityList
                opportunities={sortedJobs}
                savedIds={savedIds}
                onToggleSave={handleToggleSave}
                searchQuery={filters.searchQuery}
                onSearchChange={(query) => setFilters({ ...filters, searchQuery: query })}
                sortBy={sortBy}
                onSortChange={setSortBy}
                onResetFilters={handleResetFilters}
              />
            </section>
          </>
        )}

        {/* SECTION — Opportunity Intelligence Panel */}
        <section aria-label="Opportunity Intelligence">
          <OpportunityIntelligence />
        </section>
      </div>
    </DashboardLayout>
  );
};

export default OpportunitiesPage;
