import express from 'express';
import cors from 'cors';
import 'dotenv/config';

import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import logRoutes from './routes/logRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import contacts from './routes/contacts.js';
import notifications from './routes/notifications.js';

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/stats', statsRoutes);

app.use('/api/notifications', notifications);
app.use('/api', contacts);

// Обработчик несуществующих маршрутов
app.use((req, res) => {
  res.status(404).json({ message: 'Маршрут не найден' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Запись уже существует' });
  if (error.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ message: 'Связанная запись не найдена' });
  if (error.status === 413) return res.status(413).json({ message: 'Файл превышает 8 МБ' });
  if (error.status) return res.status(error.status).json({ message: error.message });
  console.error(error.message);
  res.status(500).json({ message: 'Внутренняя ошибка сервера' });
});

const port = Number(process.env.PORT) || 4000;
export const server = app.listen(port, () => {
  console.log(`Сервер запущен на http://localhost:${port}`);
});
