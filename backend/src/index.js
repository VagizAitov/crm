import express from 'express';
import cors from 'cors';
import 'dotenv/config';

import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import logRoutes from './routes/logRoutes.js';
import statsRoutes from './routes/statsRoutes.js';

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/stats', statsRoutes);

// Обработчик несуществующих маршрутов
app.use((req, res) => {
  res.status(404).json({ message: 'Маршрут не найден' });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`Сервер запущен на http://localhost:${port}`);
});
