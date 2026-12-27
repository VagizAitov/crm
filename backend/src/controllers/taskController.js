import { pool } from '../db.js';
import { check, endpoint, id, text, transaction } from '../http.js';

const priorities = ['low', 'medium', 'high'];
const transitions = {
  new: ['in_progress', 'waiting'],
  in_progress: ['waiting', 'review'],
  waiting: ['in_progress', 'review'],
  review: ['done', 'in_progress'],
  done: ['in_progress'],
};

const select = `
  SELECT t.*, c.name AS creator_name, a.name AS assignee_name,
    b.name AS client_name, b.owner_id, b.company_id, b.user_id AS account_id,
    c.role AS creator_role, NOW() AS server_time, CURDATE() AS today
  FROM tasks t JOIN users c ON c.id = t.creator_id
  LEFT JOIN users a ON a.id = t.assignee_id
  LEFT JOIN customers b ON b.id = t.customer_id
`;

export function scope(user) {
  switch (user.role) {
    case 'admin': return ['1=1', []];
    case 'creator': return ["(t.creator_id = ? OR (c.role = 'client' AND (b.owner_id = ? OR b.owner_id IS NULL)))", [user.id, user.id]];
    case 'executor': return ['t.assignee_id = ?', [user.id]];
    case 'client': return ['b.user_id = ?', [user.id]];
    default: return ['1=0', []];
  }
}

function present(task, user) {
  const manages = user.role === 'admin' || user.role === 'creator';
  let allowed = transitions[task.status] || [];
  if (user.role === 'executor') allowed = allowed.filter(status => status !== 'done' && task.status !== 'done');
  if (user.role === 'client') allowed = task.status === 'review' ? ['done', 'in_progress'] : [];
  if (user.role === 'admin' && task.status !== 'done' && !allowed.includes('done')) allowed = [...allowed, 'done'];
  const { account_id, owner_id, creator_role, server_time, ...data } = task;
  return {
    ...data, allowed, manages,
    canDelete: user.role === 'admin' || (user.role === 'creator' && task.creator_id === user.id),
  };
}

export async function findTasks(user, filters = {}) {
  const [condition, params] = scope(user);
  const where = [condition];
  for (const [field, column] of Object.entries({
    customer_id: 't.customer_id', company_id: 'b.company_id', status: 't.status',
    priority: 't.priority', beforeId: 't.id',
  })) {
    if (!filters[field]) continue;
    where.push(column + (field === 'beforeId' ? ' < ?' : ' = ?'));
    params.push(field === 'status' || field === 'priority' ? text(filters[field], 30) : id(filters[field]));
  }
  if (filters.q) {
    const term = text(filters.q, 255)?.replace(/^#/, '') || '';
    where.push('(CAST(t.id AS CHAR) = ? OR LOCATE(?, t.title) > 0 OR LOCATE(?, b.name) > 0)');
    params.push(term, term, term);
  }
  if (filters.due_date) {
    where.push('t.due_date = ?');
    params.push(date(filters.due_date));
  }
  const queues = {
    today: 't.due_date = CURDATE()', overdue: 't.due_date < CURDATE()', unassigned: 't.assignee_id IS NULL',
  };
  if (Object.hasOwn(queues, filters.queue)) where.push("t.status <> 'done'", queues[filters.queue]);
  const limit = filters.limit ? Math.min(id(filters.limit), 100) : null;
  const [rows] = await pool.query(select + ' WHERE ' + where.join(' AND ') + ' ORDER BY t.id DESC' +
    (limit ? ' LIMIT ' + (limit + 1) : ''), params);
  return rows.map(task => present(task, user));
}

export const listTasks = endpoint(async (req, res) => {
  const filters = { ...req.query };
  if (req.user.role === 'admin' && !filters.all) filters.limit ||= 50;
  const tasks = await findTasks(req.user, filters);
  const hasMore = !!filters.limit && tasks.length > Math.min(id(filters.limit), 100);
  if (hasMore) tasks.pop();
  res.json({ tasks, hasMore, nextCursor: hasMore ? tasks.at(-1).id : null });
});

export async function loadTask(db, user, key, lock = false) {
  const [condition, params] = scope(user);
  const [[task]] = await db.query(select + ' WHERE t.id = ? AND ' + condition + (lock ? ' FOR UPDATE' : ''), [id(key), ...params]);
  check(task, 'Заявка недоступна', 403);
  return task;
}

export const getTask = endpoint(async (req, res) => {
  const task = await loadTask(pool, req.user, req.params.id);
  res.json({ task: present(task, req.user) });
});

function date(value) {
  if (!value) return null;
  const parsed = new Date(value);
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && value >= '1000-01-01' &&
    !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value, 'Некорректный срок');
  return value;
}

