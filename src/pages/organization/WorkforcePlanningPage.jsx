import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { RefreshCw, AlertCircle, TrendingUp } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import {
  defaultPlanningScenarios,
  getPlanningScenarioById,
  STORAGE_KEY_WORKFORCE_PLANNING,
} from '../../data/workforcePlanningData';
import {
  calculateScenarioMetrics,
  calculateDepartmentProjections,
  generateWorkforcePlanningInsights,
} from '../../utils/workforcePlanning';
import { api } from '../../services/api';
import {
  UUID_REGEX,
  adaptBackendDepartmentsMap,
  adaptBackendWorkforceSkills,
  adaptBackendFutureSkills,
  adaptBackendScenario,
} from '../../utils/organizationWorkspaceAdapter';

// Components
import { PlanningHeader } from '../../components/workforce-planning/PlanningHeader';
import { PlanningKpiGrid } from '../../components/workforce-planning/PlanningKpiGrid';
import { CurrentWorkforceBaseline } from '../../components/workforce-planning/CurrentWorkforceBaseline';
import { FutureWorkforceDemand } from '../../components/workforce-planning/FutureWorkforceDemand';
import { CapabilityGapTable } from '../../components/workforce-planning/CapabilityGapTable';
import { ActionMixPanel } from '../../components/workforce-planning/ActionMixPanel';
import { DepartmentPlanning } from '../../components/workforce-planning/DepartmentPlanning';
import { PlanningInsights } from '../../components/workforce-planning/PlanningInsights';
import { ScenarioAssumptions } from '../../components/workforce-planning/ScenarioAssumptions';
import { PlanningMethodology } from '../../components/workforce-planning/PlanningMethodology';
import { ScenarioConfigurator } from '../../components/workforce-planning/ScenarioConfigurator';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';

const horizonMonthsToEnum = (months) => {
  if (Number(months) <= 6) return 'MONTHS_6';
  if (Number(months) <= 12) return 'MONTHS_12';
  if (Number(months) >= 36) return 'MONTHS_36';
  return 'MONTHS_24';
};

