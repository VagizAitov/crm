import { pool } from './db.js';

export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function endpoint(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
}

export async function transaction(work) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await work(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

export function text(value, limit, required = false) {
  const result = typeof value === 'string' ? value.trim() : '';
  check(!required || result, 'Заполните обязательные поля');
  check(result.length <= limit, 'Слишком длинное значение');
  return result || null;
}

export function id(value) {
  if (value == null || value === '') return null;
  check(Number.isSafeInteger(Number(value)) && Number(value) > 0, 'Некорректный идентификатор');
  return Number(value);
}