async function fields(db, user, input, task) {
  const data = {};
  if (!task || 'title' in input) data.title = text(input.title, 255, true);
  if ('description' in input) data.description = text(input.description, 20000);
  if (user.role === 'client') {
    const [[customer]] = await db.query('SELECT id FROM customers WHERE user_id = ? FOR UPDATE', [user.id]);
    check(customer, 'Профиль клиента не найден');
    data.customer_id = customer.id;
    data.client_id = user.id;
    return data;
  }
  if ('due_date' in input) data.due_date = date(input.due_date);
  if ('priority' in input) {
    check(priorities.includes(input.priority), 'Некорректный приоритет');
    data.priority = input.priority;
  }
  if ('assignee_id' in input) {
    data.assignee_id = id(input.assignee_id);
    if (data.assignee_id) {
      const [[executor]] = await db.query("SELECT id FROM users WHERE id = ? AND role = 'executor'", [data.assignee_id]);
      check(executor, 'Исполнитель не найден');
    }
  }
  if ('customer_id' in input || 'client_id' in input) {
    const byAccount = !('customer_id' in input);
    const key = id(byAccount ? input.client_id : input.customer_id);
    const [[customer]] = await db.query('SELECT id, user_id FROM customers WHERE ' +
      (byAccount ? 'user_id' : 'id') + ' = ? FOR UPDATE', [key]);
    check(!key || customer, 'Клиент не найден');
    check(task?.creator_role !== 'client' || customer?.user_id === task.creator_id, 'Нельзя сменить автора обращения');
    data.customer_id = customer?.id ?? null;
    data.client_id = customer?.user_id ?? null;
  }
  return data;
}

export async function record(db, task, user, kind, details, internal = false, message = null) {
  await db.query('INSERT INTO task_events (task_id, user_id, kind, details, internal) VALUES (?, ?, ?, ?, ?)',
    [task.id, user.id, kind, JSON.stringify(details), internal]);
  const action = kind === 'created' ? 'create_task' : kind === 'comment' ? 'add_comment' : 'update_task';
  await db.query("INSERT INTO action_logs (user_id, action, entity, entity_id, details) VALUES (?, ?, 'task', ?, ?)",
    [user.id, action, task.id, JSON.stringify({ kind, ...details })]);
  if (!message) return;
  const recipients = new Set([task.creator_id, task.assignee_id]);
  if (!internal) recipients.add(task.account_id);
  if (task.creator_role === 'client') {
    recipients.delete(task.creator_id);
    if (task.owner_id) recipients.add(task.owner_id);
    else {
      const [staff] = await db.query("SELECT id FROM users WHERE role IN ('creator','admin')");
      staff.forEach(person => recipients.add(person.id));
    }
  }
  recipients.delete(user.id);
  for (const recipient of recipients) {
    const notice = recipient === task.assignee_id && (kind === 'created' || details.assignee_id)
      ? 'Вам назначена заявка' : message;
    if (recipient) await db.query('INSERT INTO notifications (user_id, task_id, message) VALUES (?, ?, ?)',
      [recipient, task.id, notice]);
  }
}

export const createTask = endpoint(async (req, res) => {
  const task = await transaction(async db => {
    const data = await fields(db, req.user, req.body || {});
    const [result] = await db.query('INSERT INTO tasks SET ?', [{ ...data, creator_id: req.user.id }]);
    const created = await loadTask(db, req.user, result.insertId);
    await record(db, created, req.user, 'created', { title: created.title }, false, 'Новая заявка');
    return present(created, req.user);
  });
  res.status(201).json({ task });
});

export const updateTask = endpoint(async (req, res) => {
  const task = await transaction(async db => {
    const current = await loadTask(db, req.user, req.params.id, true);
    const view = present(current, req.user);
    const input = req.body || {};
    check(input.version == null || input.version === current.version, 'Заявка изменилась. Обновите страницу', 409);
    const data = view.manages ? await fields(db, req.user, input, current) : {};
    if (!view.manages) {
      check(Object.keys(input).every(key => ['status', 'version'].includes(key)), 'Можно изменить только статус', 403);
    }
    if ('status' in input && input.status !== current.status) {
      check(view.allowed.includes(input.status), 'Этот переход недоступен', 403);
      data.status = input.status;
      data.completed_at = input.status === 'done' ? current.server_time : null;
    }
    const changes = {};
    for (const [key, value] of Object.entries(data)) {
      if (value === current[key]) delete data[key];
      else if (!['completed_at', 'client_id'].includes(key)) changes[key] = { from: current[key], to: value };
    }
    if (!Object.keys(data).length) return view;
    check(!('customer_id' in data && current.account_id), 'Заявка уже связана с личным кабинетом клиента', 409);
    await db.query('UPDATE tasks SET ?, version = version + 1 WHERE id = ?', [data, current.id]);
    const updated = await loadTask(db, req.user, current.id);
    if (changes.assignee_id) changes.assignee_id = { from: current.assignee_name, to: updated.assignee_name };
    if (changes.customer_id) changes.customer_id = { from: current.client_name, to: updated.client_name };
    if (changes.description) changes.description = { from: null, to: null };
    await record(db, updated, req.user, 'changed', changes, false, changes.assignee_id && updated.assignee_id
      ? 'Изменён исполнитель' : changes.status ? 'Изменён статус' : 'Изменена заявка');
    return present(updated, req.user);
  });
  res.json({ task });
});

export const deleteTask = endpoint(async (req, res) => {
  await transaction(async db => {
    const task = await loadTask(db, req.user, req.params.id, true);
    check(present(task, req.user).canDelete, 'Недостаточно прав', 403);
    await db.query('DELETE FROM tasks WHERE id = ?', [task.id]);
    await db.query("INSERT INTO action_logs (user_id, action, entity, entity_id) VALUES (?, 'delete_task', 'task', ?)",
      [req.user.id, task.id]);
  });
  res.json({ ok: true });
});
