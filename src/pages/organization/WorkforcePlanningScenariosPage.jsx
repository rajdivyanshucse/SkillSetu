import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ArrowLeft, Sliders, RefreshCw, AlertCircle } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { defaultPlanningScenarios, getPlanningScenarioById, STORAGE_KEY_WORKFORCE_PLANNING } from '../../data/workforcePlanningData';
import { ScenarioCard } from '../../components/workforce-planning/ScenarioCard';
import { ScenarioComparison } from '../../components/workforce-planning/ScenarioComparison';
import { ScenarioConfigurator } from '../../components/workforce-planning/ScenarioConfigurator';
import { ScenarioAssumptions } from '../../components/workforce-planning/ScenarioAssumptions';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { UUID_REGEX, adaptBackendScenario } from '../../utils/organizationWorkspaceAdapter';

const horizonToEnum = (months) => {
  if (Number(months) <= 6) return 'MONTHS_6';
  if (Number(months) <= 12) return 'MONTHS_12';
  if (Number(months) >= 36) return 'MONTHS_36';
  return 'MONTHS_24';
};

export const WorkforcePlanningScenariosPage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();

  const [backendScenarios, setBackendScenarios] = useState([]);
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
  const [configuratorOpen, setConfiguratorOpen] = useState(false);

  const fetchScenarios = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.organization.getScenarios({ limit: 50 });
      const rows = (res?.data?.scenarios || res?.data?.items || [])
        .map(adaptBackendScenario)
        .filter(Boolean);
      setBackendScenarios(rows);
      if (rows.length > 0) {
        const active = rows.find((r) => r.status === 'ACTIVE') || rows[0];
        setActiveScenarioId(active.id);
      }
    } catch (err) {
      setLoadError(err?.message || 'Unable to load persisted planning scenarios.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScenarios();
  }, [fetchScenarios]);

  const scenarioOptions = useMemo(
    () => (backendScenarios.length > 0 ? backendScenarios : defaultPlanningScenarios),
    [backendScenarios]
  );

  const activeScenario = useMemo(() => {
    const found = scenarioOptions.find((s) => s.id === activeScenarioId) || scenarioOptions[0];
    if (found) {
      const custom = storedConfig?.customScenarios?.[found.id];
      return custom ? { ...found, ...custom } : found;
    }
    return getPlanningScenarioById(activeScenarioId);
  }, [activeScenarioId, scenarioOptions, storedConfig]);

  const handleSelectScenario = async (id) => {
    setActiveScenarioId(id);
    if (UUID_REGEX.test(id)) {
      try {
        await api.organization.updateScenario(id, { status: 'ACTIVE' });
        await fetchScenarios();
      } catch (err) {
        addToast({
          title: 'Activation Notice',
          message: err?.message || 'Selected locally.',
          type: 'warning',
          duration: 3000,
        });
      }
    }
    const updated = { ...(storedConfig || {}), activeScenarioId: id };
    try {
      localStorage.setItem(STORAGE_KEY_WORKFORCE_PLANNING, JSON.stringify(updated));
    } catch {
      // ignore
    }
    setStoredConfig(updated);
    const target = scenarioOptions.find((s) => s.id === id) || getPlanningScenarioById(id);
    addToast({
      title: 'Planning Scenario Activated',
      message: `${target.name} is now the active planning scenario.`,
      type: 'success',
      duration: 3000,
    });
  };

  const handleSaveConfiguration = async (customizedScenario) => {
    const months = customizedScenario.horizonMonths || 24;
    const growthPct = Math.round((customizedScenario.growthRate || 0.15) * 100);
    const demandPct = Math.round(((customizedScenario.skillDemandMultiplier || 1.2) - 1) * 100);

    try {
      const payload = {
        name: customizedScenario.name || 'Custom Planning Scenario',
        description: customizedScenario.description || 'Calibrated organizational scenario',
        planningHorizon: horizonToEnum(months),
        workforceGrowthPct: growthPct,
        skillDemandChangePct: demandPct,
        targetTimeline: `${months} Months`,
      };
      if (UUID_REGEX.test(customizedScenario.id)) {
        await api.organization.updateScenario(customizedScenario.id, payload);
      } else {
        const res = await api.organization.createScenario(payload);
        if (res?.data?.id) {
          setActiveScenarioId(res.data.id);
        }
      }
      await fetchScenarios();
    } catch (err) {
      addToast({
        title: 'Scenario Sync Error',
        message: err?.message || 'Failed to save scenario to backend.',
        type: 'warning',
        duration: 3500,
      });
    }

    const updated = {
      ...(storedConfig || {}),
      activeScenarioId: customizedScenario.id,
      customScenarios: {
        ...(storedConfig?.customScenarios || {}),
        [customizedScenario.id]: customizedScenario,
      },
    };
    try {
      localStorage.setItem(STORAGE_KEY_WORKFORCE_PLANNING, JSON.stringify(updated));
    } catch {
      // ignore
    }
    setStoredConfig(updated);
  };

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

          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfiguratorOpen(true)}
            className="cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 mr-1.5 text-brand-600" />
            <span>Calibrate Scenario Parameters</span>
          </Button>
        </div>

        {/* Banner */}
        <div className="bg-surface p-6 rounded-2xl border border-surface-border shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center">
                <Sliders className="w-4 h-4" />
              </div>
              <h1 className="text-heading font-bold text-charcoal-900 tracking-tight">
                Workforce Planning Scenario Library
              </h1>
            </div>
            <p className="text-xs text-charcoal-600">
              Select or calibrate strategic planning scenarios to evaluate capability demand and capacity gap implications.
            </p>
          </div>

          <div className="p-3 bg-canvas-subtle rounded-xl border border-surface-border text-center shrink-0">
            <span className="text-[10px] uppercase font-bold text-charcoal-500 block">Active Scenario</span>
            <span className="text-sm font-black text-brand-700">{activeScenario.name}</span>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              {loadError}
            </span>
            <Button variant="outline" size="xs" onClick={fetchScenarios} className="cursor-pointer">
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry
            </Button>
          </div>
        )}

        {/* Scenario Cards Grid */}
        {loading ? (
          <div className="p-8 text-center rounded-2xl border border-surface-border bg-surface text-xs text-charcoal-500">
            Loading organization planning scenarios...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {scenarioOptions.map((sc) => (
              <ScenarioCard
                key={sc.id}
                scenario={sc}
                isSelected={sc.id === activeScenario.id}
                onSelect={handleSelectScenario}
              />
            ))}
          </div>
        )}

        {/* Scenario Side-by-Side Comparison */}
        <ScenarioComparison
          scenarios={scenarioOptions}
          activeScenarioId={activeScenario.id}
          onSelectScenario={handleSelectScenario}
        />

        {/* Configured Assumptions */}
        <ScenarioAssumptions
          scenario={activeScenario}
          horizonMonths={activeScenario.horizonMonths || 24}
        />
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

export default WorkforcePlanningScenariosPage;
