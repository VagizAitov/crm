// Создаёт базовую схему и применяет миграцию CRM 2.0.
// Запуск: npm run init-db
import { upgrade } from './upgrade.js';
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import 'dotenv/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const sql = await readFile(join(__dirname, '..', 'schema.sql'), 'utf8');

  // Подключаемся без выбора БД — schema.sql сам создаёт базу.
  // multipleStatements позволяет выполнить весь файл одним запросом.
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  const database = process.env.DB_NAME || 'crm';
  await connection.query(sql.replaceAll(/\bcrm\b/g, mysql.escapeId(database)));
  await upgrade(connection);
  await connection.end();
  console.log('База данных и таблицы успешно созданы.');
}

main().catch((err) => {
  console.error('Ошибка инициализации БД:', err.message);
  process.exit(1);
});
