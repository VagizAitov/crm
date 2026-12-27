import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import {
  ACTION_LABELS,
  describeLog,
  PRIORITY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type CategoryPoint,
  type LogEntry,
  type Role,
  type Stats,
} from '../types';
import {
  BarChart,
  ChartCard,
  DonutChart,
  HBarChart,
  LineChart,
  StatCard,
} from '../components/charts';
import { PALETTE, useDailySeries } from '../components/chartData';

import { Tasks } from './Tasks';

type Tab = 'dashboard' | 'tasks' | 'logs';

export function Admin() {
  const [tab, setTab] = useState<Tab>('dashboard');

  return (
    <div className="page">
      <h1>Админ-панель</h1>
      <div className="tabs">
        <button
          className={`tab ${tab === 'dashboard' ? 'tab-active' : ''}`}
          onClick={() => setTab('dashboard')}
        >
          Дашборд
        </button>
        <button
          className={`tab ${tab === 'tasks' ? 'tab-active' : ''}`}
          onClick={() => setTab('tasks')}
        >
          Заявки
        </button>
        <button
          className={`tab ${tab === 'logs' ? 'tab-active' : ''}`}
          onClick={() => setTab('logs')}
        >
          Логи
        </button>
      </div>

      {tab === 'dashboard' && <AdminDashboard />}
      {tab === 'tasks' && <Tasks embedded />}
      {tab === 'logs' && <AdminLogs />}
    </div>
  );
}

// ---- Вкладка «Дашборд» ---------------------------------------------------

// Переводим системные ярлыки категорий (status/priority/role/action) в русские.
function relabel(data: CategoryPoint[], dict: Record<string, string>): CategoryPoint[] {
  return data.map((d) => ({ label: dict[d.label] ?? d.label, value: d.value }));
}

