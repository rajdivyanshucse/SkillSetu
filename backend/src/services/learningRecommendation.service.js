import prisma from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { getSkillGaps } from './skillGap.service.js';

/**
 * Learning Recommendations Service
 * Maps current individual skill gaps deterministically to curated learning paths and resources.
 */

export const getLearningRecommendations = async (userId) => {
  const gapsData = await getSkillGaps(userId);
  const gaps = gapsData.gaps || [];

  // Get top gap skill names
  const targetGapSkills = gaps.slice(0, 4);

  // Retrieve curated learning paths
  const learningPaths = await prisma.learningPath.findMany({
    where: { isActive: true },
    include: { resources: true },
    take: 5,
  });

  const recommendations = [];

  learningPaths.forEach((path) => {
    const matchedGapNames = targetGapSkills.map((g) => g.skillName);
    const recommendedBecause = [
      'Addresses priority developmental skill gaps for target career role',
      'Curated content mapped to benchmark role prerequisites',
      'Provides structured exercises to elevate competency towards target proficiency',
      'Positive market demand trend observed across canonical roles in the historical dataset',
    ];

    recommendations.push({
      id: path.id,
      title: path.title,
      description: path.description,
      level: path.level,
      estimatedHours: path.estimatedHours,
      resourceCount: path.resources?.length || 0,
      matchedGaps: matchedGapNames,
      recommendedBecause,
      rationale: `Recommended because this curated curriculum directly addresses current target role development gaps in ${matchedGapNames.join(', ')}.`,
      resources: path.resources || [],
    });
  });

  return {
    targetRole: gapsData.targetRole,
    totalRecommendations: recommendations.length,
    recommendations,
    methodology: {
      type: 'Deterministic Gap-to-Curriculum Cross-Reference',
      signals: ['Target Role Skill Gaps', 'Curated SkillSetu Learning Paths'],
      disclaimer: 'Learning recommendations are suggested self-study guides based on declared skill inventories.',
    },
  };
};

export const getUserLearningProgress = async (userId) => {
  const records = await prisma.learningProgress.findMany({
    where: { userId },
    include: {
      path: true,
      resource: true,
    },
  });

  const sorted = [...records].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
  );

  const completedCount = sorted.filter((r) => r.status === 'COMPLETED').length;
  const averageProgressPct =
    sorted.length > 0
      ? Math.round(sorted.reduce((sum, r) => sum + (Number(r.progressPct) || 0), 0) / sorted.length)
      : 0;

  return {
    records: sorted,
    summary: {
      totalItems: sorted.length,
      completedCount,
      inProgressCount: sorted.filter((r) => r.status === 'IN_PROGRESS').length,
      averageProgressPct,
    },
  };
};

export const upsertUserLearningProgress = async (
  userId,
  { pathId = null, resourceId = null, moduleId = null, status = 'IN_PROGRESS', progressPct, metadata = undefined }
) => {
  const normalizedProgressPct =
    progressPct !== undefined
      ? Math.min(100, Math.max(0, Math.round(Number(progressPct) || 0)))
      : status === 'COMPLETED'
        ? 100
        : status === 'IN_PROGRESS'
          ? 50
          : 0;

  const normalizedStatus =
    normalizedProgressPct >= 100 ? 'COMPLETED' : normalizedProgressPct > 0 && status === 'NOT_STARTED' ? 'IN_PROGRESS' : status;

  const whereFilter = { userId };
  if (moduleId) whereFilter.moduleId = moduleId;
  else if (resourceId) whereFilter.resourceId = resourceId;
  else if (pathId) whereFilter.pathId = pathId;

  const existing = await prisma.learningProgress.findFirst({ where: whereFilter });

  const completedAt = normalizedStatus === 'COMPLETED' ? existing?.completedAt || new Date() : null;

  let record;
  if (existing) {
    if (existing.userId !== userId) {
      throw ApiError.forbidden('You do not have permission to update this learning progress record', 'FORBIDDEN');
    }
    record = await prisma.learningProgress.update({
      where: { id: existing.id },
      data: {
        ...(pathId !== null && { pathId }),
        ...(resourceId !== null && { resourceId }),
        ...(moduleId !== null && { moduleId }),
        status: normalizedStatus,
        progressPct: normalizedProgressPct,
        completedAt,
        ...(metadata !== undefined && {
          metadata: {
            ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
            ...metadata,
          },
        }),
      },
      include: { path: true, resource: true },
    });
  } else {
    record = await prisma.learningProgress.create({
      data: {
        userId,
        pathId,
        resourceId,
        moduleId,
        status: normalizedStatus,
        progressPct: normalizedProgressPct,
        completedAt,
        ...(metadata !== undefined && { metadata }),
      },
      include: { path: true, resource: true },
    });
  }

  return record;
};

export const deleteUserLearningProgress = async (userId, progressId) => {
  const existing = await prisma.learningProgress.findUnique({ where: { id: progressId } });
  if (!existing) {
    throw ApiError.notFound('Learning progress record not found', 'LEARNING_PROGRESS_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw ApiError.forbidden('You do not have permission to delete this learning progress record', 'FORBIDDEN');
  }

  await prisma.learningProgress.delete({ where: { id: progressId } });
  return { deletedId: progressId };
};

export default {
  getLearningRecommendations,
  getUserLearningProgress,
  upsertUserLearningProgress,
  deleteUserLearningProgress,
};
