import { Router } from 'express';
import { register, login, me, listUsers, updateProfile, changePassword } from '../controllers/authController.js';
import { auth } from '../middleware/auth.js';

import { requireRole } from '../middleware/requireRole.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', auth, me);
router.get('/users', auth, requireRole('admin', 'creator'), listUsers);
router.patch('/profile', auth, updateProfile);
router.post('/change-password', auth, changePassword);

export default router;
