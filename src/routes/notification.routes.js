import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getNotifications, retryFailed } from '../controllers/notification.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', getNotifications);
router.post('/retry-failed', retryFailed);

export default router;
