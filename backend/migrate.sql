-- Миграция существующей БД: роль client, приоритет и клиент у заявок, таблица комментариев.
-- Запуск: npm run migrate
USE crm;

-- Добавляем роль client в enum
ALTER TABLE users
  MODIFY COLUMN role ENUM('creator', 'executor', 'client') NOT NULL DEFAULT 'creator';

-- Приоритет и клиент у заявок
ALTER TABLE tasks
  ADD COLUMN priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium' AFTER status,
  ADD COLUMN client_id INT NULL AFTER assignee_id,
  ADD CONSTRAINT fk_tasks_client FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE SET NULL;

-- Таблица комментариев
CREATE TABLE IF NOT EXISTS comments (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  task_id    INT NOT NULL,
  user_id    INT NOT NULL,
  body       TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comments_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE INDEX idx_tasks_client  ON tasks(client_id);
CREATE INDEX idx_comments_task ON comments(task_id);
