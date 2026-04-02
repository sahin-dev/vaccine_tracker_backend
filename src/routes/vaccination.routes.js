import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getVaccinationSchedule,
  markVaccination,
  skipVaccination,
  getUpcoming,
  submitQuestionnaire,
  getAllVaccines,
} from '../controllers/vaccination.controller.js';

const router = Router();

router.use(authenticate);

// All available vaccines (WHO schedule reference)
router.get('/vaccines', getAllVaccines);

// All upcoming vaccinations across all children for this user
router.get('/upcoming', getUpcoming);

// Child-specific schedule
router.get('/schedule/:childId', getVaccinationSchedule);

// Mark a vaccination log as done
router.post(
  '/mark-done/:logId',
  [
    body('administeredDate').optional().isISO8601(),
    body('administeredBy').optional().trim(),
    body('clinic').optional().trim(),
    body('batchNumber').optional().trim(),
  ],
  validate,
  markVaccination
);

// Skip a vaccination
router.post(
  '/skip/:logId',
  [body('reason').optional().trim()],
  validate,
  skipVaccination
);

// Submit questionnaire for overdue vaccines (after adding a child)
router.post(
  '/questionnaire/:childId',
  [
    body('responses').isArray({ min: 1 }).withMessage('Responses array is required'),
    body('responses.*.vaccineScheduleId').notEmpty(),
    body('responses.*.wasGiven').isBoolean(),
    body('responses.*.givenDate').optional().isISO8601(),
  ],
  validate,
  submitQuestionnaire
);

export default router;
