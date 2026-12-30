import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { GitCompare, ArrowLeft, RotateCcw, Plus, AlertCircle, RefreshCw } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { STORAGE_KEY_TALENT_COMPARE } from '../../data/talentData';
import { talentRoles, getTalentRoleById, STORAGE_KEY_SELECTED_TALENT_ROLE } from '../../data/talentRoleData';
import { TalentComparison } from '../../components/talent/TalentComparison';
import { TargetRoleSelector } from '../../components/talent/TargetRoleSelector';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { UUID_REGEX, adaptBackendCandidate, adaptBackendTalentRole } from '../../utils/organizationWorkspaceAdapter';

export const TalentComparePage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();

  const [roleOptions, setRoleOptions] = useState([]);
  const [poolCandidates, setPoolCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [selectedRoleId, setSelectedRoleId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_SELECTED_TALENT_ROLE) || talentRoles[0].id;
    } catch {
      return talentRoles[0].id;
    }
  });

  const [compareIds, setCompareIds] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TALENT_COMPARE);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const fetchComparisonData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const validIds = compareIds.filter((id) => UUID_REGEX.test(String(id || '')));
      const roleArg = UUID_REGEX.test(String(selectedRoleId || '')) ? selectedRoleId : null;

      const [rolesRes, poolRes, compareRes] = await Promise.all([
        api.organization.getRoles({ limit: 50 }).catch(() => null),
        api.organization.getTalentPool({ limit: 100 }).catch(() => null),
        validIds.length > 0
          ? api.organization.compareCandidates(validIds, roleArg).catch(() => null)
          : Promise.resolve(null),
      ]);

      const adaptedRoles = (rolesRes?.data?.roles || rolesRes?.data?.items || [])
        .map(adaptBackendTalentRole)
        .filter(Boolean);
      setRoleOptions(adaptedRoles);
      if (adaptedRoles.length > 0 && !UUID_REGEX.test(String(selectedRoleId || ''))) {
        setSelectedRoleId(adaptedRoles[0].id);
      }

      const pool = (poolRes?.data?.candidates || poolRes?.data?.items || [])
        .map(adaptBackendCandidate)
        .filter(Boolean);

      const comparedRows = (compareRes?.data?.candidates || compareRes?.data?.comparison || []).map(
        (c) => adaptBackendCandidate({ ...c, id: c.candidateId || c.id })
      );

      setPoolCandidates(comparedRows.length > 0 ? comparedRows : pool);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load candidate comparison data.');
    } finally {
      setLoading(false);
    }
  }, [compareIds, selectedRoleId]);

  useEffect(() => {
    fetchComparisonData();
  }, [fetchComparisonData]);

  const effectiveRoles = roleOptions.length > 0 ? roleOptions : talentRoles;
  const activeRole = useMemo(
    () => effectiveRoles.find((r) => r.id === selectedRoleId) || effectiveRoles[0] || getTalentRoleById(selectedRoleId),
    [effectiveRoles, selectedRoleId]
  );

  const comparedCandidates = useMemo(() => {
    return compareIds
      .map((id) => poolCandidates.find((c) => c.id === id))
      .filter(Boolean);
  }, [compareIds, poolCandidates]);

  const handleRemoveCandidate = (id) => {
    const updated = compareIds.filter((item) => item !== id);
    setCompareIds(updated);
    try {
      localStorage.setItem(STORAGE_KEY_TALENT_COMPARE, JSON.stringify(updated));
    } catch {
      // ignore
    }
    addToast({
      title: 'Candidate Removed',
      message: 'Candidate was removed from comparison.',
      type: 'info',
      duration: 2500,
    });
  };

  const handleClearAll = () => {
    setCompareIds([]);
    try {
      localStorage.setItem(STORAGE_KEY_TALENT_COMPARE, JSON.stringify([]));
    } catch {
      // ignore
    }
    addToast({
      title: 'Comparison Cleared',
      message: 'All candidates have been removed from the comparison matrix.',
      type: 'info',
      duration: 2500,
    });
  };

  return (
    <OrganizationLayout activeRoute="/organization/talent">
      <div className="space-y-6 pb-12">
        {/* Back and Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/organization/talent')}
            className="text-xs font-semibold text-charcoal-600 hover:text-charcoal-900 flex items-center gap-1.5 transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Back to Talent Discovery</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              onClick={() => navigate('/organization/talent')}
              className="cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              <span>Add Candidate</span>
            </Button>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs text-charcoal-500 hover:text-charcoal-800 font-semibold px-2.5 py-1.5 rounded-lg border border-surface-border hover:bg-canvas-subtle transition-colors cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Page Banner */}
        <div className="bg-surface p-6 rounded-2xl border border-surface-border shadow-2xs space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center">
              <GitCompare className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-heading font-bold text-charcoal-900 tracking-tight">
                Candidate Side-by-Side Comparison
              </h1>
              <p className="text-xs text-charcoal-600">
                Compare multi-dimensional candidate alignments against {activeRole.title} requirements.
              </p>
            </div>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              {loadError}
            </span>
            <Button variant="outline" size="xs" onClick={fetchComparisonData} className="cursor-pointer">
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry
            </Button>
          </div>
        )}

        {/* Target Role Selector */}
        <TargetRoleSelector
          selectedRoleId={activeRole?.id}
          roles={effectiveRoles}
          onSelectRole={setSelectedRoleId}
        />

        {/* Comparison Component */}
        {loading ? (
          <div className="p-10 text-center rounded-2xl border border-surface-border bg-surface text-xs text-charcoal-500">
            Loading candidate comparison matrix...
          </div>
        ) : (
          <TalentComparison
            candidates={comparedCandidates}
            role={activeRole}
            onRemoveCandidate={handleRemoveCandidate}
          />
        )}
      </div>
    </OrganizationLayout>
  );
};

export default TalentComparePage;
