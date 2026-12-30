import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import { requireAccountType, requireOrganizationAccess } from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import compensationController from '../controllers/compensation.controller.js';
import {
  roleCompParamSchema,
  compQuerySchema,
} from '../validators/compensation.validator.js';

const router = Router();

router.use(authenticate);
router.use(requireAccountType('ORGANIZATION'));

router.get(
  '/',
  requireOrganizationAccess('Editor'),
  validate(compQuerySchema),
  compensationController.getCompensationOverview
);

router.get(
  '/locations',
  requireOrganizationAccess('Editor'),
  compensationController.getLocationCompensation
);

router.get(
  '/roles/:roleId',
  requireOrganizationAccess('Editor'),
  validate(roleCompParamSchema),
  compensationController.getRoleCompensation
);

export default router;
