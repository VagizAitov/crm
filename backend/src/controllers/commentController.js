import { pool } from '../db.js';
import { logAction } from '../middleware/logAction.js';
import { canView } from './taskController.js';

// Загружает заявку и проверяет, что пользователь имеет к ней доступ.
// Возвращает task при успехе, либо null (ответ клиенту уже отправлен).
async function loadViewableTask(taskId, user, res) {
  const [rows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
  const task = rows[0];
  if (!task) {
    res.status(404).json({ message: 'Заявка не найдена' });
    return null;
  }
  if (!canView(task, user)) {
    res.status(403).json({ message: 'Нет доступа к этой заявке' });
    return null;
  }
  return task;
}

// GET /api/tasks/:id/comments
export async function listComments(req, res) {
  const taskId = Number(req.params.id);
  try {
    const task = await loadViewableTask(taskId, req.user, res);
    if (!task) return;

    const [rows] = await pool.query(
      `SELECT cm.id, cm.body, cm.created_at, cm.user_id,
              u.name AS user_name, u.role AS user_role
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.task_id = ?
       ORDER BY cm.created_at ASC`,
      [taskId]
    );
    res.json({ comments: rows });
  } catch (err) {
    console.error('Ошибка получения комментариев:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// POST /api/tasks/:id/comments — любой, кто имеет доступ к заявке (в т.ч. клиент)
export async function addComment(req, res) {
  const taskId = Number(req.params.id);
  const { body } = req.body || {};

  if (!body || !body.trim()) {
    return res.status(400).json({ message: 'Комментарий не может быть пустым' });
  }

  try {
    const task = await loadViewableTask(taskId, req.user, res);
    if (!task) return;

    const [result] = await pool.query(
      'INSERT INTO comments (task_id, user_id, body) VALUES (?, ?, ?)',
      [taskId, req.user.id, body.trim()]
    );
    await logAction({
      userId: req.user.id,
      action: 'add_comment',
      entity: 'task',
      entityId: taskId,
      details: { comment_id: result.insertId },
    });

    const [rows] = await pool.query(
      `SELECT cm.id, cm.body, cm.created_at, cm.user_id,
              u.name AS user_name, u.role AS user_role
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.id = ?`,
      [result.insertId]
    );
    res.status(201).json({ comment: rows[0] });
  } catch (err) {
    console.error('Ошибка добавления комментария:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}
