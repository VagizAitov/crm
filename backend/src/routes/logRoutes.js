import { Router } from 'express';
import { listLogs, createClientLog } from '../controllers/logController.js';
import { auth } from '../middleware/auth.js';

const router = Router();

router.get('/', auth, listLogs);
router.post('/', auth, createClientLog);

export default router;