function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .get('/stats')
      .then((res) => {
        if (alive) setStats(res.data);
      })
      .catch((err) => {
        if (alive) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <p className="muted">Загрузка статистики…</p>;
  if (error) return <div className="alert">{error}</div>;
  if (!stats) return null;

  return <DashboardView stats={stats} />;
}

function DashboardView({ stats }: { stats: Stats }) {
  const created = useDailySeries(stats.tasksCreatedDaily);
  const completed = useDailySeries(stats.tasksCompletedDaily);
  const registrations = useDailySeries(stats.registrationsDaily);
  const comments = useDailySeries(stats.commentsDaily);
  const activity = useDailySeries(stats.activityDaily);

  const t = stats.totals;
  const completionRate = t.totalTasks
    ? Math.round((t.doneTasks / t.totalTasks) * 100)
    : 0;

  const statusData = useMemo(
    () => relabel(stats.tasksByStatus, STATUS_LABELS),
    [stats.tasksByStatus]
  );
  const priorityData = useMemo(
    () => relabel(stats.tasksByPriority, PRIORITY_LABELS),
    [stats.tasksByPriority]
  );
  const roleData = useMemo(
    () => relabel(stats.usersByRole, ROLE_LABELS as Record<Role, string>),
    [stats.usersByRole]
  );
  const actionData = useMemo(
    () => relabel(stats.actionsByType, ACTION_LABELS),
    [stats.actionsByType]
  );

  return (
    <div className="dashboard">
      <div className="stat-grid">
        <StatCard label="Среднее время до первого ответа" value={stats.replySeconds === null ? '—' :
          stats.replySeconds < 60 ? stats.replySeconds + ' с' : Math.round(stats.replySeconds / 60) + ' мин'} />
        <StatCard label={`Закрыто в срок (${stats.onTime} из ${stats.timed})`}
          value={stats.timed ? Math.round(stats.onTime / stats.timed * 100) + '%' : '—'} />
        <StatCard label="Всего заявок" value={t.totalTasks} accent={PALETTE[0]} />
        <StatCard label="Выполнено" value={t.doneTasks} accent={PALETTE[1]} />
        <StatCard label="В работе" value={t.inProgressTasks} accent={PALETTE[2]} />
        <StatCard label="Новые" value={t.newTasks} />
        <StatCard label="% выполнения" value={`${completionRate}%`} accent={PALETTE[1]} />
        <StatCard label="Срочные открытые" value={t.openHighTasks} accent={PALETTE[3]} />
        <StatCard label="Пользователей" value={t.totalUsers} accent={PALETTE[4]} />
        <StatCard label="Комментариев" value={t.totalComments} accent={PALETTE[5]} />
        <StatCard label="Активны сегодня" value={t.activeToday} accent={PALETTE[6]} />
      </div>

      <div className="chart-grid">
        <ChartCard title="Создано заявок по дням" subtitle="за 30 дней">
          <LineChart data={created} color={PALETTE[0]} />
        </ChartCard>
        <ChartCard title="Выполнено заявок по дням" subtitle="за 30 дней">
          <LineChart data={completed} color={PALETTE[1]} />
        </ChartCard>
        <ChartCard title="Активность пользователей" subtitle="все действия, 30 дней">
          <BarChart data={activity} color={PALETTE[4]} />
        </ChartCard>
        <ChartCard title="Комментарии по дням" subtitle="за 30 дней">
          <BarChart data={comments} color={PALETTE[5]} />
        </ChartCard>
        <ChartCard title="Регистрации по дням" subtitle="за 30 дней">
          <LineChart data={registrations} color={PALETTE[6]} />
        </ChartCard>

        <ChartCard title="Заявки по статусам">
          <DonutChart data={statusData} />
        </ChartCard>
        <ChartCard title="Заявки по приоритетам">
          <DonutChart data={priorityData} />
        </ChartCard>
        <ChartCard title="Пользователи по ролям">
          <DonutChart data={roleData} />
        </ChartCard>

        <ChartCard title="Действия в системе" subtitle="по типам">
          <HBarChart data={actionData} />
        </ChartCard>
        <ChartCard title="Загрузка исполнителей" subtitle="открытые заявки">
          <HBarChart data={stats.workload} />
        </ChartCard>
        <ChartCard title="Топ исполнителей" subtitle="по выполненным заявкам">
          <HBarChart data={stats.topExecutors} />
        </ChartCard>
        <ChartCard title="Топ постановщиков" subtitle="по созданным заявкам">
          <HBarChart data={stats.topCreators} />
        </ChartCard>
        <ChartCard title="Заявки по клиентам">
          <HBarChart data={stats.tasksByClient} />
        </ChartCard>
      </div>
    </div>
  );
}

const PAGE_SIZE = 50;

function AdminLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Актуальные значения для замыкания в IntersectionObserver.
  const loadingRef = useRef(false);
  const cursorRef = useRef<number | null>(null);
  const hasMoreRef = useRef(true);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError('');
    try {
      const params: Record<string, number> = { limit: PAGE_SIZE };
      if (cursorRef.current) params.beforeId = cursorRef.current;
      const res = await api.get('/logs', { params });
      const { logs: batch, nextCursor, hasMore: more } = res.data;
      setLogs((prev) => [...prev, ...batch]);
      cursorRef.current = nextCursor;
      setHasMore(more);
      hasMoreRef.current = more;
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  // Подгрузка при появлении «маячка» в зоне видимости.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  return (
    <div className="page">
      {error && <div className="alert">{error}</div>}
      {logs.length === 0 && !loading ? (
        <p className="muted">Записей пока нет.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Пользователь</th>
              <th>Действие</th>
              <th>Детали</th>
              <th>Время</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td>
                  {log.user_name || <span className="muted">—</span>}
                  {log.user_email && <div className="muted">{log.user_email}</div>}
                </td>
                <td>{ACTION_LABELS[log.action] || log.action}</td>
                <td className="muted">{describeLog(log)}</td>
                <td>{new Date(log.created_at).toLocaleString('ru-RU')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Маячок для бесконечной подгрузки */}
      <div ref={sentinelRef} className="scroll-sentinel">
        {loading && <span className="muted">Загрузка…</span>}
        {!hasMore && logs.length > 0 && <span className="muted">Больше записей нет.</span>}
      </div>
    </div>
  );
}
