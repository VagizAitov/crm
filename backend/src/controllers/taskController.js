import { pool } from '../db.js';
import { logAction } from '../middleware/logAction.js';

const VALID_STATUSES = ['new', 'in_progress', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

// Заявка со связанными именами постановщика, исполнителя и клиента.
const SELECT_TASK = `
  SELECT t.*,
         c.name AS creator_name,
         a.name AS assignee_name,
         cl.name AS client_name
  FROM tasks t
  JOIN users c ON c.id = t.creator_id
  LEFT JOIN users a ON a.id = t.assignee_id
  LEFT JOIN users cl ON cl.id = t.client_id
`;

// Имеет ли пользователь доступ к заявке (просмотр).
function canView(task, user) {
  if (user.role === 'admin') return true;
  if (user.role === 'creator') return task.creator_id === user.id;
  if (user.role === 'executor') return task.assignee_id === user.id;
  if (user.role === 'client') return task.client_id === user.id;
  return false;
}

// GET /api/tasks
// admin видит все; creator — созданные им, executor — назначенные, client — где он клиент.
export async function listTasks(req, res) {
  try {
    const { id, role } = req.user;
    if (role === 'admin') {
      // Курсорная пагинация (beforeId) для «бесконечной» подгрузки на фронте.
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const beforeId = Number(req.query.beforeId) || null;
      const params = [];
      let whereSql = '';
      if (beforeId) {
        whereSql = 'WHERE t.id < ?';
        params.push(beforeId);
      }
      // Берём limit + 1, чтобы понять, есть ли ещё записи дальше.
      params.push(limit + 1);
      const [rows] = await pool.query(
        `${SELECT_TASK} ${whereSql} ORDER BY t.id DESC LIMIT ?`,
        params
      );
      const hasMore = rows.length > limit;
      const tasks = hasMore ? rows.slice(0, limit) : rows;
      const nextCursor = hasMore ? tasks[tasks.length - 1].id : null;
      return res.json({ tasks, hasMore, nextCursor });
    }
    const column =
      role === 'executor' ? 't.assignee_id'
      : role === 'client' ? 't.client_id'
      : 't.creator_id';
    const [rows] = await pool.query(
      `${SELECT_TASK} WHERE ${column} = ? ORDER BY t.created_at DESC`,
      [id]
    );
    res.json({ tasks: rows });
  } catch (err) {
    console.error('Ошибка получения заявок:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// GET /api/tasks/:id — одна заявка (с проверкой доступа по роли)
export async function getTask(req, res) {
  const taskId = Number(req.params.id);
  try {
    const [rows] = await pool.query(`${SELECT_TASK} WHERE t.id = ?`, [taskId]);
    const task = rows[0];
    if (!task) {
      return res.status(404).json({ message: 'Заявка не найдена' });
    }
    if (!canView(task, req.user)) {
      return res.status(403).json({ message: 'Нет доступа к этой заявке' });
    }
    res.json({ task });
  } catch (err) {
    console.error('Ошибка получения заявки:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// Проверяет, что указанный пользователь существует и имеет нужную роль.
async function userHasRole(userId, role) {
  const [rows] = await pool.query('SELECT id FROM users WHERE id = ? AND role = ?', [userId, role]);
  return rows.length > 0;
}

// POST /api/tasks — только постановщик
export async function createTask(req, res) {
  const { title, description, assignee_id, client_id, priority } = req.body || {};

  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Укажите название заявки' });
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ message: 'Некорректный приоритет' });
  }

  try {
    let assigneeId = null;
    if (assignee_id) {
      if (!(await userHasRole(assignee_id, 'executor'))) {
        return res.status(400).json({ message: 'Указанный исполнитель не найден' });
      }
      assigneeId = assignee_id;
    }

    let clientId = null;
    if (client_id) {
      if (!(await userHasRole(client_id, 'client'))) {
        return res.status(400).json({ message: 'Указанный клиент не найден' });
      }
      clientId = client_id;
    }

    const [result] = await pool.query(
      'INSERT INTO tasks (title, description, priority, creator_id, assignee_id, client_id) VALUES (?, ?, ?, ?, ?, ?)',
      [title.trim(), description || null, priority || 'medium', req.user.id, assigneeId, clientId]
    );

    await logAction({
      userId: req.user.id,
      action: 'create_task',
      entity: 'task',
      entityId: result.insertId,
      details: { title: title.trim(), assignee_id: assigneeId, client_id: clientId, priority: priority || 'medium' },
    });

    const [rows] = await pool.query(`${SELECT_TASK} WHERE t.id = ?`, [result.insertId]);
    res.status(201).json({ task: rows[0] });
  } catch (err) {
    console.error('Ошибка создания заявки:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// PATCH /api/tasks/:id
// Постановщик может менять всё; исполнитель — только статус своей заявки. Клиент — ничего.
export async function updateTask(req, res) {
  const taskId = Number(req.params.id);
  const { title, description, status, assignee_id, client_id, priority } = req.body || {};

  try {
    const [rows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
    const task = rows[0];
    if (!task) {
      return res.status(404).json({ message: 'Заявка не найдена' });
    }

    const { id: userId, role } = req.user;

    if (role === 'executor') {
      // Исполнитель может менять только статус и только у своей заявки.
      if (task.assignee_id !== userId) {
        return res.status(403).json({ message: 'Это не ваша заявка' });
      }
      if (!status || !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Укажите корректный статус' });
      }
      await pool.query('UPDATE tasks SET status = ? WHERE id = ?', [status, taskId]);
    } else if (role === 'creator' || role === 'admin') {
      // Постановщик управляет только своими заявками; администратор — любыми.
      if (role === 'creator' && task.creator_id !== userId) {
        return res.status(403).json({ message: 'Это не ваша заявка' });
      }
      if (status && !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Некорректный статус' });
      }
      if (priority && !VALID_PRIORITIES.includes(priority)) {
        return res.status(400).json({ message: 'Некорректный приоритет' });
      }
      if (assignee_id && !(await userHasRole(assignee_id, 'executor'))) {
        return res.status(400).json({ message: 'Указанный исполнитель не найден' });
      }
      if (client_id && !(await userHasRole(client_id, 'client'))) {
        return res.status(400).json({ message: 'Указанный клиент не найден' });
      }
      await pool.query(
        `UPDATE tasks SET
           title = COALESCE(?, title),
           description = COALESCE(?, description),
           status = COALESCE(?, status),
           priority = COALESCE(?, priority),
           assignee_id = COALESCE(?, assignee_id),
           client_id = COALESCE(?, client_id)
         WHERE id = ?`,
        [title ?? null, description ?? null, status ?? null, priority ?? null,
         assignee_id ?? null, client_id ?? null, taskId]
      );
    } else {
      // Клиент и прочие роли изменять заявку не могут.
      return res.status(403).json({ message: 'Недостаточно прав для изменения заявки' });
    }

    await logAction({
      userId,
      action: 'update_task',
      entity: 'task',
      entityId: taskId,
      details: { status, assignee_id, client_id, priority, title },
    });

    const [updated] = await pool.query(`${SELECT_TASK} WHERE t.id = ?`, [taskId]);
    res.json({ task: updated[0] });
  } catch (err) {
    console.error('Ошибка обновления заявки:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// DELETE /api/tasks/:id — постановщик удаляет свою заявку, администратор — любую
export async function deleteTask(req, res) {
  const taskId = Number(req.params.id);

  try {
    const [rows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
    const task = rows[0];
    if (!task) {
      return res.status(404).json({ message: 'Заявка не найдена' });
    }
    if (req.user.role !== 'admin' && task.creator_id !== req.user.id) {
      return res.status(403).json({ message: 'Это не ваша заявка' });
    }

    await pool.query('DELETE FROM tasks WHERE id = ?', [taskId]);
    await logAction({ userId: req.user.id, action: 'delete_task', entity: 'task', entityId: taskId });

    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка удаления заявки:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// Экспорт для переиспользования в контроллере комментариев.
export { canView };
