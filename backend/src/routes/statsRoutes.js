import { Router } from 'express';
import { getStats } from '../controllers/statsController.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';

const router = Router();

// Статистика дашборда доступна только администратору.
router.get('/', auth, requireRole('admin'), getStats);

export default router;
