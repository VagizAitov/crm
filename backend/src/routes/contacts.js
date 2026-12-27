import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { pool } from '../db.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { logAction } from '../middleware/logAction.js';
import { check, endpoint, text, id } from '../http.js';
import { findTasks } from '../controllers/taskController.js';

const router = Router();
router.use(['/customers', '/companies'], auth, requireRole('creator', 'admin'));

for (const table of ['customers', 'companies']) {
  const customer = table === 'customers';
  const columns = 'c.id, c.name, c.phone, c.email, c.notes, c.owner_id, u.name AS owner_name';
  const extra = customer ? ', c.user_id, c.company_id, b.name AS company_name, c.expires_at' : '';
  const join = customer ? 'LEFT JOIN companies b ON b.id = c.company_id' : '';
  const select = `SELECT ${columns}${extra} FROM ${table} c LEFT JOIN users u ON u.id = c.owner_id ${join}`;

  router.get('/' + table, endpoint(async (req, res) => {
    const [items] = await pool.query(select + ' ORDER BY c.name, c.id');
    res.json({ items });
  }));

  router.get('/' + table + '/:id', endpoint(async (req, res) => {
    const key = id(req.params.id);
    const [[item]] = await pool.query(select + ' WHERE c.id = ?', [key]);
    check(item, 'Карточка не найдена', 404);
    const contacts = customer ? [] : (await pool.query(
      'SELECT id, name, email, phone FROM customers WHERE company_id = ? ORDER BY name', [key]
    ))[0];
    const tasks = await findTasks(req.user, customer ? { customer_id: key } : { company_id: key });
    res.json({ item, contacts, tasks });
  }));

  const save = endpoint(async (req, res) => {
    const key = id(req.params.id);
    const body = req.body || {};
    const values = {
      name: text(body.name, customer ? 100 : 150, true),
      email: text(body.email, 255),
      phone: text(body.phone, 50),
      notes: text(body.notes, 10000),
      owner_id: id(body.owner_id),
    };
    if (customer) values.company_id = id(body.company_id);
    if (values.owner_id) {
      const [[owner]] = await pool.query("SELECT id FROM users WHERE id = ? AND role IN ('creator','admin')", [values.owner_id]);
      check(owner, 'Укажите ответственного сотрудника');
    }
    const [result] = key
      ? await pool.query('UPDATE ' + table + ' SET ? WHERE id = ?', [values, key])
      : await pool.query('INSERT INTO ' + table + ' SET ?', [values]);
    check(result.affectedRows, 'Карточка не найдена', 404);
    const entityId = key || result.insertId;
    await logAction({ userId: req.user.id, entity: table, entityId, action: key ? 'edit_contact' : 'create_contact' });
    res.status(key ? 200 : 201).json({ id: entityId });
  });
  router.post('/' + table, save);
  router.patch('/' + table + '/:id', save);
}

router.post('/customers/:id/invite', endpoint(async (req, res) => {
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  const [result] = await pool.query(`
    UPDATE customers SET invitation = ?, expires_at = NOW() + INTERVAL 48 HOUR
    WHERE id = ? AND user_id IS NULL
  `, [hash, id(req.params.id)]);
  check(result.affectedRows, 'Клиент уже подключён или карточка не найдена', 409);
  res.json({ token });
}));

export default router;
