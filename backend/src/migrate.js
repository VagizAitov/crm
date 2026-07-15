// Применяет SQL-миграцию к существующей базе.
// Запуск: npm run migrate            (применяет migrate.sql)
//         node src/migrate.js file   (применяет указанный .sql из корня backend)
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import 'dotenv/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const file = process.argv[2] || 'migrate.sql';
  const sql = await readFile(join(__dirname, '..', file), 'utf8');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  await connection.query(sql);
  await connection.end();
  console.log('Миграция успешно применена.');
}

main().catch((err) => {
  console.error('Ошибка миграции:', err.message);
  process.exit(1);
});
