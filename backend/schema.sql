-- Схема базы данных CRM
-- Выполняется автоматически через `npm run init-db`, либо вручную в phpMyAdmin.

CREATE DATABASE IF NOT EXISTS crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE crm;

-- Пользователи с ролями:
--   creator  — постановщик (создаёт заявки)
--   executor — исполнитель (выполняет)
--   client   — клиент (только просмотр своей заявки + комментарии)
--   admin    — администратор (полный доступ ко всем заявкам и логам)
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('creator', 'executor', 'client', 'admin') NOT NULL DEFAULT 'creator',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Заявки
CREATE TABLE IF NOT EXISTS tasks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(255) NOT NULL,
  description TEXT,
  status      ENUM('new', 'in_progress', 'done') NOT NULL DEFAULT 'new',
  priority    ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  creator_id  INT NOT NULL,
  assignee_id INT NULL,
  client_id   INT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_creator  FOREIGN KEY (creator_id)  REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_client   FOREIGN KEY (client_id)   REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Комментарии к заявкам
CREATE TABLE IF NOT EXISTS comments (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  task_id    INT NOT NULL,
  user_id    INT NOT NULL,
  body       TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comments_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Журнал действий пользователей
CREATE TABLE IF NOT EXISTS action_logs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NULL,
  action     VARCHAR(50) NOT NULL,
  entity     VARCHAR(50) NULL,
  entity_id  INT NULL,
  details    JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_tasks_creator  ON tasks(creator_id);
CREATE INDEX idx_tasks_assignee ON tasks(assignee_id);
CREATE INDEX idx_tasks_client   ON tasks(client_id);
CREATE INDEX idx_comments_task  ON comments(task_id);
CREATE INDEX idx_logs_user      ON action_logs(user_id);
CREATE INDEX idx_logs_created   ON action_logs(created_at);
