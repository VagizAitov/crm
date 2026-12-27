import { pool } from '../db.js';
import { check, endpoint, text, transaction } from '../http.js';
import { loadTask, record } from './taskController.js';

export const listComments = endpoint(async (req, res) => {
  const task = await loadTask(pool, req.user, req.params.id);
  const [comments] = await pool.query(`
    SELECT cm.id, cm.body, cm.created_at, cm.user_id, cm.internal, u.name AS user_name, u.role AS user_role
    FROM comments cm JOIN users u ON u.id = cm.user_id
    WHERE cm.task_id = ? AND (cm.internal = 0 OR ?) ORDER BY cm.id
  `, [task.id, req.user.role !== 'client']);
  res.json({ comments });
});

export const addComment = endpoint(async (req, res) => {
  const body = text(req.body?.body, 10000, true);
  const internal = req.body.internal === true;
  const { user } = req;
  check(!internal || user.role !== 'client', 'Недостаточно прав', 403);
  const comment = await transaction(async db => {
    const task = await loadTask(db, user, req.params.id, true);
    const [result] = await db.query('INSERT INTO comments (task_id, user_id, body, internal) VALUES (?, ?, ?, ?)',
      [task.id, user.id, body, internal]);
    if (!internal && user.role !== 'client' && !task.first_reply_at) {
      await db.query('UPDATE tasks SET first_reply_at = NOW() WHERE id = ?', [task.id]);
    }
    await record(db, task, user, 'comment', { id: result.insertId }, internal,
      internal ? 'Внутренняя заметка' : 'Новый комментарий');
    const [[saved]] = await db.query('SELECT * FROM comments WHERE id = ?', [result.insertId]);
    return { ...saved, user_name: user.name, user_role: user.role };
  });
  res.status(201).json({ comment });
});