export const WorkforcePlanningPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { data: onboardingData } = useOrganizationOnboarding();

  const [planningOverview, setPlanningOverview] = useState(null);
  const [backendScenarios, setBackendScenarios] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [workforceSkills, setWorkforceSkills] = useState([]);
  const [futureSkills, setFutureSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [storedConfig, setStoredConfig] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_WORKFORCE_PLANNING);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [activeScenarioId, setActiveScenarioId] = useState(
    storedConfig?.activeScenarioId || defaultPlanningScenarios[0].id
  );
  const [horizonMonths, setHorizonMonths] = useState(
    storedConfig?.horizonMonths || 24
  );
  const [configuratorOpen, setConfiguratorOpen] = useState(false);

  const fetchPlanningData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [overviewRes, scenariosRes, deptRes, workforceRes, futureRes] = await Promise.all([
        api.organization.getPlanningOverview().catch(() => null),
        api.organization.getScenarios({ limit: 50 }).catch(() => null),
        api.organization.getDepartments().catch(() => null),
        api.organization.getWorkforce().catch(() => null),
        api.organization.getFutureSkills().catch(() => null),
      ]);

      if (overviewRes?.data) setPlanningOverview(overviewRes.data.planning || overviewRes.data);
      const scenarios = scenariosRes?.data?.scenarios || scenariosRes?.data?.items || [];
      setBackendScenarios(scenarios.map(adaptBackendScenario).filter(Boolean));
      if (scenarios.length > 0) {
        const active = scenarios.find((s) => s.status === 'ACTIVE') || scenarios[0];
        const adapted = adaptBackendScenario(active);
        setActiveScenarioId(adapted.id);
        setHorizonMonths(adapted.horizonMonths);
      }
      setDepartments(deptRes?.data?.departments || deptRes?.data?.items || []);
      setWorkforceSkills(workforceRes?.data?.skills || workforceRes?.data?.items || []);
      setFutureSkills(futureRes?.data?.futureSkills || futureRes?.data?.items || []);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load workforce planning telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlanningData();
  }, [fetchPlanningData]);

  const effectiveOrgData = useMemo(() => {
    const deptMap =
      departments.length > 0
        ? adaptBackendDepartmentsMap(departments)
        : onboardingData.workforce?.departments || {};

    const adaptedCurrent =
      workforceSkills.length > 0
        ? adaptBackendWorkforceSkills(workforceSkills)
        : onboardingData.currentSkills || [];

    const adaptedFuture =
      futureSkills.length > 0
        ? adaptBackendFutureSkills(futureSkills)
        : onboardingData.futureSkills || [];

    return {
      ...onboardingData,
      company: onboardingData.company || {},
      workforce: {
        ...(onboardingData.workforce || {}),
        departments: deptMap,
        totalEmployees:
          planningOverview?.totalHeadcount ??
          Object.values(deptMap).reduce((acc, v) => acc + (Number(v) || 0), 0),
      },
      currentSkills: adaptedCurrent,
      futureSkills: adaptedFuture,
    };
  }, [departments, workforceSkills, futureSkills, onboardingData, planningOverview]);

  const activeScenario = useMemo(() => {
    const fromBackend = backendScenarios.find((s) => s.id === activeScenarioId) || backendScenarios[0];
    if (fromBackend) {
      const override = storedConfig?.customScenarios?.[fromBackend.id];
      return override ? { ...fromBackend, ...override } : fromBackend;
    }
    const base = getPlanningScenarioById(activeScenarioId);
    if (storedConfig?.customScenarios?.[activeScenarioId]) {
      return { ...base, ...storedConfig.customScenarios[activeScenarioId] };
    }
    return base;
  }, [activeScenarioId, backendScenarios, storedConfig]);

  const scenarioMetrics = useMemo(() => {
    const calculated = calculateScenarioMetrics(activeScenario, horizonMonths, effectiveOrgData);
    if (planningOverview && departments.length === 0 && Object.keys(effectiveOrgData.workforce.departments || {}).length === 0) {
      return {
        ...calculated,
        currentHeadcount: Number(planningOverview.totalHeadcount || 0),
        projectedHeadcount: Number(planningOverview.projectedHeadcount || 0),
        totalHeadcountDelta: Number(planningOverview.capacityGap || 0),
      };
    }
    return calculated;
  }, [activeScenario, horizonMonths, effectiveOrgData, planningOverview, departments.length]);

  const departmentProjections = useMemo(() => {
    if (
      planningOverview?.departmentProjections?.length > 0 &&
      Object.keys(effectiveOrgData.workforce.departments || {}).length === 0
    ) {
      return planningOverview.departmentProjections.map((d) => ({
        department: d.name,
        currentHeadcount: d.currentHeadcount,
        projectedHeadcount: d.projectedHeadcount,
        difference: d.headcountGap >= 0 ? `+${d.headcountGap}` : `${d.headcountGap}`,
        differenceNum: d.headcountGap,
        priorityCapability: `${d.name} Capability Expansion`,
        potentialAction: 'Structured Upskilling & Hiring Mix',
      }));
    }
    if (Object.keys(effectiveOrgData.workforce.departments || {}).length === 0) {
      return [];
    }
    return calculateDepartmentProjections(activeScenario, horizonMonths, effectiveOrgData);
  }, [activeScenario, horizonMonths, effectiveOrgData, planningOverview]);

  const insights = useMemo(() => {
    if (planningOverview?.planningSignals?.length > 0) {
      return planningOverview.planningSignals.map((sig, idx) => ({
        id: `backend-signal-${idx}`,
        type: sig.level === 'HIGH' ? 'warning' : sig.level === 'POSITIVE' ? 'success' : 'info',
        title: sig.message,
        detail: planningOverview.methodologyNote || 'Derived from persisted organization workforce telemetry.',
        tag: sig.type || 'Workforce Signal',
      }));
    }
    return generateWorkforcePlanningInsights(activeScenario, scenarioMetrics);
  }, [activeScenario, scenarioMetrics, planningOverview]);

  const handleHorizonChange = async (months) => {
    setHorizonMonths(months);
    const updated = {
      ...(storedConfig || {}),
      activeScenarioId,
      horizonMonths: months,
    };
    try {
      localStorage.setItem(STORAGE_KEY_WORKFORCE_PLANNING, JSON.stringify(updated));
    } catch {
      // Ignore UI cache errors
    }
    setStoredConfig(updated);

    if (UUID_REGEX.test(activeScenario.id)) {
      try {
        await api.organization.updateScenario(activeScenario.id, {
          planningHorizon: horizonMonthsToEnum(months),
          targetTimeline: `${months} Months`,
        });
        await fetchPlanningData();
      } catch (err) {
        addToast({
          title: 'Horizon Saved Locally Only',
          message: err?.message || 'Unable to sync horizon change to backend.',
          type: 'warning',
          duration: 3000,
        });
      }
    }
  };

  const handleSaveConfiguration = async (customizedScenario) => {
    const newMonths = customizedScenario.horizonMonths || horizonMonths;
    const growthPct = Math.round((customizedScenario.growthRate || 0.15) * 100);
    const demandPct = Math.round(((customizedScenario.skillDemandMultiplier || 1.2) - 1) * 100);

    try {
      const payload = {
        name: customizedScenario.name || 'Organization Planning Scenario',
        description: customizedScenario.description || 'Calibrated workforce planning scenario',
        planningHorizon: horizonMonthsToEnum(newMonths),
        workforceGrowthPct: growthPct,
        skillDemandChangePct: demandPct,
        hiringCapacity: Math.max(0, Math.round(((customizedScenario.defaultActionMix?.hiring || 35) / 100) * 20)),
        developmentCapacity: Math.max(0, Math.round(((customizedScenario.defaultActionMix?.upskilling || 45) / 100) * 20)),
        targetTimeline: `${newMonths} Months`,
      };

      if (UUID_REGEX.test(customizedScenario.id)) {
        await api.organization.updateScenario(customizedScenario.id, payload);
      } else {
        const res = await api.organization.createScenario(payload);
        if (res?.data?.id) {
          setActiveScenarioId(res.data.id);
        }
      }
      await fetchPlanningData();
    } catch (err) {
      addToast({
        title: 'Backend Sync Notice',
        message: err?.message || 'Scenario saved locally in UI state.',
        type: 'warning',
        duration: 3500,
      });
    }

    const updated = {
      ...(storedConfig || {}),
      activeScenarioId: customizedScenario.id,
      horizonMonths: newMonths,
      customScenarios: {
        ...(storedConfig?.customScenarios || {}),
        [customizedScenario.id]: customizedScenario,
      },
    };
    try {
      localStorage.setItem(STORAGE_KEY_WORKFORCE_PLANNING, JSON.stringify(updated));
    } catch {
      // Ignore UI cache errors
    }
    setStoredConfig(updated);
    setHorizonMonths(newMonths);
  };

  return (
    <OrganizationLayout activeRoute="/organization/planning">
      <div className="space-y-6 pb-12">
        {loadError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              {loadError}
            </span>
            <Button variant="outline" size="xs" onClick={fetchPlanningData} className="cursor-pointer shrink-0">
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry
            </Button>
          </div>
        )}

        {/* Planning Header */}
        <PlanningHeader
          companyName={effectiveOrgData.company?.name || 'Organization Workspace'}
          selectedScenario={activeScenario}
          selectedHorizonMonths={horizonMonths}
          onHorizonChange={handleHorizonChange}
          onOpenConfigurator={() => setConfiguratorOpen(true)}
        />

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-semibold scrollbar-none border-b border-surface-border">
          <button
            type="button"
            className="px-4 py-2 border-b-2 border-brand-600 text-brand-800 font-bold whitespace-nowrap"
          >
            Planning Overview
          </button>
          <button
            type="button"
            onClick={() => navigate('/organization/planning/skills')}
            className="px-4 py-2 text-charcoal-600 hover:text-charcoal-900 whitespace-nowrap cursor-pointer"
          >
            Future Skill Demand
          </button>
          <button
            type="button"
            onClick={() => navigate('/organization/planning/scenarios')}
            className="px-4 py-2 text-charcoal-600 hover:text-charcoal-900 whitespace-nowrap cursor-pointer"
          >
            Scenario Library & Comparison
          </button>
          <button
            type="button"
            onClick={() => navigate('/organization/planning/roadmap')}
            className="px-4 py-2 text-charcoal-600 hover:text-charcoal-900 whitespace-nowrap cursor-pointer"
          >
            Workforce Roadmap
          </button>
        </div>

        {/* Executive KPI Summary */}
        <PlanningKpiGrid
          metrics={scenarioMetrics}
          scenarioName={activeScenario.name}
        />

        {/* 2-Column Baseline & Demand Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <CurrentWorkforceBaseline
              headcount={scenarioMetrics.currentHeadcount}
              departments={effectiveOrgData.workforce?.departments || {}}
              seniority={effectiveOrgData.workforce?.seniority || {}}
              avgCoverage={64}
            />
          </div>
          <div className="lg:col-span-6">
            <FutureWorkforceDemand
              capabilities={scenarioMetrics.capabilities}
              scenarioName={activeScenario.name}
            />
          </div>
        </div>

        {/* Capability Gap Matrix */}
        <CapabilityGapTable
          capabilities={scenarioMetrics.capabilities}
        />

        {/* Compensation Signal Integration Banner */}
        <div className="p-4 rounded-lg bg-surface border border-surface-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-brand-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal-900">
                Advertised Compensation Signals for Capability Gaps
              </h3>
            </div>
            <p className="text-xs text-charcoal-600">
              External hiring actions for identified capability gaps (e.g., Cloud: 16 gap units, Data: 14 gap units) correlate with prototype advertised compensation patterns of ₹9.0–18.5 LPA.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/organization/compensation')}
            className="text-xs shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Explore Compensation Intelligence
          </Button>
        </div>

        {/* Action Mix Panel */}
        <ActionMixPanel
          actionMix={activeScenario.defaultActionMix}
          totalGap={scenarioMetrics.totalCapacityGap}
        />

        {/* Department Planning Breakdown */}
        <DepartmentPlanning
          departmentProjections={departmentProjections}
          scenarioName={activeScenario.name}
        />

        {/* Planning Insights */}
        <PlanningInsights insights={insights} />

        {/* Configured Assumptions */}
        <ScenarioAssumptions
          scenario={activeScenario}
          horizonMonths={horizonMonths}
          headcount={scenarioMetrics.currentHeadcount}
        />

        {/* Methodology */}
        <PlanningMethodology />
      </div>

      {/* Scenario Configurator Modal */}
      <ScenarioConfigurator
        isOpen={configuratorOpen}
        onClose={() => setConfiguratorOpen(false)}
        currentScenario={activeScenario}
        onSaveConfiguration={handleSaveConfiguration}
      />
    </OrganizationLayout>
  );
};

export default WorkforcePlanningPage;
