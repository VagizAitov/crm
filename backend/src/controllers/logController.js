import { pool } from '../db.js';
import { logAction } from '../middleware/logAction.js';

// Разрешённые клиентские действия (чтобы фронт не мог писать произвольные логи).
const CLIENT_ACTIONS = ['navigate', 'click'];

// POST /api/logs — приём клиентских событий (переходы по страницам, клики по кнопкам).
export async function createClientLog(req, res) {
  const { action, details } = req.body || {};

  if (!CLIENT_ACTIONS.includes(action)) {
    return res.status(400).json({ message: 'Недопустимое действие' });
  }

  // Ограничиваем размер деталей и приводим к строке — защита от мусора.
  let safeDetails = null;
  if (details && typeof details === 'object') {
    const path = typeof details.path === 'string' ? details.path.slice(0, 255) : null;
    const label = typeof details.label === 'string' ? details.label.slice(0, 255) : null;
    safeDetails = { path, label };
  }

  await logAction({
    userId: req.user.id,
    action,
    entity: 'ui',
    entityId: null,
    details: safeDetails,
  });

  res.status(201).json({ ok: true });
}

// GET /api/logs?limit=&beforeId=
// admin видит все логи; остальные — только записи по своим действиям.
// Курсорная пагинация (beforeId) для «бесконечной» подгрузки на фронте.
export async function listLogs(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const beforeId = Number(req.query.beforeId) || null;
    const isAdmin = req.user.role === 'admin';

    const where = [];
    const params = [];

    if (!isAdmin) {
      where.push('l.user_id = ?');
      params.push(req.user.id);
    }
    if (beforeId) {
      where.push('l.id < ?');
      params.push(beforeId);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    // Берём limit + 1, чтобы понять, есть ли ещё записи дальше.
    params.push(limit + 1);

    const [rows] = await pool.query(
      `SELECT l.id, l.action, l.entity, l.entity_id, l.details, l.created_at,
              u.name AS user_name, u.email AS user_email
       FROM action_logs l
       LEFT JOIN users u ON u.id = l.user_id
       ${whereSql}
       ORDER BY l.id DESC
       LIMIT ?`,
      params
    );

    const hasMore = rows.length > limit;
    const logs = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? logs[logs.length - 1].id : null;

    res.json({ logs, hasMore, nextCursor });
  } catch (err) {
    console.error('Ошибка получения логов:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}
