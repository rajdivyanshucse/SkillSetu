import { getMergedDashboardData } from '../data/dashboardData';

const PROFICIENCY_TO_UI = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

const PROFICIENCY_TO_NUMERIC = {
  NONE: 0,
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  EXPERT: 4,
};

export const toUiProficiency = (val) =>
  PROFICIENCY_TO_UI[String(val || '').toUpperCase()] || 'Intermediate';

/**
 * Adapts GET /api/v1/dashboard/individual + GET /api/v1/profile + GET /api/v1/recommendations
 * into the shape consumed by DashboardHomePage and individual dashboard cards.
 */
export const adaptIndividualDashboard = ({
  apiDashboard,
  apiProfile,
  apiRecommendations,
  onboardingData,
  authUser,
}) => {
  const baseline = getMergedDashboardData(
    onboardingData,
    apiProfile?.completeness ?? apiDashboard?.profile?.completeness ?? 40,
    authUser
  );

  if (!apiDashboard && !apiProfile) {
    return baseline;
  }

  const profileData = apiProfile || apiDashboard?.profile || {};
  const targetRoleTitle =
    profileData.targetRole?.name ||
    profileData.targetRole?.title ||
    apiDashboard?.skillCoverage?.targetRole?.name ||
    apiDashboard?.skillCoverage?.targetRole?.title ||
    apiDashboard?.profile?.targetRole?.name ||
    apiDashboard?.profile?.targetRole?.title ||
    baseline.profile.targetRole ||
    'Select Target Role';

  const mappedSkills = Array.isArray(apiProfile?.skills)
    ? apiProfile.skills.map((us) => ({
        userSkillId: us.id,
        skillId: us.skillId,
        name: us.skill?.name || 'Skill',
        category: us.skill?.category || 'General',
        proficiency: toUiProficiency(us.proficiency),
        verified: Boolean(us.verified),
        evidenceCount: us.evidenceCount || 0,
      }))
    : baseline.skills;

  const coveragePct = Number(
    apiDashboard?.skillCoverage?.coveragePercentage ??
      apiDashboard?.careerSnapshot?.skillCoverage ??
      0
  );
  const compatibilityScore = Number(
    apiDashboard?.careerCompatibility?.overall ??
      apiDashboard?.careerCompatibility?.compatibilityScore ??
      apiDashboard?.careerCompatibility?.overallCompatibility ??
      coveragePct
  );
  const priorityGaps = Array.isArray(apiDashboard?.priorityGaps)
    ? apiDashboard.priorityGaps
    : [];

  const recsList = Array.isArray(apiRecommendations?.recommendations)
    ? apiRecommendations.recommendations
    : [];

  const completeness = Number(profileData.completeness ?? apiDashboard?.profile?.completeness ?? 20);

  return {
    ...baseline,
    profile: {
      ...baseline.profile,
      id: profileData.id || authUser?.id,
      fullName: profileData.fullName || authUser?.name || baseline.profile.fullName,
      email: authUser?.email || baseline.profile.email,
      headline: profileData.headline || baseline.profile.headline,
      location: profileData.location || baseline.profile.location,
      education: profileData.education || baseline.profile.education,
      targetRole: targetRoleTitle,
      targetRoleId: profileData.targetRoleId || profileData.targetRole?.id || null,
      targetIndustry: profileData.targetIndustry || '',
      completeness,
      onboardingCompleted: Boolean(profileData.onboardingCompleted),
    },
    skills: mappedSkills,
    kpiStats: [
      {
        id: 'completeness',
        label: 'Profile Completeness',
        value: `${completeness}%`,
        subtext: profileData.onboardingCompleted ? 'Calibration complete' : 'Calibration in progress',
        trend: profileData.onboardingCompleted ? 'Active Profile' : 'Finish Onboarding',
      },
      {
        id: 'coverage',
        label: 'Skill Coverage',
        value: `${coveragePct}%`,
        subtext: `Across ${targetRoleTitle} requirements`,
        trend: `${mappedSkills.length} mapped`,
      },
      {
        id: 'compatibility',
        label: 'Role Compatibility',
        value: `${compatibilityScore}%`,
        subtext: targetRoleTitle,
        trend: compatibilityScore >= 75 ? 'High alignment' : compatibilityScore >= 50 ? 'Developing fit' : 'Early alignment',
      },
      {
        id: 'gaps',
        label: 'Priority Gaps',
        value: String(priorityGaps.length),
        subtext: 'Skills worth focusing on',
        trend: `${priorityGaps.filter((g) => g.priority === 'CRITICAL' || g.priority === 'HIGH').length} high-impact`,
      },
    ],
    careerFit: {
      ...baseline.careerFit,
      targetRole: targetRoleTitle,
      overallScore: compatibilityScore,
      matchLevel:
        compatibilityScore >= 75
          ? 'Strong Alignment'
          : compatibilityScore >= 50
            ? 'Developing Alignment'
            : 'Baseline Alignment',
    },
    skillCoverage: {
      ...baseline.skillCoverage,
      overallPercentage: coveragePct,
      totalMapped: mappedSkills.length,
      requiredMatched: apiDashboard?.skillCoverage?.requiredMatched ?? 0,
      requiredTotal: apiDashboard?.skillCoverage?.requiredTotal ?? 0,
    },
    skillGaps: priorityGaps.map((g) => ({
      id: g.skillId,
      skillId: g.skillId,
      name: g.skillName,
      category: g.category || 'General',
      currentLevel: toUiProficiency(g.currentProficiency === 'NONE' ? 'BEGINNER' : g.currentProficiency),
      targetLevel: toUiProficiency(g.targetProficiency),
      priority: g.priority === 'CRITICAL' || g.priority === 'HIGH' ? 'High' : g.priority === 'LOW' ? 'Low' : 'Medium',
      gapScore: g.gapSteps || 1,
      rationale: g.rationale || '',
    })),
    recommendations:
      recsList.length > 0
        ? recsList.slice(0, 4).map((rec) => ({
            id: rec.id,
            title: rec.title,
            category: rec.category || rec.targetType || 'NEXT_STEP',
            priority: rec.priority || 'HIGH',
            rationale: rec.rationale || rec.description || 'Recommended from current gap and demand signals.',
            score: rec.score,
          }))
        : baseline.recommendations,
    recentActivity:
      Array.isArray(apiDashboard?.recentActivity) && apiDashboard.recentActivity.length > 0
        ? apiDashboard.recentActivity.map((act, idx) => ({
            id: `act-${idx}`,
            type: act.type || 'PROFILE',
            title: act.message || 'Activity recorded',
            time: act.timestamp ? new Date(act.timestamp).toLocaleDateString() : 'Recent',
          }))
        : baseline.recentActivity,
    opportunitySummary: apiDashboard?.opportunitySummary || null,
  };
};

