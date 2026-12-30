import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { CalendarCheck, ArrowLeft, UserPlus, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import {
  defaultPlanningScenarios,
  getPlanningScenarioById,
  roadmapMilestones,
  STORAGE_KEY_WORKFORCE_PLANNING,
} from '../../data/workforcePlanningData';
import { WorkforceRoadmap } from '../../components/workforce-planning/WorkforceRoadmap';
import { ScenarioAssumptions } from '../../components/workforce-planning/ScenarioAssumptions';
import { PlanningMethodology } from '../../components/workforce-planning/PlanningMethodology';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { adaptBackendScenario, adaptBackendRoadmapAction } from '../../utils/organizationWorkspaceAdapter';

export const WorkforcePlanningRoadmapPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();

  const [roadmapActions, setRoadmapActions] = useState([]);
  const [backendScenario, setBackendScenario] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [storedConfig] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_WORKFORCE_PLANNING);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const fetchRoadmapData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [roadmapRes, scenariosRes] = await Promise.all([
        api.organization.getPlanningRoadmap(),
        api.organization.getScenarios({ status: 'ACTIVE', limit: 1 }).catch(() => null),
      ]);
      const actions = roadmapRes?.data?.actions || [];
      setRoadmapActions(actions.map(adaptBackendRoadmapAction));
      const sc = scenariosRes?.data?.scenarios?.[0] || scenariosRes?.data?.items?.[0];
      if (sc) setBackendScenario(adaptBackendScenario(sc));
    } catch (err) {
      setLoadError(err?.message || 'Unable to load workforce planning roadmap.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRoadmapData();
  }, [fetchRoadmapData]);

  const activeScenarioId = storedConfig?.activeScenarioId || defaultPlanningScenarios[0].id;
  const horizonMonths = backendScenario?.horizonMonths || storedConfig?.horizonMonths || 24;

  const activeScenario = useMemo(() => {
    if (backendScenario) return backendScenario;
    const base = getPlanningScenarioById(activeScenarioId);
    if (storedConfig?.customScenarios?.[activeScenarioId]) {
      return { ...base, ...storedConfig.customScenarios[activeScenarioId] };
    }
    return base;
  }, [activeScenarioId, storedConfig, backendScenario]);

  const handleIncrementProgress = async (action) => {
    const nextPct = Math.min(100, (action.progressPct || 0) + 25);
    const nextStatus = nextPct >= 100 ? 'COMPLETED' : 'IN_PROGRESS';
    try {
      await api.organization.updateRoadmapProgress({
        actionId: action.id,
        progressPct: nextPct,
        status: nextStatus,
      });
      await fetchRoadmapData();
      addToast({
        title: 'Roadmap Progress Saved',
        message: `${action.title} updated to ${nextPct}%.`,
        type: 'success',
        duration: 2500,
      });
    } catch (err) {
      addToast({
        title: 'Update Failed',
        message: err?.message || 'Unable to persist roadmap action update.',
        type: 'error',
        duration: 3000,
      });
    }
  };

  const displayMilestones = roadmapActions.length > 0 ? roadmapActions : roadmapMilestones;

  return (
    <OrganizationLayout activeRoute="/organization/planning">
      <div className="space-y-6 pb-12">
        {/* Back and Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/organization/planning')}
            className="text-xs font-semibold text-charcoal-600 hover:text-charcoal-900 flex items-center gap-1.5 transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Back to Workforce Planning Overview</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/organization/planning/scenarios')}
              className="cursor-pointer"
            >
              <span>Scenario Library</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/organization/talent')}
              className="cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 mr-1.5" />
              <span>Explore Talent</span>
            </Button>
          </div>
        </div>

        {/* Roadmap Banner */}
        <div className="bg-surface p-6 rounded-2xl border border-surface-border shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <h1 className="text-heading font-bold text-charcoal-900 tracking-tight">
                Workforce Development & Execution Roadmap
              </h1>
            </div>
            <p className="text-xs text-charcoal-600">
              Multi-phase operational sequence aligning capability upskilling, talent acquisition, and long-range readiness for {activeScenario.name}.
            </p>
          </div>

          <div className="p-3 bg-canvas-subtle rounded-xl border border-surface-border text-center shrink-0">
            <span className="text-[10px] uppercase font-bold text-charcoal-500 block">Roadmap Span</span>
            <span className="text-sm font-black text-brand-700">36 Months Vision</span>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              {loadError}
            </span>
            <Button variant="outline" size="xs" onClick={fetchRoadmapData} className="cursor-pointer">
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry
            </Button>
          </div>
        )}

        {/* Persisted Action Progress Controls */}
        {roadmapActions.length > 0 && (
          <div className="bg-surface p-4 rounded-xl border border-surface-border shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-charcoal-900">
                Active Persisted Execution Actions ({roadmapActions.length})
              </span>
              <span className="text-[11px] text-charcoal-500">Saved in organization workspace</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {roadmapActions.map((act) => (
                <div
                  key={act.id}
                  className="p-3 rounded-lg bg-canvas-subtle border border-surface-border flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-charcoal-900 truncate">{act.title}</p>
                    <p className="text-[11px] text-charcoal-500">
                      {act.status} · {act.progressPct}% complete
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={act.progressPct >= 100}
                    onClick={() => handleIncrementProgress(act)}
                    className="cursor-pointer shrink-0"
                  >
                    <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                    {act.progressPct >= 100 ? 'Done' : '+25% Progress'}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Roadmap Milestone Timeline Component */}
        {loading ? (
          <div className="p-8 text-center rounded-2xl border border-surface-border bg-surface text-xs text-charcoal-500">
            Loading persisted workforce execution roadmap...
          </div>
        ) : (
          <WorkforceRoadmap
            milestones={displayMilestones}
            scenarioName={activeScenario.name}
          />
        )}

        {/* Scenario Assumptions */}
        <ScenarioAssumptions
          scenario={activeScenario}
          horizonMonths={horizonMonths}
        />

        {/* Methodology */}
        <PlanningMethodology />
      </div>
    </OrganizationLayout>
  );
};

export default WorkforcePlanningRoadmapPage;
