import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addChild,
  getChildren,
  getChild,
  updateChild,
  deleteChild,
} from '../controllers/child.controller.js';

const router = Router();

router.use(authenticate);

const childValidation = [
  body('name').trim().notEmpty().withMessage('Child name is required'),
  body('gender')
    .isIn(['MALE', 'FEMALE', 'OTHER'])
    .withMessage('Gender must be MALE, FEMALE, or OTHER'),
  body('dob')
    .isISO8601()
    .withMessage('Date of birth must be a valid date (YYYY-MM-DD)')
    .custom((val) => {
      const dob = new Date(val);
      if (dob > new Date()) throw new Error('Date of birth cannot be in the future');
      return true;
    }),
  body('birthplace').optional().trim(),
  body('bloodGroup')
    .optional()
    .isIn(['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'])
    .withMessage('Invalid blood group'),
];

router.get('/', getChildren);
router.post('/', childValidation, validate, addChild);
router.get('/:childId', getChild);
router.put('/:childId', childValidation, validate, updateChild);
router.delete('/:childId', deleteChild);

export default router;
