import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  Info,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../components/onboarding/OnboardingContext';
import { getMergedDashboardData } from '../../data/dashboardData';
import api from '../../services/api';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { PersonalizedPathway } from '../../components/roadmap/PersonalizedPathway';

export const CareerIntelligencePage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { data: onboardingData, calculateCompleteness } = useOnboarding();

  const completeness = calculateCompleteness ? calculateCompleteness() : 40;
  const dashboardData = getMergedDashboardData(onboardingData, completeness, user);

  const [careerIntel, setCareerIntel] = useState(null);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [selectedRoleFallback, setSelectedRoleFallback] = useState(dashboardData.careerFit.roles?.[0] || {});
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingRole, setIsSavingRole] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const fetchCareer = useCallback(
    async (roleIdParam = null) => {
      if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) return;
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await api.intelligence.getCareer(roleIdParam);
        if (res?.data) {
          setCareerIntel(res.data);
          if (res.data.targetRole?.id) {
            setSelectedRoleId(res.data.targetRole.id);
          }
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load career intelligence.');
      } finally {
        setIsLoading(false);
      }
    },
    [isAuthenticated, user?.accountType]
  );

  useEffect(() => {
    fetchCareer(null);
  }, [fetchCareer]);

  const handleSelectArchetype = async (role) => {
    if (role.id && isAuthenticated) {
      setSelectedRoleId(role.id);
      await fetchCareer(role.id);
    } else {
      setSelectedRoleFallback(role);
    }
  };

  const handleSetPrimaryTargetRole = async () => {
    if (!selectedRoleId || isSavingRole) return;
    setIsSavingRole(true);
    try {
      await api.profile.setTargetRole(selectedRoleId);
      await Promise.all([fetchCareer(selectedRoleId), refreshUser()]);
      addToast({
        title: 'Target Role Updated',
        message: `${activeRoleTitle} saved as your primary target role.`,
        type: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Update Failed',
        message: err.message || 'Could not set primary target role.',
        type: 'error',
      });
    } finally {
      setIsSavingRole(false);
    }
  };

  const activeTarget = careerIntel?.targetRole;
  const activeCompatibility = careerIntel?.compatibility;
  const activeRoleTitle =
    activeTarget?.name || selectedRoleFallback?.title || dashboardData.careerFit.targetRole;
  const activeCompatibilityPct =
    activeCompatibility?.overall ?? selectedRoleFallback?.compatibility ?? 84;
  const activeDescription =
    activeTarget?.description ||
    selectedRoleFallback?.description ||
    'Calibrated capability alignment across target role prerequisites and practical experience.';
  const activeAlignedSkills =
    careerIntel?.keyStrengths?.length > 0
      ? careerIntel.keyStrengths
      : selectedRoleFallback?.alignedSkills || ['Core Foundations'];
  const activeGapSkills =
    careerIntel?.growthFocusAreas?.length > 0
      ? careerIntel.growthFocusAreas
      : selectedRoleFallback?.gapSkills || ['System Design'];

  const roleCards =
    careerIntel?.availableRoles?.length > 0
      ? careerIntel.availableRoles.map((r) => ({
          id: r.id,
          title: r.name,
          category: r.category,
          description: r.description || `Explore competency requirements and skill compatibility for ${r.name}.`,
          compatibility:
            r.id === activeTarget?.id
              ? activeCompatibilityPct
              : undefined,
          matchLevel: r.category || 'Canonical Role',
        }))
      : dashboardData.careerFit.roles || [];

  const isCurrentUserTarget = Boolean(
    activeTarget?.id && user?.profile?.targetRoleId === activeTarget.id
  );

  return (
    <DashboardLayout
      activeRoute="/dashboard/career-intelligence"
      breadcrumbItems={[
        { label: 'Individual Workspace' },
        { label: 'Intelligence' },
        { label: 'Career Intelligence' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={() => fetchCareer(selectedRoleId)} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="bg-surface border border-surface-border rounded-xl p-5 sm:p-6 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-700 bg-brand-50 px-2 py-0.5 rounded-xs border border-brand-200/60">
              <Compass className="w-3.5 h-3.5 text-brand-600" />
              <span>Career Compatibility Archetypes</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900 tracking-tight">
              Career Intelligence
            </h1>
            <p className="text-body-sm text-charcoal-600 max-w-xl">
              Explore how your current profile aligns with different career directions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge status="recommended" size="md">
              Target: {activeRoleTitle} ({activeCompatibilityPct}%)
            </Badge>
            {selectedRoleId && !isCurrentUserTarget && (
              <Button
                variant="primary"
                size="sm"
                isLoading={isSavingRole}
                onClick={handleSetPrimaryTargetRole}
              >
                Set as Primary Target
              </Button>
            )}
          </div>
        </div>

        {/* Top Active Target Role Alignment Showcase */}
        <Card className="p-6 border-brand-200/90 bg-gradient-to-br from-surface to-brand-50/30 shadow-subtle">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-800 bg-brand-100 px-2.5 py-0.5 rounded-xs">
                  {isCurrentUserTarget ? 'Primary Target Role' : 'Evaluated Archetype'}
                </span>
                <span className="text-xs text-charcoal-500 font-medium">
                  {isLoading ? 'Recalculating telemetry...' : 'Calibrated via SkillSetu Engine'}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900">
                {activeRoleTitle}
              </h2>

              <p className="text-body-sm text-charcoal-600 leading-relaxed">
                {activeDescription}
              </p>
            </div>

            <div className="flex items-center gap-4 bg-surface p-4 rounded-xl border border-surface-border shadow-xs shrink-0 self-start lg:self-center">
              <div className="text-center">
                <div className="text-4xl font-extrabold text-brand-700 tracking-tight">
                  {activeCompatibilityPct}%
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500 mt-1">
                  Compatibility
                </div>
              </div>
              {activeCompatibility && (
                <div className="border-l border-surface-border pl-4 text-xs text-charcoal-600 space-y-1">
                  <div>Required: <span className="font-bold text-charcoal-900">{activeCompatibility.requiredSkillFit}%</span></div>
                  <div>Preferred: <span className="font-bold text-charcoal-900">{activeCompatibility.preferredSkillFit}%</span></div>
                  <div>Experience: <span className="font-bold text-charcoal-900">{activeCompatibility.experienceAlignment}%</span></div>
                </div>
              )}
            </div>
          </div>

          {/* 3-Column Summary Cards inside Hero */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-5 border-t border-surface-border">
            <div className="p-4 rounded-lg bg-surface border border-surface-border space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Strong Alignment Factors</span>
              </div>
              <p className="text-xs text-charcoal-600 leading-normal">
                Matched competencies across {activeAlignedSkills.join(', ')}.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeAlignedSkills.map((s) => (
                  <span key={s} className="text-[11px] px-2 py-0.5 rounded-xs bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                    ✓ {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-lg bg-surface border border-surface-border space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Development / Expansion Areas</span>
              </div>
              <p className="text-xs text-charcoal-600 leading-normal">
                Closing gaps in {activeGapSkills.join(', ')} will boost production readiness.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeGapSkills.map((s) => (
                  <span key={s} className="text-[11px] px-2 py-0.5 rounded-xs bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                    ▲ {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-lg bg-surface border border-surface-border space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-800">
                  <TrendingUp className="w-4 h-4 text-brand-600" />
                  <span>Role Market Demand</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard/compensation')}
                  className="text-[11px] font-semibold text-brand-600 hover:text-brand-800 cursor-pointer"
                >
                  View Details →
                </button>
              </div>
              <div className="flex items-baseline justify-between pt-0.5">
                <div>
                  <span className="text-[10px] text-charcoal-500 uppercase tracking-wider block">
                    Market Trend
                  </span>
                  <span className="text-sm font-extrabold text-charcoal-900">
                    {careerIntel?.marketDemand?.trendCategory || 'Steady Growth'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-charcoal-500 uppercase tracking-wider block">
                    Demand Index
                  </span>
                  <span className="text-sm font-bold text-charcoal-700">
                    {careerIntel?.marketDemand?.currentDemand ?? 'Calibrated'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-charcoal-500 leading-normal italic pt-1 border-t border-surface-border/60">
                Compatibility reflects skill alignment and does not predict hiring outcomes.
              </p>
            </div>
          </div>
        </Card>

        {/* Role Archetype Comparison Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-body-md font-bold text-charcoal-900">
              Benchmark Across Alternative Archetypes
            </h3>
            <span className="text-xs text-charcoal-500">
              Click any role to inspect alignment factors
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {roleCards.map((role) => {
              const isSelected = activeTarget?.id
                ? activeTarget.id === role.id
                : activeRoleTitle === role.title;
              return (
                <button
                  key={role.id || role.title}
                  type="button"
                  onClick={() => handleSelectArchetype(role)}
                  className={`
                    p-5 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between
                    ${
                      isSelected
                        ? 'bg-brand-50/50 border-brand-500 ring-2 ring-brand-300/40 shadow-card'
                        : 'bg-surface border-surface-border hover:border-surface-border-strong hover:shadow-xs'
                    }
                  `}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h4 className="text-body-md font-bold text-charcoal-900">
                        {role.title}
                      </h4>
                      {role.compatibility !== undefined && (
                        <span className="text-body-sm font-extrabold text-brand-700">
                          {role.compatibility}%
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-charcoal-600 leading-normal mb-4">
                      {role.description}
                    </p>
                  </div>

                  <div className="w-full">
                    {role.compatibility !== undefined && (
                      <div className="w-full h-1.5 bg-canvas-muted rounded-full overflow-hidden mb-2">
                        <div
                          className="h-full bg-brand-500 rounded-full"
                          style={{ width: `${role.compatibility}%` }}
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-charcoal-500 font-medium">
                      <span>{role.matchLevel}</span>
                      <span className="text-brand-700 font-semibold">
                        {isSelected ? 'Selected' : 'Inspect Factor'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Personalized Career Pathway */}
        <PersonalizedPathway
          targetRole={activeRoleTitle}
          compatibility={activeCompatibilityPct}
          alignedSkills={activeAlignedSkills}
          gapSkills={activeGapSkills}
          description={activeDescription}
        />

        {/* Disclaimer Callout */}
        <div className="p-4 rounded-lg bg-canvas-subtle border border-surface-border flex items-start gap-3 text-xs text-charcoal-600">
          <Info className="w-4 h-4 text-charcoal-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-charcoal-800">
              Integrity Notice on Compatibility Ratings:
            </div>
            <p className="leading-relaxed text-[11px]">
              {careerIntel?.methodology?.disclaimer || dashboardData.careerFit.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default CareerIntelligencePage;
