import { pool } from '../db.js';

// GET /api/stats — сводная статистика для дашборда администратора.
// Возвращает набор агрегатов одним ответом, чтобы фронт делал один запрос.
// Ряды «по дням» отдаём как есть (только непустые дни) — ось за 30 дней
// достраивается на клиенте, пропуски заполняются нулями.
export async function getStats(req, res) {
  try {
    const [
      [totals],
      tasksByStatus,
      tasksByPriority,
      usersByRole,
      tasksCreatedDaily,
      tasksCompletedDaily,
      registrationsDaily,
      commentsDaily,
      activityDaily,
      actionsByType,
      topExecutors,
      topCreators,
      tasksByClient,
      workload,
    ] = await Promise.all([
      // KPI-показатели одним запросом.
      pool.query(`
        SELECT
          (SELECT AVG(TIMESTAMPDIFF(SECOND,created_at,first_reply_at)) FROM tasks) AS reply_seconds,
          (SELECT COUNT(*) FROM tasks WHERE status = 'done' AND due_date IS NOT NULL AND completed_at IS NOT NULL) AS timed,
          (SELECT COUNT(*) FROM tasks WHERE status = 'done' AND DATE(completed_at) <= due_date) AS on_time,
          (SELECT COUNT(*) FROM tasks)                                        AS total_tasks,
          (SELECT COUNT(*) FROM tasks WHERE status = 'done')                  AS done_tasks,
          (SELECT COUNT(*) FROM tasks WHERE status = 'in_progress')           AS in_progress_tasks,
          (SELECT COUNT(*) FROM tasks WHERE status = 'new')                   AS new_tasks,
          (SELECT COUNT(*) FROM tasks WHERE priority = 'high' AND status <> 'done') AS open_high_tasks,
          (SELECT COUNT(*) FROM users)                                        AS total_users,
          (SELECT COUNT(*) FROM comments)                                     AS total_comments,
          (SELECT COUNT(DISTINCT user_id) FROM action_logs
             WHERE created_at >= CURDATE())                                   AS active_today
      `).then(([rows]) => rows),

      // Заявки по статусам.
      pool.query(`
        SELECT status AS label, COUNT(*) AS value
        FROM tasks GROUP BY status
      `).then(([rows]) => rows),

      // Заявки по приоритетам.
      pool.query(`
        SELECT priority AS label, COUNT(*) AS value
        FROM tasks GROUP BY priority
      `).then(([rows]) => rows),

      // Пользователи по ролям.
      pool.query(`
        SELECT role AS label, COUNT(*) AS value
        FROM users GROUP BY role
      `).then(([rows]) => rows),

      // Создано заявок по дням (30 дней).
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS value
        FROM tasks
        WHERE created_at >= (CURDATE() - INTERVAL 29 DAY)
        GROUP BY DATE(created_at) ORDER BY day
      `).then(([rows]) => rows),

      // Повторное сохранение выполненной заявки не создаёт новый переход.
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS value
        FROM task_events
        WHERE kind = 'changed' AND JSON_UNQUOTE(JSON_EXTRACT(details, '$.status.to')) = 'done'
          AND created_at >= (CURDATE() - INTERVAL 29 DAY)
        GROUP BY DATE(created_at) ORDER BY day
      `).then(([rows]) => rows),

      // Регистрации пользователей по дням.
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS value
        FROM users
        WHERE created_at >= (CURDATE() - INTERVAL 29 DAY)
        GROUP BY DATE(created_at) ORDER BY day
      `).then(([rows]) => rows),

      // Комментарии по дням.
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS value
        FROM comments
        WHERE created_at >= (CURDATE() - INTERVAL 29 DAY)
        GROUP BY DATE(created_at) ORDER BY day
      `).then(([rows]) => rows),

      // Активность (все действия из журнала) по дням.
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS value
        FROM action_logs
        WHERE created_at >= (CURDATE() - INTERVAL 29 DAY)
        GROUP BY DATE(created_at) ORDER BY day
      `).then(([rows]) => rows),

      // Действия по типам.
      pool.query(`
        SELECT action AS label, COUNT(*) AS value
        FROM action_logs
        GROUP BY action ORDER BY value DESC
      `).then(([rows]) => rows),

      // Топ исполнителей по числу выполненных заявок.
      pool.query(`
        SELECT u.name AS label, COUNT(*) AS value
        FROM tasks t JOIN users u ON u.id = t.assignee_id
        WHERE t.status = 'done'
        GROUP BY t.assignee_id, u.name
        ORDER BY value DESC LIMIT 8
      `).then(([rows]) => rows),

      // Топ постановщиков по числу созданных заявок.
      pool.query(`
        SELECT u.name AS label, COUNT(*) AS value
        FROM tasks t JOIN users u ON u.id = t.creator_id
        GROUP BY t.creator_id, u.name
        ORDER BY value DESC LIMIT 8
      `).then(([rows]) => rows),

      // Заявки по клиентам.
      pool.query(`
        SELECT u.name AS label, COUNT(*) AS value
        FROM tasks t JOIN customers u ON u.id = t.customer_id
        GROUP BY t.customer_id, u.name
        ORDER BY value DESC LIMIT 8
      `).then(([rows]) => rows),
      pool.query(`
        SELECT u.name AS label, COUNT(t.id) AS value
        FROM users u LEFT JOIN tasks t ON t.assignee_id = u.id AND t.status <> 'done'
        WHERE u.role = 'executor' GROUP BY u.id, u.name ORDER BY value DESC, u.name
      `).then(([rows]) => rows),
    ]);

    // Приводим value/дни к числам и строкам — mysql2 отдаёт count как number,
    // но day как Date; фронту удобнее ISO-строка YYYY-MM-DD.
    const normDaily = (rows) =>
      rows.map((r) => ({ day: toISODate(r.day), value: Number(r.value) }));
    const normCat = (rows) =>
      rows.map((r) => ({ label: String(r.label), value: Number(r.value) }));

    res.json({
      workload: normCat(workload),
      replySeconds: totals.reply_seconds == null ? null : Math.round(totals.reply_seconds),
      timed: Number(totals.timed),
      onTime: Number(totals.on_time),
      totals: {
        totalTasks: Number(totals.total_tasks),
        doneTasks: Number(totals.done_tasks),
        inProgressTasks: Number(totals.in_progress_tasks),
        newTasks: Number(totals.new_tasks),
        openHighTasks: Number(totals.open_high_tasks),
        totalUsers: Number(totals.total_users),
        totalComments: Number(totals.total_comments),
        activeToday: Number(totals.active_today),
      },
      tasksByStatus: normCat(tasksByStatus),
      tasksByPriority: normCat(tasksByPriority),
      usersByRole: normCat(usersByRole),
      tasksCreatedDaily: normDaily(tasksCreatedDaily),
      tasksCompletedDaily: normDaily(tasksCompletedDaily),
      registrationsDaily: normDaily(registrationsDaily),
      commentsDaily: normDaily(commentsDaily),
      activityDaily: normDaily(activityDaily),
      actionsByType: normCat(actionsByType),
      topExecutors: normCat(topExecutors),
      topCreators: normCat(topCreators),
      tasksByClient: normCat(tasksByClient),
    });
  } catch (err) {
    console.error('Ошибка получения статистики:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// Date | string -> 'YYYY-MM-DD' в локальной зоне сервера.
function toISODate(value) {
  const d = value instanceof Date ? value : new Date(value);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
