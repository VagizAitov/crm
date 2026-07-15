import { Router } from 'express';
import { listTasks, getTask, createTask, updateTask, deleteTask } from '../controllers/taskController.js';
import { listComments, addComment } from '../controllers/commentController.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';

const router = Router();

router.use(auth);

router.get('/', listTasks);
router.post('/', requireRole('creator'), createTask);
router.get('/:id', getTask);
router.patch('/:id', updateTask); // роль проверяется внутри контроллера
router.delete('/:id', requireRole('creator', 'admin'), deleteTask);

// Комментарии к заявке
router.get('/:id/comments', listComments);
router.post('/:id/comments', addComment);

export default router;
