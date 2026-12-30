import prisma from '../config/db.js';

export const getGrowthOverview = async (organizationId) => {
  const [learningPrograms, roadmapActions, futureSkills] = await Promise.all([
    prisma.organizationLearningProgram.findMany({ where: { organizationId }, include: { targetSkill: true } }),
    prisma.planningRoadmapAction.findMany({ where: { organizationId }, include: { skill: true, department: true } }),
    prisma.futureSkill.findMany({ where: { organizationId } }),
  ]);

  const totalEnrolled = learningPrograms.reduce((acc, p) => acc + (p.enrolledCount || 0), 0);
  const totalCompleted = learningPrograms.reduce((acc, p) => acc + (p.completedCount || 0), 0);
  const developmentCoveragePct =
    totalEnrolled > 0 ? Math.min(100, Math.round((totalCompleted / totalEnrolled) * 100)) : 0;

  const completedActions = roadmapActions.filter(
    (a) => a.status === 'COMPLETED' || (a.progressPct || 0) >= 100
  ).length;
  const inProgressActions = roadmapActions.filter(
    (a) => a.status === 'IN_PROGRESS' && (a.progressPct || 0) < 100
  ).length;
  const totalActions = roadmapActions.length;

  return {
    developmentActivity: {
      activeLearningProgramsCount: learningPrograms.filter((p) => p.status === 'ACTIVE').length,
      totalEnrolledLearners: totalEnrolled,
      completedLearnerCohorts: totalCompleted,
      developmentCoveragePct,
    },
    capabilityDevelopment: {
      activeUpskillingActions: roadmapActions.filter((a) => a.actionType === 'UPSKILL').length,
      strategicReadinessTracks: futureSkills.length,
    },
    milestonesSummary: {
      inProgressMilestones: inProgressActions,
      completedMilestones: completedActions,
      targetCompletionRatePct:
        totalActions > 0 ? Math.round((completedActions / totalActions) * 100) : 0,
    },
    methodologyNote:
      'Workforce capability development intelligence derived from persisted organizational programs and planning actions. Measures organizational development telemetry, not individual employee productivity rankings.',
  };
};

export const getMilestones = async (organizationId, query = {}) => {
  const page = Number(query.page) || 1;
  const limit = Math.min(100, Number(query.limit) || 20);
  const skip = (page - 1) * limit;

  const [roadmapActions, learningPrograms] = await Promise.all([
    prisma.planningRoadmapAction.findMany({
      where: { organizationId },
      include: { skill: true, department: true },
    }),
    prisma.organizationLearningProgram.findMany({
      where: { organizationId },
      include: { targetSkill: true },
    }),
  ]);

  const milestones = [
    ...roadmapActions.map((act) => ({
      id: act.id,
      organizationId,
      title: act.title,
      skillArea: act.skill?.name || 'Cross-Functional',
      department: act.department?.name || 'Organization-Wide',
      targetTimeline: act.timeframe || 'Active',
      status: act.status || 'IN_PROGRESS',
      progressPct: Number(act.progressPct || 0),
      source: 'PLANNING_ROADMAP_ACTION',
    })),
    ...learningPrograms.map((prog) => {
      const pct =
        prog.enrolledCount > 0
          ? Math.min(100, Math.round((prog.completedCount / prog.enrolledCount) * 100))
          : 0;
      return {
        id: prog.id,
        organizationId,
        title: prog.title,
        skillArea: prog.targetSkill?.name || 'Cross-Functional',
        department: 'Workforce Learning',
        targetTimeline: prog.status === 'ACTIVE' ? 'Ongoing' : prog.status,
        status: pct >= 100 ? 'COMPLETED' : prog.status === 'ACTIVE' ? 'IN_PROGRESS' : prog.status,
        progressPct: pct,
        source: 'ORGANIZATION_LEARNING_PROGRAM',
      };
    }),
  ];

  const sliced = milestones.slice(skip, skip + limit);

  return {
    items: sliced,
    pagination: {
      page,
      limit,
      total: milestones.length,
      totalPages: Math.ceil(milestones.length / limit) || 1,
    },
  };
};

export const getProjects = async (organizationId, query = {}) => {
  const page = Number(query.page) || 1;
  const limit = Math.min(100, Number(query.limit) || 20);
  const skip = (page - 1) * limit;

  const roadmapActions = await prisma.planningRoadmapAction.findMany({
    where: { organizationId },
    include: { skill: true, department: true },
  });

  const projects = roadmapActions.map((act) => ({
    id: act.id,
    organizationId,
    title: act.title,
    skills: act.skill?.name ? [act.skill.name] : [],
    department: act.department?.name || 'Cross-Departmental',
    status: act.status || 'IN_PROGRESS',
    progressPct: Number(act.progressPct || 0),
    actionType: act.actionType,
  }));

  const sliced = projects.slice(skip, skip + limit);

  return {
    items: sliced,
    pagination: {
      page,
      limit,
      total: projects.length,
      totalPages: Math.ceil(projects.length / limit) || 1,
    },
  };
};

export default {
  getGrowthOverview,
  getMilestones,
  getProjects,
};
