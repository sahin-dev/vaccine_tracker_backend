import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getProfile, updateProfile, changePassword, deleteAccount } from '../controllers/user.controller.js';

const router = Router();

router.use(authenticate);

router.get('/me', getProfile);

router.put(
  '/me',
  [
    body('name').optional().trim().notEmpty(),
    body('phone').optional().isMobilePhone(),
    body('address').optional().trim(),
  ],
  validate,
  updateProfile
);

router.put(
  '/me/password',
  [
    body('currentPassword').notEmpty().withMessage('Current password required'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ],
  validate,
  changePassword
);

router.delete('/me', deleteAccount);

export default router;
