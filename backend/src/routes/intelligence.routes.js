import { Router } from 'express';
import * as intelligenceController from '../controllers/intelligence.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAccountType } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { roadmapProgressSchema, learningProgressUpsertSchema } from '../validators/application.validator.js';
import adaptiveRoadmapRoutes from './adaptiveRoadmap.routes.js';

const router = Router();

// All individual intelligence routes require authentication and INDIVIDUAL account type
router.use(authenticate);
router.use(requireAccountType('INDIVIDUAL'));

/**
 * Skill Intelligence & Capability Coverage
 */
router.get('/skills', intelligenceController.getSkillIntelligence);
router.get('/skills/coverage', intelligenceController.getSkillCoverage);

/**
 * Skill Gap Analysis
 */
router.get('/skill-gaps', intelligenceController.getSkillGaps);
router.get('/skill-gaps/:skillId', intelligenceController.getSkillGapDetail);

/**
 * Career Intelligence
 */
router.get('/career', intelligenceController.getCareerIntelligence);
router.get('/career/semantic', intelligenceController.getCareerSemanticIntelligence);

/**
 * Career Roadmap & Learning Recommendations
 * Register exact endpoints (/roadmap, /roadmap/progress) before adaptive subroutes
 * and parametric :roadmapId fallback so no path shadows another.
 */
router.get('/roadmap', intelligenceController.getCareerRoadmap);
router.patch('/roadmap/progress', validate(roadmapProgressSchema), intelligenceController.updateRoadmapProgress);
router.use('/roadmap', adaptiveRoadmapRoutes);
router.get('/roadmap/:roadmapId', intelligenceController.getRoadmapById);
router.get('/learning/recommendations', intelligenceController.getLearningRecommendations);
router.get('/learning/progress', intelligenceController.getLearningProgress);
router.put('/learning/progress', validate(learningProgressUpsertSchema), intelligenceController.upsertLearningProgress);
router.delete('/learning/progress/:progressId', intelligenceController.deleteLearningProgress);

export default router;
