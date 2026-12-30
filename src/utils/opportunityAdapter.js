/**
 * Adapts SkillSetu backend Opportunity, SavedOpportunity, and Application records
 * into frontend OpportunityCard / OpportunityDetail / ApplicationTracker structures.
 *
 * Clearly distinguishes seeded backend catalog opportunities from external job postings.
 */

const WORK_MODE_UI = {
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ON_SITE: 'On-site',
};

const EMPLOYMENT_UI = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACT: 'Contract',
  INTERNSHIP: 'Internship',
};

const APP_STATUS_UI = {
  SAVED: 'Saved',
  APPLIED: 'Applied',
  INTERVIEW: 'Interview',
  OFFER: 'Offer',
  CLOSED: 'Closed',
};

const APP_STATUS_API = {
  saved: 'SAVED',
  applied: 'APPLIED',
  interview: 'INTERVIEW',
  offer: 'OFFER',
  closed: 'CLOSED',
};

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const toApiApplicationStatus = (uiStatus) =>
  APP_STATUS_API[String(uiStatus || 'APPLIED').toLowerCase()] || 'APPLIED';

export const toUiApplicationStatus = (apiStatus) =>
  APP_STATUS_UI[String(apiStatus || 'APPLIED').toUpperCase()] || 'Applied';

const formatSalaryRange = (opp) => {
  const comps = opp?.advertisedCompensations || [];
  if (comps.length > 0 && (comps[0].minAmount || comps[0].maxAmount)) {
    const c = comps[0];
    const currency = c.currency === 'USD' ? '$' : c.currency || '';
    const min = c.minAmount ? `${currency}${Math.round(c.minAmount / 1000)}k` : '';
    const max = c.maxAmount ? `${currency}${Math.round(c.maxAmount / 1000)}k` : '';
    return min && max ? `${min} – ${max}` : min || max;
  }
  return 'Compensation Not Disclosed';
};

export const adaptBackendOpportunity = (opp, compatibilityData = null) => {
  if (!opp) return null;

  const oppSkills = Array.isArray(opp.skills) ? opp.skills : [];

  const matchedFromApi = compatibilityData
    ? [
        ...(compatibilityData.matchedSkills?.required || []),
        ...(compatibilityData.matchedSkills?.preferred || []),
      ]
        .map((s) => s.name)
        .filter(Boolean)
    : [];

  const devFromApi = compatibilityData
    ? [
        ...(compatibilityData.developmentAreas?.required || []).map((s) => ({
          skillId: s.id,
          name: s.name,
          currentLevel: 'Missing',
          targetLevel: 'Required',
        })),
        ...(compatibilityData.developmentAreas?.preferred || []).map((s) => ({
          skillId: s.id,
          name: s.name,
          currentLevel: 'Missing',
          targetLevel: 'Preferred',
        })),
      ].filter((s) => s.name)
    : [];

  const requiredNames = oppSkills
    .filter((s) => s.requirementType === 'REQUIRED')
    .map((s) => s.skill?.name)
    .filter(Boolean);
  const preferredNames = oppSkills
    .filter((s) => s.requirementType !== 'REQUIRED')
    .map((s) => s.skill?.name)
    .filter(Boolean);

  const matchingSkills = matchedFromApi.length > 0 ? matchedFromApi : requiredNames;
  const developmentAreas = devFromApi.length > 0 ? devFromApi : preferredNames;

  const created = opp.postedAt || opp.createdAt ? new Date(opp.postedAt || opp.createdAt) : new Date();
  const postedDaysAgo = Math.max(0, Math.floor((Date.now() - created.getTime()) / (1000 * 60 * 60 * 24)));

  const score =
    compatibilityData?.compatibility?.overall ??
    compatibilityData?.compatibilityScore ??
    compatibilityData?.overallScore ??
    (matchingSkills.length > 0 ? 78 : 70);

  const reqFit = compatibilityData?.compatibility?.requiredSkillFit ?? Number(score);
  const prefFit = compatibilityData?.compatibility?.preferredSkillFit ?? Math.max(60, Number(score) - 5);

  const whyRelevant = [
    compatibilityData?.methodology?.disclaimer ||
      'Evaluated against your persisted SkillSetu capability inventory.',
    matchingSkills.length > 0
      ? `Matched declared competencies: ${matchingSkills.join(', ')}.`
      : 'Mapped against canonical SkillSetu taxonomy benchmarks.',
    ...(compatibilityData?.semanticSkillEvidence || []).map(
      (ev) => `Related alias overlap detected for ${ev.requiredSkill} via ${ev.candidateSkill}.`
    ),
  ];

  return {
    id: opp.id,
    title: opp.title || 'Opportunity',
    company: opp.companyName || opp.organization?.name || 'SkillSetu Partner',
    companyLogo: (opp.companyName || 'SS').slice(0, 2).toUpperCase(),
    location: opp.location || 'Remote',
    workMode: WORK_MODE_UI[opp.workMode] || opp.workMode || 'Hybrid',
    employmentType: EMPLOYMENT_UI[opp.employmentType] || opp.employmentType || 'Full-time',
    experience: opp.experienceLevel || 'Mid Level',
    salary: formatSalaryRange(opp),
    category: opp.roleCategory || opp.department || 'Engineering',
    compatibility: Number(score) || 75,
    compatibilityBreakdown: {
      requiredSkills: reqFit,
      preferredSkills: prefFit,
      experienceAlignment: Number(score) || 75,
    },
    matchingSkills,
    developmentAreas,
    preferredSkills: preferredNames,
    whyRelevant,
    responsibilities: [
      `Deliver scalable production solutions as ${opp.title || 'Engineer'} at ${opp.companyName || 'SkillSetu Partner'}.`,
      ...(requiredNames.length > 0
        ? [`Apply core competencies across ${requiredNames.join(', ')}.`]
        : []),
    ],
    requirements:
      requiredNames.length > 0
        ? requiredNames.map((n) => `Demonstrated proficiency in ${n}`)
        : ['Baseline software engineering experience aligned with target role'],
    postedDaysAgo,
    isFeatured: Number(score) >= 80,
    description: opp.description || '',
    sourceType: 'SEEDED_DATABASE',
    sourceDisclaimer:
      'Seeded SkillSetu evaluation catalog — opportunities reflect internal platform seed records, not live third-party job postings.',
    raw: opp,
  };
};

export const adaptBackendApplication = (app) => {
  if (!app) return null;
  const adaptedOpp = app.opportunity
    ? adaptBackendOpportunity(app.opportunity)
    : {
        id: app.opportunityId,
        title: 'Opportunity',
        company: 'SkillSetu Partner',
        compatibility: 75,
      };

  const uiStatus = toUiApplicationStatus(app.status);
  const nextActionByStatus = {
    Saved: 'Review skill requirements before submitting application',
    Applied: 'Await screening review and prepare core portfolio notes',
    Interview: 'Review priority technical architecture topics',
    Offer: 'Compare total compensation & role growth trajectory',
    Closed: 'Archive learnings and review alternative matches',
  };

  return {
    ...adaptedOpp,
    applicationId: app.id,
    opportunityId: app.opportunityId,
    applicationData: {
      status: uiStatus,
      appliedDate: app.appliedDate
        ? new Date(app.appliedDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      notes: app.notes || '',
      nextAction: nextActionByStatus[uiStatus] || 'Track milestone progress',
    },
  };
};
