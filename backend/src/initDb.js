// Создаёт базу и таблицы из schema.sql.
// Запуск: npm run init-db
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

  await connection.query(sql);
  await connection.end();
  console.log('База данных и таблицы успешно созданы.');
}

main().catch((err) => {
  console.error('Ошибка инициализации БД:', err.message);
  process.exit(1);
});