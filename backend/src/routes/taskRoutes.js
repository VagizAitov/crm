import express, { Router } from 'express';
import { listTasks, getTask, createTask, updateTask, deleteTask, loadTask, record } from '../controllers/taskController.js';
import { listComments, addComment } from '../controllers/commentController.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { pool } from '../db.js';
import { check, endpoint, text, transaction, id } from '../http.js';

const router = Router();
router.use(auth);
router.get('/', listTasks);
router.post('/', requireRole('creator', 'admin', 'client'), createTask);
router.get('/:id', getTask);
router.patch('/:id', updateTask);
router.delete('/:id', requireRole('creator', 'admin'), deleteTask);
router.get('/:id/comments', listComments);
router.post('/:id/comments', addComment);

router.get('/:id/activity', endpoint(async (req, res) => {
  const task = await loadTask(pool, req.user, req.params.id);
  const [events] = await pool.query(`
    SELECT e.id, e.kind, e.details, e.created_at, u.name AS user_name
    FROM task_events e LEFT JOIN users u ON u.id = e.user_id
    WHERE e.task_id = ? AND (e.internal = 0 OR ?) ORDER BY e.created_at DESC, e.id DESC
  `, [task.id, req.user.role !== 'client']);
  const [files] = await pool.query(`
    SELECT a.id, a.name, OCTET_LENGTH(a.content) AS size, u.name AS user_name
    FROM attachments a JOIN users u ON u.id = a.user_id WHERE a.task_id = ? ORDER BY a.id
  `, [task.id]);
  const [checklist] = await pool.query('SELECT id, title, checked FROM checklist WHERE task_id = ? ORDER BY id', [task.id]);
  res.json({ events, files, checklist });
}));

router.post('/:id/files', express.raw({ type: 'application/octet-stream', limit: '8mb' }), endpoint(async (req, res) => {
  const name = text(req.query.name, 255, true);
  check(!/[\\/\x00-\x1f]/.test(name), 'Некорректное имя файла');
  check(Buffer.isBuffer(req.body) && req.body.length, 'Выберите непустой файл');
  await transaction(async db => {
    const task = await loadTask(db, req.user, req.params.id, true);
    await db.query('INSERT INTO attachments (task_id, user_id, name, content) VALUES (?, ?, ?, ?)',
      [task.id, req.user.id, name, req.body]);
    await record(db, task, req.user, 'file', { name }, false, 'Добавлен файл');
  });
  res.status(201).json({ ok: true });
}));

router.get('/:id/files/:fileId', endpoint(async (req, res) => {
  const task = await loadTask(pool, req.user, req.params.id);
  const [[file]] = await pool.query('SELECT name, content FROM attachments WHERE task_id = ? AND id = ?',
    [task.id, id(req.params.fileId)]);
  check(file, 'Файл не найден', 404);
  res.set('X-Content-Type-Options', 'nosniff').attachment(file.name).type('application/octet-stream').send(file.content);
}));

const staff = requireRole('creator', 'executor', 'admin');
router.post('/:id/checklist', staff, endpoint(async (req, res) => {
  const title = text(req.body?.title, 255, true);
  await transaction(async db => {
    const task = await loadTask(db, req.user, req.params.id, true);
    await db.query('INSERT INTO checklist (task_id, title) VALUES (?, ?)', [task.id, title]);
    await record(db, task, req.user, 'item', { title });
  });
  res.status(201).json({ ok: true });
}));

router.patch('/:id/checklist/:itemId', staff, endpoint(async (req, res) => {
  const checked = req.body?.checked;
  check(typeof checked === 'boolean', 'Укажите состояние пункта');
  await transaction(async db => {
    const task = await loadTask(db, req.user, req.params.id, true);
    const [[item]] = await db.query('SELECT * FROM checklist WHERE task_id = ? AND id = ?', [task.id, id(req.params.itemId)]);
    check(item, 'Пункт не найден', 404);
    if (Boolean(item.checked) === checked) return;
    await db.query('UPDATE checklist SET checked = ? WHERE id = ?', [checked, item.id]);
    await record(db, task, req.user, checked ? 'checked' : 'unchecked', { title: item.title });
  });
  res.json({ ok: true });
}));

router.delete('/:id/checklist/:itemId', requireRole('creator', 'admin'), endpoint(async (req, res) => {
  await transaction(async db => {
    const task = await loadTask(db, req.user, req.params.id, true);
    const [[item]] = await db.query('SELECT title FROM checklist WHERE task_id = ? AND id = ?', [task.id, id(req.params.itemId)]);
    check(item, 'Пункт не найден', 404);
    await db.query('DELETE FROM checklist WHERE id = ?', [req.params.itemId]);
    await record(db, task, req.user, 'removed', { title: item.title });
  });
  res.json({ ok: true });
}));

export default router;
