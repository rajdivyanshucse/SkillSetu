import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Search,
  Filter,
  ArrowUpRight,
  Plus,
  Trash2,
  Building2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import api from '../../services/api';
import { adaptBackendWorkforceSkills } from '../../utils/organizationWorkspaceAdapter';
import { mockOrganizationProfile } from '../../data/organizationData';
import {
  calculateCoverageStatus,
  calculateSkillGap,
  calculateWorkforceMetrics,
} from '../../utils/workforceIntelligence';
import { SkillDetailDrawer } from '../../components/workforce/SkillDetailDrawer';
import { WorkforceEmptyState } from '../../components/workforce/WorkforceEmptyState';
import { Button } from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { useToast } from '../../components/ui/Toast';

export const WorkforceOverviewPage = () => {
  const { user, isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const { data: onboardingData } = useOrganizationOnboarding();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedCoverageTier, setSelectedCoverageTier] = useState('All');
  const [selectedSkill, setSelectedSkill] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [liveSkills, setLiveSkills] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [catalogSkills, setCatalogSkills] = useState([]);
  const [orgName, setOrgName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [isMutating, setIsMutating] = useState(false);

  // Add department / skill inputs
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptHeadcount, setNewDeptHeadcount] = useState('10');
  const [newSkillId, setNewSkillId] = useState('');
  const [newCoverage, setNewCoverage] = useState('65');

  const loadWorkforce = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [wfRes, deptRes, profRes, catRes] = await Promise.allSettled([
        api.organization.getWorkforce({ limit: 100 }),
        api.organization.getDepartments({ limit: 100 }),
        api.organization.getProfile(),
        api.skills.list({ limit: 100 }),
      ]);

      if (wfRes.status === 'fulfilled' && Array.isArray(wfRes.value?.data?.skills)) {
        setLiveSkills(adaptBackendWorkforceSkills(wfRes.value.data.skills));
      } else if (wfRes.status === 'rejected') {
        setLoadError(wfRes.reason?.message || 'Unable to load workforce skills.');
      }

      if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value?.data?.departments)) {
        setDepartments(deptRes.value.data.departments);
      }

      if (profRes.status === 'fulfilled' && profRes.value?.data?.profile?.name) {
        setOrgName(profRes.value.data.profile.name);
      }

      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value?.data?.skills)) {
        setCatalogSkills(catRes.value.data.skills);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load workforce data.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadWorkforce();
  }, [loadWorkforce]);

  const effectiveOrgData = useMemo(() => {
    if (liveSkills !== null) {
      return {
        company: { name: orgName || onboardingData.company?.name || 'Organization' },
        workforce: {
          totalEmployees: departments.reduce((s, d) => s + Number(d.headcount || 0), 0),
        },
        currentSkills: liveSkills,
        futureSkills: onboardingData.futureSkills || [],
      };
    }
    return {
      ...mockOrganizationProfile,
      ...onboardingData,
      company: {
        ...mockOrganizationProfile.company,
        ...(onboardingData.company || {}),
      },
      currentSkills:
        onboardingData.skills?.length > 0
          ? onboardingData.skills
          : mockOrganizationProfile.currentSkills,
    };
  }, [departments, liveSkills, onboardingData, orgName]);

  const metrics = calculateWorkforceMetrics(effectiveOrgData);

  const categories = [
    'All',
    'Programming',
    'Backend',
    'Frontend',
    'Database',
    'Cloud',
    'DevOps',
    'Data',
    'AI/ML',
    'Management',
    'Business',
  ];

  const enrichedSkills = useMemo(() => {
    return (effectiveOrgData.currentSkills || []).map((skillItem) => {
      const name = typeof skillItem === 'string' ? skillItem : skillItem.name;
      const coverage = typeof skillItem === 'object' ? (skillItem.coverage || skillItem.percentage || 0) : 0;
      const level = typeof skillItem === 'object' ? (skillItem.level || 'Intermediate') : 'Intermediate';
      const category = typeof skillItem === 'object' ? (skillItem.category || 'General') : 'General';

      const statusInfo = calculateCoverageStatus(coverage);
      const gapInfo = calculateSkillGap(name, coverage);

      return {
        id: skillItem.id,
        skillId: skillItem.skillId,
        name,
        coverage,
        level,
        category,
        statusInfo,
        gapInfo,
      };
    });
  }, [effectiveOrgData.currentSkills]);

  const filteredSkills = useMemo(() => {
    return enrichedSkills.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === 'All' ||
        item.category.toLowerCase().includes(selectedCategory.toLowerCase());

      let matchesTier = true;
      if (selectedCoverageTier === 'strong') matchesTier = item.coverage >= 75;
      else if (selectedCoverageTier === 'moderate') matchesTier = item.coverage >= 50 && item.coverage < 75;
      else if (selectedCoverageTier === 'developing') matchesTier = item.coverage >= 25 && item.coverage < 50;
      else if (selectedCoverageTier === 'limited') matchesTier = item.coverage < 25;

      return matchesSearch && matchesCategory && matchesTier;
    });
  }, [enrichedSkills, searchQuery, selectedCategory, selectedCoverageTier]);

  const handleAddDepartment = async (e) => {
    e.preventDefault();
    if (!newDeptName.trim() || isMutating) return;
    setIsMutating(true);
    try {
      await api.organization.createDepartment({
        name: newDeptName.trim(),
        headcount: Math.max(0, parseInt(newDeptHeadcount, 10) || 0),
      });
      setNewDeptName('');
      await loadWorkforce();
      addToast({ title: 'Department Added', message: 'Department saved to organization.', type: 'success' });
    } catch (err) {
      addToast({ title: 'Add Department Failed', message: err.message || 'Editor/Admin permission required.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteDepartment = async (deptId, name) => {
    if (isMutating) return;
    setIsMutating(true);
    try {
      await api.organization.deleteDepartment(deptId);
      await loadWorkforce();
      addToast({ title: 'Department Deleted', message: `${name} removed cleanly.`, type: 'info' });
    } catch (err) {
      addToast({ title: 'Delete Failed', message: err.message || 'Admin permission required.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleAddWorkforceSkill = async () => {
    if (!newSkillId || isMutating) return;
    setIsMutating(true);
    try {
      await api.organization.addWorkforceSkill({
        skillId: newSkillId,
        currentCapability: Math.min(100, Math.max(0, Number(newCoverage) || 50)),
        targetCapability: 80,
      });
      setNewSkillId('');
      await loadWorkforce();
      addToast({ title: 'Workforce Skill Added', message: 'Skill added to organization inventory.', type: 'success' });
    } catch (err) {
      addToast({ title: 'Add Skill Failed', message: err.message || 'Editor/Admin permission required.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteWorkforceSkill = async (e, item) => {
    e.stopPropagation();
    const targetId = item.skillId || item.id;
    if (!targetId || isMutating) return;
    setIsMutating(true);
    try {
      await api.organization.deleteWorkforceSkill(targetId);
      await loadWorkforce();
      addToast({ title: 'Workforce Skill Removed', message: `${item.name} removed from inventory.`, type: 'info' });
    } catch (err) {
      addToast({ title: 'Remove Failed', message: err.message || 'Editor/Admin permission required.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const addableCatalogSkills = catalogSkills.filter(
    (cs) => !enrichedSkills.some((es) => es.skillId === cs.id || es.name.toLowerCase() === cs.name.toLowerCase())
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedCoverageTier('All');
  };

  return (
    <OrganizationLayout activeRoute="/organization/workforce">
      <div className="space-y-6 pb-12">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadWorkforce} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="bg-surface p-6 rounded-lg border border-surface-border shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-body-xs font-bold uppercase tracking-wider text-brand-700 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-xs">
                Workforce Inventory
              </span>
              <span className="text-body-xs text-charcoal-400">
                {effectiveOrgData.company?.name}
              </span>
            </div>
            <h1 className="text-heading font-bold text-charcoal-900 tracking-tight">
              Workforce Skills & Capability Matrix
            </h1>
            <p className="text-body-sm text-charcoal-600 mt-1">
              Manage organizational departments, tracked competencies, and capability coverage distribution.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="p-3 bg-canvas-subtle rounded-md border border-surface-border text-center">
              <span className="text-caption text-charcoal-500 block">Departments</span>
              <span className="text-body font-mono font-bold text-charcoal-900">{departments.length}</span>
            </div>
            <div className="p-3 bg-canvas-subtle rounded-md border border-surface-border text-center">
              <span className="text-caption text-charcoal-500 block">Total Skills</span>
              <span className="text-body font-mono font-bold text-charcoal-900">{enrichedSkills.length}</span>
            </div>
            <div className="p-3 bg-canvas-subtle rounded-md border border-surface-border text-center">
              <span className="text-caption text-charcoal-500 block">Avg Coverage</span>
              <span className="text-body font-mono font-bold text-brand-700">{metrics.avgCoverage}%</span>
            </div>
          </div>
        </div>

        {/* Persisted Departments Structure */}
        {isAuthenticated && api.getToken() && (
          <Card className="p-4 bg-surface border-surface-border space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-charcoal-900 uppercase tracking-wider">
                <Building2 className="w-4 h-4 text-brand-600" />
                <span>Organizational Departments ({departments.length})</span>
              </div>
              <form onSubmit={handleAddDepartment} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Department name..."
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  className="px-2.5 py-1 text-xs bg-canvas rounded border border-surface-border"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Headcount"
                  value={newDeptHeadcount}
                  onChange={(e) => setNewDeptHeadcount(e.target.value)}
                  className="w-20 px-2 py-1 text-xs bg-canvas rounded border border-surface-border"
                />
                <Button type="submit" size="xs" variant="primary" disabled={isMutating || !newDeptName.trim()} leftIcon={<Plus className="w-3 h-3" />}>
                  Add Dept
                </Button>
              </form>
            </div>

            {departments.length === 0 ? (
              <div className="text-xs text-charcoal-500 italic">No departments configured yet. Add departments above to structure your workforce.</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {departments.map((d) => (
                  <div key={d.id} className="px-3 py-1.5 rounded-md bg-canvas-subtle border border-surface-border flex items-center gap-2 text-xs">
                    <span className="font-semibold text-charcoal-900">{d.name}</span>
                    <span className="text-charcoal-500 font-mono">({d.headcount})</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteDepartment(d.id, d.name)}
                      className="text-charcoal-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Delete ${d.name}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* Filter and Search Bar */}
        <div className="bg-surface p-4 rounded-lg border border-surface-border shadow-xs space-y-3">
          {isAuthenticated && addableCatalogSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-surface-border/70">
              <select
                value={newSkillId}
                onChange={(e) => setNewSkillId(e.target.value)}
                disabled={isMutating}
                className="text-xs px-2.5 py-1.5 rounded bg-canvas-subtle border border-surface-border flex-1 min-w-[180px]"
              >
                <option value="">Add skill from SkillSetu taxonomy...</option>
                {addableCatalogSkills.map((cs) => (
                  <option key={cs.id} value={cs.id}>{cs.name} ({cs.category})</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                max="100"
                value={newCoverage}
                onChange={(e) => setNewCoverage(e.target.value)}
                className="w-20 text-xs px-2 py-1.5 rounded bg-canvas-subtle border border-surface-border"
                title="Current Capability %"
              />
              <Button size="xs" variant="primary" disabled={!newSkillId || isMutating} onClick={handleAddWorkforceSkill} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Add Skill
              </Button>
            </div>
          )}

          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search skills, categories, frameworks..."
                className="w-full pl-9 pr-4 py-2 text-body-sm bg-canvas rounded-md border border-surface-border text-charcoal-900 placeholder:text-charcoal-400 focus:outline-hidden focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-all"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-body-xs text-charcoal-500 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                Coverage:
              </span>
              <select
                value={selectedCoverageTier}
                onChange={(e) => setSelectedCoverageTier(e.target.value)}
                className="text-body-xs bg-canvas px-3 py-2 rounded-md border border-surface-border text-charcoal-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-brand-500"
              >
                <option value="All">All Coverage Levels</option>
                <option value="strong">Strong (75%+)</option>
                <option value="moderate">Moderate (50–74%)</option>
                <option value="developing">Developing (25–49%)</option>
                <option value="limited">Limited (0–24%)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-body-xs scrollbar-none">
            <span className="text-caption text-charcoal-400 uppercase tracking-wider mr-1">Category:</span>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-canvas-subtle text-charcoal-700 hover:bg-canvas-muted border border-surface-border'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {isLoading && liveSkills === null ? (
          <div className="h-44 rounded-lg bg-surface border border-surface-border animate-pulse" />
        ) : filteredSkills.length === 0 ? (
          <WorkforceEmptyState onReset={handleResetFilters} />
        ) : (
          <div className="bg-surface rounded-lg border border-surface-border shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-xs border-collapse">
                <thead>
                  <tr className="border-b border-surface-border bg-canvas-subtle/60 text-charcoal-600 font-semibold text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-4">Skill / Competency</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Capability Level</th>
                    <th className="py-3 px-4">Workforce Coverage</th>
                    <th className="py-3 px-4">Coverage Status</th>
                    <th className="py-3 px-4">Target Benchmark</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/70">
                  {filteredSkills.map((item) => (
                    <tr
                      key={item.id || item.name}
                      onClick={() => {
                        setSelectedSkill(item.name);
                        setDrawerOpen(true);
                      }}
                      className="hover:bg-canvas-subtle/80 transition-colors group cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-md bg-canvas text-charcoal-800 border border-surface-border flex items-center justify-center font-bold text-[11px]">
                            {item.name.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-bold text-charcoal-900 group-hover:text-brand-600 transition-colors text-body-sm">
                            {item.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-charcoal-600">
                        <span className="px-2 py-0.5 rounded-xs bg-canvas-subtle border border-surface-border text-[11px] font-medium">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-charcoal-700">{item.level}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 max-w-[140px]">
                          <span className="font-mono font-bold text-charcoal-900 w-9">{item.coverage}%</span>
                          <div className="flex-1 h-2 bg-canvas-muted rounded-full overflow-hidden">
                            <div className={`h-full ${item.statusInfo.barColor}`} style={{ width: `${item.coverage}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-xs border ${item.statusInfo.badgeClass}`}>
                          {item.statusInfo.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-charcoal-700">{item.gapInfo.targetCoverage}%</span>
                          {item.gapInfo.gapPoints > 0 && (
                            <span className="text-[10px] font-bold text-warning-700">(-{item.gapInfo.gapPoints}%)</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {item.skillId && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteWorkforceSkill(e, item)}
                              className="p-1 text-charcoal-400 hover:text-rose-600 cursor-pointer"
                              aria-label={`Remove ${item.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span className="text-brand-600 group-hover:text-brand-700 font-semibold inline-flex items-center gap-1 text-body-xs">
                            <span>Deep-Dive</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-surface-border bg-canvas-subtle/40 flex items-center justify-between text-body-xs text-charcoal-500">
              <span>Showing {filteredSkills.length} of {enrichedSkills.length} competencies</span>
              <span className="text-[11px] text-charcoal-400">
                Click any row to open full capability diagnostics
              </span>
            </div>
          </div>
        )}
      </div>

      <SkillDetailDrawer
        skillName={selectedSkill}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        orgData={effectiveOrgData}
      />
    </OrganizationLayout>
  );
};

export default WorkforceOverviewPage;
