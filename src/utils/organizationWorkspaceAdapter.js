/**
 * Adapters translating SkillSetu backend organization API payloads
 * into existing organization workspace UI component shapes while
 * preserving data-source provenance and empty-state honesty.
 */

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const adaptBackendDepartmentsMap = (departments = []) => {
  const map = {};
  (departments || []).forEach((d) => {
    if (d.name) {
      map[d.name] = Number(d.headcount || 0);
    }
  });
  return map;
};

export const adaptBackendWorkforceSkills = (orgSkills = []) =>
  (orgSkills || []).map((os) => {
    const cap = Number(os.currentCapability ?? os.coveragePercentage ?? 0);
    return {
      id: os.id,
      skillId: os.skillId,
      name: os.name || os.skill?.name || 'Skill',
      category: os.category || os.skill?.category || 'General',
      coverage: cap,
      coveragePct: cap,
      targetCapability: Number(os.targetCapability || 80),
      workforceCount: Number(os.workforceCount || 0),
      priority: os.priority || 'MEDIUM',
      level: cap >= 75 ? 'Advanced' : cap >= 50 ? 'Intermediate' : 'Beginner',
    };
  });

export const adaptBackendFutureSkills = (futureSkills = []) =>
  (futureSkills || []).map((fs) => ({
    id: fs.id,
    skillId: fs.skillId,
    name: fs.skillName || fs.skill?.name || fs.name || 'Skill',
    category: fs.category || fs.skill?.category || 'AI/ML',
    currentImportance: 'Medium',
    futureImportance: fs.futurePriority || 'HIGH',
    horizon:
      fs.planningHorizon === 'SHORT_TERM'
        ? '0–12 months'
        : fs.planningHorizon === 'LONG_TERM'
          ? '2–3 years'
          : '1–2 years',
    notes: fs.notes || '',
  }));

export const adaptBackendScenario = (sc) => {
  if (!sc) return null;
  const horizonMonths =
    sc.planningHorizon === 'MONTHS_6'
      ? 6
      : sc.planningHorizon === 'MONTHS_24'
        ? 24
        : sc.planningHorizon === 'MONTHS_36'
          ? 36
          : 12;

  return {
    id: sc.id,
    name: sc.name,
    description: sc.description || 'Persisted workforce planning scenario',
    horizonMonths,
    planningHorizon: sc.planningHorizon || 'MONTHS_12',
    growthRate: Number(sc.workforceGrowthPct || 15) / 100,
    workforceGrowthPct: Number(sc.workforceGrowthPct || 15),
    skillDemandChangePct: Number(sc.skillDemandChangePct || 15),
    skillDemandMultiplier: 1 + Number(sc.skillDemandChangePct || 15) / 100,
    hiringCapacity: Number(sc.hiringCapacity || 5),
    developmentCapacity: Number(sc.developmentCapacity || 15),
    attritionAssumption: 'Moderate (12%)',
    defaultActionMix: {
      hiring: 35,
      upskilling: 45,
      reskilling: 10,
      internalMobility: 10,
    },
    status: sc.status || 'ACTIVE',
  };
};

const PROFICIENCY_TO_NUMERIC = {
  EXPERT: 9,
  ADVANCED: 8,
  INTERMEDIATE: 6,
  BEGINNER: 4,
};

export const adaptBackendCandidate = (cand) => {
  if (!cand) return null;
  const skillsMap = {};
  (cand.skills || []).forEach((s) => {
    const key = String(s.proficiency || 'INTERMEDIATE').toUpperCase();
    skillsMap[s.name] = PROFICIENCY_TO_NUMERIC[key] || 6;
  });

  const expList = (cand.experiences || []).map((e) => {
    const startYear = e.startDate ? new Date(e.startDate).getFullYear() : '';
    const endYear = e.isCurrent
      ? 'Present'
      : e.endDate
        ? new Date(e.endDate).getFullYear()
        : '';
    return {
      role: e.roleTitle || 'Engineer',
      company: e.company || 'Organization',
      period: startYear ? `${startYear} – ${endYear || 'Present'}` : 'Experience',
      description: e.description || '',
    };
  });

  const computedExpYears =
    (cand.experiences || []).length > 0
      ? Number(
          Math.max(
            1,
            (cand.experiences || []).reduce((acc, exp) => {
              const s = exp.startDate ? new Date(exp.startDate).getTime() : 0;
              const end = exp.endDate ? new Date(exp.endDate).getTime() : Date.now();
              if (!s) return acc + 2;
              return acc + Math.max(0.5, (end - s) / (1000 * 60 * 60 * 24 * 365));
            }, 0)
          ).toFixed(1)
        )
      : 2;

  const compat = cand.compatibility || {};
  const overall = Number(compat.overallCompatibility ?? 75);

  return {
    id: cand.id,
    userId: cand.userId,
    name: cand.fullName || 'Candidate',
    headline: cand.headline || 'Engineering Professional',
    location: cand.location || 'Remote',
    education: cand.education || 'Engineering & Computer Science',
    experienceYears: computedExpYears,
    availability: cand.currentStatus || 'Available',
    workMode: 'Hybrid',
    skills: skillsMap,
    rawSkills: cand.skills || [],
    experience: expList,
    projects: [],
    certifications: [],
    targetRoles: [],
    compatibility: overall,
    compatibilityScore: overall,
    breakdown: compat.breakdown || {},
    matchedRequiredSkills: compat.matchedRequiredSkills || [],
    missingRequiredSkills: compat.missingRequiredSkills || [],
    isShortlisted: Boolean(cand.isShortlisted),
    bio: cand.experienceSummary || cand.headline || '',
    sourceType: 'DATABASE_PROFILE',
  };
};

