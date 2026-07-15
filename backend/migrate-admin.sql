-- Миграция: добавляет роль admin (администратор) в enum ролей пользователя.
-- Запуск: npm run migrate-admin
USE crm;

ALTER TABLE users
  MODIFY COLUMN role ENUM('creator', 'executor', 'client', 'admin') NOT NULL DEFAULT 'creator';
