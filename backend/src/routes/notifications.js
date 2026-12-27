import { Router } from 'express';
import { pool } from '../db.js';
import { auth } from '../middleware/auth.js';
import { endpoint, id } from '../http.js';
import { scope } from '../controllers/taskController.js';

const router = Router();
router.use(auth);

router.get('/', endpoint(async (req, res) => {
  const [condition, params] = scope(req.user);
  const joins = `JOIN users c ON c.id = t.creator_id LEFT JOIN customers b ON b.id = t.customer_id`;
  // При первом открытии кабинета за сутки создаём одно напоминание на срок заявки.
  await pool.query(`
    INSERT INTO notifications (user_id, task_id, message, reminder_date)
    SELECT ?, t.id, 'Срок сегодня или завтра', t.due_date FROM tasks t ${joins}
    WHERE ${condition} AND t.status <> 'done' AND t.due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 1 DAY
    ON DUPLICATE KEY UPDATE reminder_date = VALUES(reminder_date)
  `, [req.user.id, ...params]);
  const [items] = await pool.query(`
    SELECT n.id, n.task_id, n.message, n.created_at, n.is_read, t.title, t.due_date
    FROM notifications n JOIN tasks t ON t.id = n.task_id ${joins}
    WHERE n.user_id = ? AND ${condition} AND (n.reminder_date IS NULL OR (n.reminder_date = t.due_date AND t.status <> 'done'))
    ORDER BY n.is_read, n.id DESC LIMIT 100
  `, [req.user.id, ...params]);
  res.json({ items });
}));

router.patch('/:id', endpoint(async (req, res) => {
  const all = req.params.id === 'all';
  const sql = 'UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0';
  await pool.query(all ? sql : sql + ' AND id = ?', all ? [req.user.id] : [req.user.id, id(req.params.id)]);
  res.json({ ok: true });
}));

export default router;