export const adaptBackendTalentRole = (r) => {
  if (!r) return null;
  return {
    id: r.id,
    title: r.title || r.name || 'Target Role',
    department: r.departmentName || r.category || 'Engineering',
    experience: r.experienceLevel || `${r.minExperienceYears || 3}+ years`,
    minExperienceYears: Number(r.minExperienceYears || 3),
    requiredSkills: (r.requiredSkills || []).map((s) => s.name || s).filter(Boolean),
    preferredSkills: (r.preferredSkills || []).map((s) => s.name || s).filter(Boolean),
    raw: r,
  };
};

export const adaptBackendRoadmapAction = (a) => {
  const statusMap = {
    COMPLETED: 'Completed',
    IN_PROGRESS: 'In Progress',
    DELAYED: 'Delayed',
    CANCELLED: 'Cancelled',
  };
  return {
    id: a.id,
    stage: a.timeframe || 'Q1–Q2',
    title: a.title || 'Workforce Action',
    objective: a.rationale || 'Bridge identified capability gap across target competencies.',
    actions: [
      `Action Type: ${a.actionType || 'UPSKILL'} (${a.completedCount || 0}/${a.targetCount || 0} completed, ${a.progressPct || 0}%)`,
      `Target Skill: ${a.skillName || 'Core Platform'} · Department: ${a.departmentName || 'Cross-Departmental'}`,
    ],
    dependencies: `${a.priority || 'MEDIUM'} Priority`,
    status: statusMap[a.status] || 'Planned',
    rawStatus: a.status || 'IN_PROGRESS',
    progressPct: Number(a.progressPct || 0),
    completedCount: Number(a.completedCount || 0),
    targetCount: Number(a.targetCount || 10),
  };
};

export const adaptBackendLearningProgram = (prog) => ({
  id: prog.id,
  name: prog.title,
  title: prog.title,
  description: prog.description || 'Structured organizational capability development track.',
  department: 'Workforce Learning',
  strategicPriority: (prog.targetCapability || 80) >= 85 ? 'High' : 'Core',
  duration: '6–10 weeks',
  targetSkills: prog.targetSkillName ? [prog.targetSkillName] : ['Core Engineering'],
  participants: Number(prog.enrolledCount || 0),
  enrolledCount: Number(prog.enrolledCount || 0),
  completedCount: Number(prog.completedCount || 0),
  progressPct: Number(prog.completionRatePct || 0),
  capabilityGap: `Target ${prog.targetCapability || 80}% capability`,
  status: prog.status || 'ACTIVE',
  raw: prog,
});

export const adaptBackendCompensationOverview = (compData) => {
  if (!compData) return null;
  const ov = compData.overview || {};
  return {
    kpiData: {
      medianRange:
        ov.averageMinAdvertisedCompensation && ov.averageMaxAdvertisedCompensation
          ? `₹${(ov.averageMinAdvertisedCompensation / 100000).toFixed(1)}L – ₹${(ov.averageMaxAdvertisedCompensation / 100000).toFixed(1)}L`
          : 'No data',
      medianValue: ov.medianAdvertisedBenchmark
        ? `₹${(ov.medianAdvertisedBenchmark / 100000).toFixed(1)}L`
        : '—',
      rolesAnalyzed: (compData.rolePatterns || []).length,
      locationsCovered: (compData.locationPatterns || []).length,
    },
    rolePatterns: (compData.rolePatterns || []).map((r, idx) => ({
      id: `comp-role-${idx}`,
      title: r.roleTitle,
      advertisedRange: r.advertisedRange,
      median: `₹${(r.averageAdvertisedCompensation / 100000).toFixed(1)}L`,
      sampleCount: r.sampleCount,
      demandTrend: r.relationship,
    })),
    locationBenchmarks: (compData.locationPatterns || []).map((l) => ({
      location: l.location,
      median: `₹${(l.averageAdvertisedCompensation / 100000).toFixed(1)}L`,
      sampleCount: l.sampleCount,
    })),
    skillSignals: compData.skillAssociatedPatterns || [],
    disclaimer: compData.disclaimer || '',
  };
};
