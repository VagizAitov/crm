import { pool } from '../db.js';

// Записывает действие пользователя в таблицу action_logs.
// Не бросает исключений наружу: сбой логирования не должен ломать основной запрос.
export async function logAction({ userId = null, action, entity = null, entityId = null, details = null }) {
  try {
    await pool.query(
      'INSERT INTO action_logs (user_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, action, entity, entityId, details ? JSON.stringify(details) : null]
    );
  } catch (err) {
    console.error('Не удалось записать лог:', err.message);
  }
}
