import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers,
  ArrowRight,
  Search,
  Plus,
  Trash2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../components/onboarding/OnboardingContext';
import { getMergedDashboardData } from '../../data/dashboardData';
import api from '../../services/api';
import { toUiProficiency } from '../../utils/individualIntelligenceAdapter';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { SkillGapRemediationGraph } from '../../components/skill-gaps/SkillGapRemediationGraph';

const PROFICIENCY_LEVELS = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
  { value: 'EXPERT', label: 'Expert' },
];

export const SkillIntelligencePage = () => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { data: onboardingData, calculateCompleteness } = useOnboarding();

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [liveSkills, setLiveSkills] = useState(null);
  const [skillTelemetry, setSkillTelemetry] = useState(null);
  const [catalogSkills, setCatalogSkills] = useState([]);
  const [newSkillId, setNewSkillId] = useState('');
  const [newProficiency, setNewProficiency] = useState('INTERMEDIATE');
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadSkillsData = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [userSkillsRes, intelRes, catalogRes] = await Promise.allSettled([
        api.profile.getSkills(),
        api.intelligence.getSkills(),
        api.skills.list({ limit: 100 }),
      ]);

      if (userSkillsRes.status === 'fulfilled' && Array.isArray(userSkillsRes.value?.data?.skills)) {
        setLiveSkills(
          userSkillsRes.value.data.skills.map((us) => ({
            userSkillId: us.id,
            skillId: us.skillId,
            name: us.skill?.name || 'Skill',
            category: us.skill?.category || 'General',
            proficiencyEnum: us.proficiency,
            proficiency: toUiProficiency(us.proficiency),
          }))
        );
      } else if (userSkillsRes.status === 'rejected') {
        setLoadError(userSkillsRes.reason?.message || 'Unable to load skills.');
      }

      if (intelRes.status === 'fulfilled' && intelRes.value?.data) {
        setSkillTelemetry(intelRes.value.data);
      }

      if (catalogRes.status === 'fulfilled' && Array.isArray(catalogRes.value?.data?.skills)) {
        setCatalogSkills(catalogRes.value.data.skills);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load skill intelligence.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadSkillsData();
  }, [loadSkillsData]);

  const completeness = calculateCompleteness ? calculateCompleteness() : 40;
  const dashboardData = getMergedDashboardData(onboardingData, completeness, user);

  const allSkills = liveSkills !== null ? liveSkills : (dashboardData.skills || []);

  const distribution = {
    Expert: allSkills.filter((s) => s.proficiency === 'Expert').length,
    Advanced: allSkills.filter((s) => s.proficiency === 'Advanced').length,
    Intermediate: allSkills.filter((s) => s.proficiency === 'Intermediate').length,
    Beginner: allSkills.filter((s) => s.proficiency === 'Beginner').length,
  };

  const categories = ['All', ...new Set(allSkills.map((s) => s.category).filter(Boolean))];

  const filteredSkills = allSkills.filter((s) => {
    const matchCategory = selectedCategory === 'All' || s.category === selectedCategory;
    const matchSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const addableCatalogSkills = catalogSkills.filter(
    (cs) => !allSkills.some((us) => us.skillId === cs.id || us.name.toLowerCase() === cs.name.toLowerCase())
  );

  const handleAddSkill = async () => {
    if (!newSkillId || isMutating) return;
    setIsMutating(true);
    try {
      await api.profile.addSkill({ skillId: newSkillId, proficiency: newProficiency });
      setNewSkillId('');
      await Promise.all([loadSkillsData(), refreshUser()]);
      addToast({ title: 'Skill Added', message: 'Skill saved to your SkillSetu profile.', type: 'success' });
    } catch (err) {
      addToast({ title: 'Add Skill Failed', message: err.message || 'Could not add skill.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleUpdateProficiency = async (skill, proficiencyEnum) => {
    const targetSkillId = skill.skillId || skill.userSkillId;
    if (!targetSkillId || isMutating) return;
    setIsMutating(true);
    try {
      await api.profile.updateSkill(targetSkillId, { proficiency: proficiencyEnum });
      await Promise.all([loadSkillsData(), refreshUser()]);
      addToast({
        title: 'Proficiency Updated',
        message: `${skill.name} set to ${toUiProficiency(proficiencyEnum)}.`,
        type: 'success',
      });
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message || 'Could not update skill.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleRemoveSkill = async (skill) => {
    const targetSkillId = skill.skillId || skill.userSkillId;
    if (!targetSkillId || isMutating) return;
    setIsMutating(true);
    try {
      await api.profile.removeSkill(targetSkillId);
      await Promise.all([loadSkillsData(), refreshUser()]);
      addToast({ title: 'Skill Removed', message: `${skill.name} removed from your profile.`, type: 'info' });
    } catch (err) {
      addToast({ title: 'Remove Failed', message: err.message || 'Could not remove skill.', type: 'error' });
    } finally {
      setIsMutating(false);
    }
  };

  const coveragePct = skillTelemetry?.coverage?.coveragePercentage ?? dashboardData.skillCoverage.overallPercentage;
  const targetRoleName = skillTelemetry?.coverage?.targetRole?.name || dashboardData.profile?.targetRole || 'Backend Software Engineer';
  const missingSkillNames = (skillTelemetry?.coverage?.missingSkills || []).slice(0, 3).map((s) => s.name).join(', ');
  const topStrengthNames = (skillTelemetry?.coverage?.matchedSkills || allSkills).slice(0, 3).map((s) => s.name).join(', ');

  return (
    <DashboardLayout
      activeRoute="/dashboard/skill-intelligence"
      breadcrumbItems={[
        { label: 'Individual Workspace' },
        { label: 'Intelligence' },
        { label: 'Skill Intelligence' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadSkillsData} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Page Header */}
        <div className="bg-surface border border-surface-border rounded-xl p-5 sm:p-6 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-700 bg-brand-50 px-2 py-0.5 rounded-xs border border-brand-200/60">
              <Layers className="w-3.5 h-3.5 text-brand-600" />
              <span>Competency Telemetry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900 tracking-tight">
              Skill Intelligence
            </h1>
            <p className="text-body-sm text-charcoal-600 max-w-xl">
              Understand the strengths and development areas in your current skill profile.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              size="md"
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate('/dashboard/skill-gaps')}
            >
              Explore Skill Gaps
            </Button>
          </div>
        </div>

        {/* Highlight Intelligence Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500">
              Skill Coverage
            </span>
            <div className="my-2">
              <span className="text-2xl font-bold text-charcoal-900">{coveragePct}%</span>
              <p className="text-xs text-charcoal-500 mt-1">
                Against {targetRoleName} benchmark
              </p>
            </div>
            <div className="pt-2 border-t border-surface-border text-xs text-charcoal-600">
              {allSkills.length} active declared skills
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500">
              Strongest Category
            </span>
            <div className="my-2">
              <span className="text-2xl font-bold text-brand-800">
                {allSkills[0]?.category || dashboardData.skillCoverage.strongestCategory || 'Engineering'}
              </span>
              <p className="text-xs text-charcoal-500 mt-1">
                Deepest declared competency
              </p>
            </div>
            <div className="pt-2 border-t border-surface-border text-xs text-charcoal-600">
              Matched: {topStrengthNames || 'Add skills to analyze'}
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500">
              Development Area
            </span>
            <div className="my-2">
              <span className="text-2xl font-bold text-amber-800">
                {skillTelemetry?.coverage?.missingSkills?.[0]?.category || dashboardData.skillCoverage.developmentCategory || 'Focus'}
              </span>
              <p className="text-xs text-charcoal-500 mt-1">
                High-priority focus area
              </p>
            </div>
            <div className="pt-2 border-t border-surface-border text-xs text-amber-700 font-semibold">
              Gaps: {missingSkillNames || 'None identified'}
            </div>
          </Card>
        </div>

        {/* Proficiency Distribution & Category Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Proficiency Distribution */}
          <Card className="p-5 flex flex-col justify-between lg:col-span-1">
            <CardHeader className="p-0 pb-3">
              <CardTitle>Proficiency Distribution</CardTitle>
              <CardDescription>
                Breakdown of {allSkills.length} self-rated competencies.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-0 space-y-3 pt-2">
              {[
                { level: 'Expert', count: distribution.Expert, color: 'bg-brand-700' },
                { level: 'Advanced', count: distribution.Advanced, color: 'bg-brand-500' },
                { level: 'Intermediate', count: distribution.Intermediate, color: 'bg-brand-400' },
                { level: 'Beginner', count: distribution.Beginner, color: 'bg-amber-500' },
              ].map((item) => (
                <div key={item.level} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-charcoal-900">{item.level}</span>
                    <span className="text-charcoal-600 font-bold">{item.count} skills</span>
                  </div>
                  <div className="w-full h-2 bg-canvas-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color} rounded-full`}
                      style={{
                        width: `${allSkills.length > 0 ? (item.count / allSkills.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>

            <div className="pt-3 mt-4 border-t border-surface-border text-[11px] text-charcoal-500">
              Update proficiency directly in your skill inventory.
            </div>
          </Card>

          {/* Competency Inventory Detail Table / Grid */}
          <Card className="p-5 lg:col-span-2 flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border">
                <div>
                  <CardTitle>Skill Inventory</CardTitle>
                  <CardDescription>
                    Manage persisted skills and proficiency levels mapped to your profile.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-charcoal-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter skills..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-2.5 py-1 text-xs rounded-sm bg-canvas-subtle border border-surface-border focus:outline-none focus:border-brand-500 w-32 sm:w-40"
                    />
                  </div>
                </div>
              </div>

              {/* Add Skill Inline Bar (authenticated catalog CRUD) */}
              {isAuthenticated && addableCatalogSkills.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 py-3 border-b border-surface-border/60">
                  <select
                    value={newSkillId}
                    onChange={(e) => setNewSkillId(e.target.value)}
                    disabled={isMutating}
                    className="text-xs px-2.5 py-1.5 rounded-sm bg-canvas-subtle border border-surface-border text-charcoal-800 flex-1 min-w-[160px]"
                  >
                    <option value="">Select skill from catalog...</option>
                    {addableCatalogSkills.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name} ({cs.category})
                      </option>
                    ))}
                  </select>
                  <select
                    value={newProficiency}
                    onChange={(e) => setNewProficiency(e.target.value)}
                    disabled={isMutating}
                    className="text-xs px-2 py-1.5 rounded-sm bg-canvas-subtle border border-surface-border text-charcoal-800"
                  >
                    {PROFICIENCY_LEVELS.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                  <Button
                    variant="primary"
                    size="xs"
                    disabled={!newSkillId || isMutating}
                    onClick={handleAddSkill}
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Add Skill
                  </Button>
                </div>
              )}

              {/* Category Pills */}
              <div className="flex flex-wrap gap-1.5 py-3">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`
                      px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors cursor-pointer
                      ${
                        selectedCategory === cat
                          ? 'bg-brand-500 text-white shadow-xs'
                          : 'bg-canvas-subtle text-charcoal-700 hover:bg-canvas-muted border border-surface-border'
                      }
                    `}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Skills Grid */}
              {isLoading && liveSkills === null ? (
                <div className="h-32 rounded-lg bg-canvas-subtle animate-pulse" />
              ) : filteredSkills.length === 0 ? (
                <div className="p-6 text-center rounded-lg bg-canvas-subtle border border-dashed border-surface-border text-xs text-charcoal-500">
                  No skills mapped yet. Add a skill above or calibrate your profile in onboarding.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 max-h-80 overflow-y-auto">
                  {filteredSkills.map((s) => (
                    <div
                      key={s.userSkillId || s.name}
                      className="p-3 rounded-md bg-canvas-subtle/70 border border-surface-border flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-charcoal-900 truncate">{s.name}</div>
                        <div className="text-[10px] text-charcoal-400">{s.category || 'General'}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {s.userSkillId ? (
                          <>
                            <select
                              aria-label={`Proficiency for ${s.name}`}
                              value={s.proficiencyEnum || 'INTERMEDIATE'}
                              disabled={isMutating}
                              onChange={(e) => handleUpdateProficiency(s, e.target.value)}
                              className="text-[10px] px-1.5 py-0.5 rounded-xs bg-surface border border-surface-border text-charcoal-800 font-semibold"
                            >
                              {PROFICIENCY_LEVELS.map((lvl) => (
                                <option key={lvl.value} value={lvl.value}>{lvl.label}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              aria-label={`Remove ${s.name}`}
                              disabled={isMutating}
                              onClick={() => handleRemoveSkill(s)}
                              className="p-1 text-charcoal-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-xs font-semibold bg-canvas-muted text-charcoal-800 border border-surface-border">
                            {s.proficiency}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-surface-border flex items-center justify-between text-xs text-charcoal-500">
              <span>Showing {filteredSkills.length} of {allSkills.length} competencies</span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => navigate('/onboarding/skills')}
              >
                Onboarding Editor
              </Button>
            </div>
          </Card>
        </div>

        {/* Real Skill Gap Remediation & Prerequisite Graph */}
        <SkillGapRemediationGraph
          userSkills={allSkills}
          initialTargetRole={targetRoleName}
        />
      </div>
    </DashboardLayout>
  );
};

export default SkillIntelligencePage;
