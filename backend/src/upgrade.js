import { readFile } from 'node:fs/promises';
import { pool } from './db.js';

export async function upgrade(connection) {
  const [[lock]] = await connection.query("SELECT GET_LOCK('crm2_upgrade', 30) AS acquired");
  if (!lock.acquired) throw new Error('Миграция уже выполняется');
  try {
    const schema = await readFile(new URL('../crm2.sql', import.meta.url), 'utf8');
    for (const statement of schema.split(';').filter(sql => sql.trim())) {
      await connection.query(statement);
    }

    const [columns] = await connection.query(
      "SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('tasks','comments','users')"
    );
    const column = (table, name) => columns.find(c => c.TABLE_NAME === table && c.COLUMN_NAME === name);
    if (!column('users', 'role').COLUMN_TYPE.includes('admin')) {
      await connection.query("ALTER TABLE users MODIFY role ENUM('creator','executor','client','admin') NOT NULL DEFAULT 'creator'");
    }
    if (!column('tasks', 'status').COLUMN_TYPE.includes('review')) {
      await connection.query("ALTER TABLE tasks MODIFY status ENUM('new','in_progress','waiting','review','done') NOT NULL DEFAULT 'new'");
    }
    const fields = {
      priority: "ENUM('low','medium','high') NOT NULL DEFAULT 'medium'",
      client_id: 'INT NULL, ADD FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE SET NULL',
      customer_id: 'INT NULL, ADD FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL',
      due_date: 'DATE NULL, ADD INDEX idx_due_date (due_date)',
      completed_at: 'DATETIME NULL',
      first_reply_at: 'DATETIME NULL',
      version: 'INT NOT NULL DEFAULT 0',
    };
    for (const [name, type] of Object.entries(fields)) {
      if (!column('tasks', name)) await connection.query('ALTER TABLE tasks ADD COLUMN ' + name + ' ' + type);
    }
    if (!column('comments', 'id')) {
      await connection.query(`
        CREATE TABLE comments (
          id INT AUTO_INCREMENT PRIMARY KEY,
          task_id INT NOT NULL,
          user_id INT NOT NULL,
          body TEXT NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
    }
    if (!column('comments', 'internal')) {
      await connection.query('ALTER TABLE comments ADD COLUMN internal BOOLEAN NOT NULL DEFAULT FALSE');
    }

    await connection.beginTransaction();
    await connection.query(`
      INSERT INTO customers (user_id, name, email)
      SELECT id, name, email FROM users WHERE role = 'client'
      ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)
    `);
    await connection.query(`
      UPDATE tasks t JOIN customers c ON c.user_id = t.client_id
      SET t.customer_id = c.id, t.updated_at = t.updated_at WHERE t.customer_id IS NULL
    `);
    await connection.query(`
      UPDATE tasks t JOIN (
        SELECT cm.task_id, MIN(cm.created_at) AS replied
        FROM comments cm JOIN users u ON u.id = cm.user_id
        WHERE u.role <> 'client' AND cm.internal = 0 GROUP BY cm.task_id
      ) replies ON replies.task_id = t.id
      SET t.first_reply_at = replies.replied, t.updated_at = t.updated_at WHERE t.first_reply_at IS NULL
    `);
    await connection.query(`
      INSERT INTO task_events (task_id, user_id, kind, details, created_at)
      SELECT t.id, t.creator_id, 'created', JSON_OBJECT('title', t.title), t.created_at
      FROM tasks t WHERE NOT EXISTS (SELECT 1 FROM task_events e WHERE e.task_id = t.id AND e.kind = 'created')
    `);
    await connection.query(`
      INSERT INTO task_events (task_id, user_id, kind, details, internal, created_at)
      SELECT cm.task_id, cm.user_id, 'comment', JSON_OBJECT('id', cm.id), cm.internal, cm.created_at
      FROM comments cm WHERE NOT EXISTS (
        SELECT 1 FROM task_events e WHERE e.task_id = cm.task_id AND e.kind = 'comment'
          AND JSON_EXTRACT(e.details, '$.id') = cm.id
      )
    `);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.query("SELECT RELEASE_LOCK('crm2_upgrade')");
  }
}

if (process.argv[1] && process.argv[1].endsWith('upgrade.js')) {
  const connection = await pool.getConnection();
  try {
    await upgrade(connection);
    console.log('Миграция CRM 2.0 завершена');
  } finally {
    connection.release();
    await pool.end();
  }
}