/**
 * Adapts GET /api/v1/intelligence/skill-gaps into SkillGapPage card props.
 */
export const adaptSkillGapAnalysis = (gapsResponse, userSkills = []) => {
  if (!gapsResponse) return null;

  const gaps = Array.isArray(gapsResponse.gaps) ? gapsResponse.gaps : [];
  const summary = gapsResponse.summary || {};

  const mapGap = (g) => {
    const currWeight = PROFICIENCY_TO_NUMERIC[g.currentProficiency] ?? 0;
    const targetWeight = PROFICIENCY_TO_NUMERIC[g.targetProficiency] ?? 2;
    const priorityUi =
      g.priority === 'CRITICAL'
        ? 'Critical'
        : g.priority === 'HIGH'
          ? 'High'
          : g.priority === 'LOW'
            ? 'Low'
            : 'Medium';
    const gapSteps = Number(g.gapSteps ?? Math.max(0, targetWeight - currWeight));
    const currentLabel = g.currentProficiency === 'NONE' ? 'None' : toUiProficiency(g.currentProficiency);
    const targetLabel = toUiProficiency(g.targetProficiency);
    const isPriority = priorityUi === 'Critical' || priorityUi === 'High';

    return {
      id: g.skillId,
      skillId: g.skillId,
      name: g.skillName,
      category: g.category || 'General',
      requirementType: g.requirementType === 'REQUIRED' ? 'Core' : 'Preferred',
      currentProficiency: currentLabel,
      targetProficiency: targetLabel,
      userLevel: currentLabel,
      requiredLevel: targetLabel,
      roleImportance: `${g.roleImportance ?? 80}/100`,
      importance: g.roleImportance ?? 80,
      currentLevelNumeric: currWeight,
      targetLevelNumeric: targetWeight,
      gapSteps,
      gapScore: gapSteps,
      priority: priorityUi,
      priorityLabel: priorityUi,
      priorityScore: g.priorityScore || 0,
      status: g.status === 'MISSING' ? 'Priority Gap' : 'Developing',
      isPriority,
      isDeveloping: !isPriority,
      isAligned: false,
      whyItMatters: g.rationale || '',
      rationale: g.rationale || '',
      recommendedAction: g.recommendedDevelopmentDirection || '',
      demandEvidence: g.demandEvidence || null,
      semanticRelatedSkills: g.semanticRelatedSkills || [],
    };
  };

  const mappedGaps = gaps.map(mapGap);
  const priorityGaps = mappedGaps.filter((g) => g.isPriority);
  const developingSkills = mappedGaps.filter((g) => g.isDeveloping);

  const alignedSkills = (userSkills || [])
    .filter((us) => !mappedGaps.some((g) => g.name?.toLowerCase() === us.name?.toLowerCase()))
    .map((us) => ({
      id: us.skillId || us.name,
      name: us.name,
      category: us.category || 'General',
      requirementType: 'Aligned',
      currentProficiency: us.proficiency,
      targetProficiency: us.proficiency,
      userLevel: us.proficiency,
      requiredLevel: us.proficiency,
      roleImportance: 'Aligned',
      importance: 50,
      gapSteps: 0,
      gapScore: 0,
      priority: 'Aligned',
      priorityLabel: 'Aligned',
      priorityScore: 0,
      status: 'Aligned',
      isPriority: false,
      isDeveloping: false,
      isAligned: true,
      whyItMatters: 'Meets or exceeds target role expectation.',
    }));

  const totalCount = alignedSkills.length + mappedGaps.length;
  const overallAlignment =
    totalCount > 0 ? Math.round((alignedSkills.length / totalCount) * 100) : 0;
  const avgGap =
    mappedGaps.length > 0
      ? (mappedGaps.reduce((s, g) => s + g.gapSteps, 0) / mappedGaps.length).toFixed(1)
      : '0.0';

  return {
    targetRole: gapsResponse.targetRole,
    skillsAssessedCount: totalCount,
    skillsAlignedCount: alignedSkills.length,
    priorityGapsCount: summary.criticalGaps + summary.highGaps || priorityGaps.length,
    averageGap: `${avgGap} lvls`,
    overallAlignment,
    alignedSkills,
    developingSkills,
    priorityGaps,
    allSkills: [...priorityGaps, ...developingSkills, ...alignedSkills],
    distribution: {
      aligned: alignedSkills.length,
      developing: developingSkills.length,
      priority: priorityGaps.length,
    },
    focusAreas: [
      ...new Set(mappedGaps.map((g) => g.category).filter(Boolean)),
    ].slice(0, 4).map((cat) => ({
      category: cat,
      skillsCount: mappedGaps.filter((g) => g.category === cat).length,
      description: `Targeted competency closing across ${cat} role prerequisites.`,
    })),
    methodology: gapsResponse.methodology || null,
  };
};
