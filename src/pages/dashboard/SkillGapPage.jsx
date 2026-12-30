import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../components/onboarding/OnboardingContext';
import { calculateSkillGaps } from '../../data/skillGapData';
import api from '../../services/api';
import { adaptSkillGapAnalysis, toUiProficiency } from '../../utils/individualIntelligenceAdapter';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { SkillGapHeader } from '../../components/skill-gaps/SkillGapHeader';
import { GapOverview } from '../../components/skill-gaps/GapOverview';
import { AlignmentMeter } from '../../components/skill-gaps/AlignmentMeter';
import { PriorityGapCard } from '../../components/skill-gaps/PriorityGapCard';
import { SkillRequirementList } from '../../components/skill-gaps/SkillRequirementList';
import { SkillGapDistribution } from '../../components/skill-gaps/SkillGapDistribution';
import { GapReasonCard } from '../../components/skill-gaps/GapReasonCard';
import { SkillGapDetail } from '../../components/skill-gaps/SkillGapDetail';
import { FocusAreaCard } from '../../components/skill-gaps/FocusAreaCard';
import { GapMethodology } from '../../components/skill-gaps/GapMethodology';
import { Button } from '../../components/ui/Button';
import Drawer from '../../components/ui/Drawer';

export const SkillGapPage = () => {
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData, calculateCompleteness } = useOnboarding();

  const [roleOptions, setRoleOptions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [liveGapsAnalysis, setLiveGapsAnalysis] = useState(null);
  const [targetRole, setTargetRole] = useState(
    onboardingData?.goals?.targetRole ||
      onboardingData?.interests?.roles?.[0] ||
      'Backend Software Engineer'
  );
  const [selectedSkillForDrawer, setSelectedSkillForDrawer] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadSkillGaps = useCallback(
    async (roleIdParam = null) => {
      if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) return;
      setIsLoading(true);
      setLoadError(null);
      try {
        const [gapsRes, skillsRes, careerRes] = await Promise.allSettled([
          api.intelligence.getGaps(roleIdParam ? { roleId: roleIdParam } : {}),
          api.profile.getSkills(),
          api.intelligence.getCareer(roleIdParam),
        ]);

        const apiUserSkills =
          skillsRes.status === 'fulfilled' && Array.isArray(skillsRes.value?.data?.skills)
            ? skillsRes.value.data.skills.map((us) => ({
                skillId: us.skillId,
                name: us.skill?.name || 'Skill',
                category: us.skill?.category || 'General',
                proficiency: toUiProficiency(us.proficiency),
              }))
            : [];

        if (careerRes.status === 'fulfilled' && Array.isArray(careerRes.value?.data?.availableRoles)) {
          setRoleOptions(careerRes.value.data.availableRoles);
        }

        if (gapsRes.status === 'fulfilled' && gapsRes.value?.data) {
          const data = gapsRes.value.data;
          if (data.targetRole?.name) {
            setTargetRole(data.targetRole.name);
            setSelectedRoleId(data.targetRole.id);
          }
          if (data.gaps) {
            setLiveGapsAnalysis(adaptSkillGapAnalysis(data, apiUserSkills));
          }
        } else if (gapsRes.status === 'rejected') {
          setLoadError(gapsRes.reason?.message || 'Unable to load skill gap analysis.');
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load skill gap analysis.');
      } finally {
        setIsLoading(false);
      }
    },
    [isAuthenticated, user?.accountType]
  );

  useEffect(() => {
    loadSkillGaps(null);
  }, [loadSkillGaps]);

  const handleRoleChange = async (roleName) => {
    setTargetRole(roleName);
    const matched = roleOptions.find((r) => (r.name || r.title) === roleName);
    if (matched?.id && isAuthenticated) {
      setSelectedRoleId(matched.id);
      await loadSkillGaps(matched.id);
    }
  };

  const userSkills =
    onboardingData?.skills && onboardingData.skills.length > 0
      ? onboardingData.skills
      : [];

  const completeness = user?.profile?.completeness ?? (calculateCompleteness ? calculateCompleteness() : 40);
  const gapAnalysis = liveGapsAnalysis || calculateSkillGaps(userSkills, targetRole);

  const availableRoles =
    roleOptions.length > 0
      ? roleOptions.map((r) => r.name || r.title).filter(Boolean)
      : ['Backend Software Engineer', 'Software Engineer', 'Full Stack Developer'];

  return (
    <DashboardLayout
      activeRoute="/dashboard/skill-gaps"
      breadcrumbItems={[
        { label: 'Individual Workspace' },
        { label: 'Intelligence' },
        { label: 'Skill Gap Analysis' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={() => loadSkillGaps(selectedRoleId)} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* SECTION 1 — Page Header */}
        <section aria-label="Skill Gap Header">
          <SkillGapHeader
            targetRole={targetRole}
            onRoleChange={handleRoleChange}
            availableRoles={availableRoles}
            completeness={completeness}
          />
        </section>

        {isLoading && !liveGapsAnalysis ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-surface border border-surface-border animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* SECTION 2 — Gap Overview KPIs */}
            <section aria-label="Gap Overview Summary">
              <GapOverview
                skillsAssessed={gapAnalysis.skillsAssessedCount}
                skillsAligned={gapAnalysis.skillsAlignedCount}
                priorityGaps={gapAnalysis.priorityGapsCount}
                averageGap={gapAnalysis.averageGap}
              />
            </section>

            {/* SECTION 3 & SECTION 6 — Overall Alignment & Gap Distribution */}
            <section
              aria-label="Alignment and Distribution"
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              <div className="lg:col-span-2">
                <AlignmentMeter
                  alignmentScore={gapAnalysis.overallAlignment}
                  targetRole={targetRole}
                  alignedSkills={gapAnalysis.alignedSkills}
                  developingSkills={gapAnalysis.developingSkills}
                  priorityGaps={gapAnalysis.priorityGaps}
                  className="h-full"
                />
              </div>
              <div className="lg:col-span-1">
                <SkillGapDistribution
                  distribution={gapAnalysis.distribution}
                  totalSkills={gapAnalysis.skillsAssessedCount}
                  className="h-full"
                />
              </div>
            </section>

            {/* SECTION 4 — Prioritized Skill Gaps */}
            <section aria-label="Prioritized Skill Gaps">
              <PriorityGapCard
                priorityGaps={gapAnalysis.priorityGaps}
                onSelectSkill={(skill) => setSelectedSkillForDrawer(skill)}
              />
            </section>

            {/* SECTION 5 — Role Requirement Breakdown (Full Matrix) */}
            <section aria-label="Role Requirement Breakdown">
              <SkillRequirementList
                skills={gapAnalysis.allSkills}
                onSelectSkill={(skill) => setSelectedSkillForDrawer(skill)}
              />
            </section>

            {/* SECTION 7 & SECTION 9 — Why Gaps Matter & Recommended Focus */}
            <section
              aria-label="Why Gaps Matter and Recommended Focus"
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              <GapReasonCard
                prioritySkills={gapAnalysis.priorityGaps.slice(0, 4)}
                onSelectSkill={(skill) => setSelectedSkillForDrawer(skill)}
              />
              <FocusAreaCard focusAreas={gapAnalysis.focusAreas} />
            </section>

            {/* SECTION 10 — Methodology & Transparency */}
            <section aria-label="Intelligence Methodology">
              <GapMethodology methodology={gapAnalysis.methodology} />
            </section>
          </>
        )}
      </div>

      {/* SECTION 8 — Interactive Skill Detail Drawer */}
      <Drawer
        isOpen={Boolean(selectedSkillForDrawer)}
        onClose={() => setSelectedSkillForDrawer(null)}
        position="right"
        size="md"
        className="p-0 bg-surface overflow-y-auto"
      >
        {selectedSkillForDrawer && (
          <SkillGapDetail
            skill={selectedSkillForDrawer}
            onClose={() => setSelectedSkillForDrawer(null)}
            isDrawer={true}
          />
        )}
      </Drawer>
    </DashboardLayout>
  );
};

export default SkillGapPage;
