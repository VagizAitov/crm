import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  type Task,
  type TaskPriority,
  type TaskStatus,
  type User,
} from '../types';
import {
  BarChart,
  ChartCard,
  DonutChart,
  HBarChart,
  LineChart,
  PALETTE,
  StatCard,
  useDailySeries,
} from '../components/charts';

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
      {tab === 'tasks' && <AdminTasks />}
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

// ---- Вкладка «Заявки» ----------------------------------------------------

function AdminTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executors, setExecutors] = useState<User[]>([]);
  const [clients, setClients] = useState<User[]>([]);
  const [editing, setEditing] = useState<Task | null>(null);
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
      const res = await api.get('/tasks', { params });
      const { tasks: batch, nextCursor, hasMore: more } = res.data;
      setTasks((prev) => [...prev, ...batch]);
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

  // Списки исполнителей/клиентов для формы редактирования — грузим один раз.
  useEffect(() => {
    api.get('/auth/users').then((res) => {
      const users: User[] = res.data.users;
      setExecutors(users.filter((u) => u.role === 'executor'));
      setClients(users.filter((u) => u.role === 'client'));
    });
  }, []);

  // Первая загрузка заявок.
  useEffect(() => {
    loadMore();
  }, [loadMore]);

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

  async function handleDelete(task: Task) {
    if (!window.confirm(`Удалить заявку «${task.title}»?`)) return;
    setError('');
    try {
      await api.delete(`/tasks/${task.id}`);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  function handleSaved(updated: Task) {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setEditing(null);
  }

  return (
    <div className="page">
      {error && <div className="alert">{error}</div>}
      {tasks.length === 0 && !loading ? (
        <p className="muted">Заявок пока нет.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Название</th>
              <th>Приоритет</th>
              <th>Статус</th>
              <th>Постановщик</th>
              <th>Исполнитель</th>
              <th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <td>{task.title}</td>
                <td>
                  <span className={`badge badge-priority-${task.priority}`}>
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </td>
                <td>
                  <span className={`badge badge-${task.status}`}>
                    {STATUS_LABELS[task.status]}
                  </span>
                </td>
                <td>{task.creator_name}</td>
                <td>{task.assignee_name || '—'}</td>
                <td className="row-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(task)}>
                    Изменить
                  </button>
                  <button className="btn btn-danger" onClick={() => handleDelete(task)}>
                    Удалить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Маячок для бесконечной подгрузки */}
      <div ref={sentinelRef} className="scroll-sentinel">
        {loading && <span className="muted">Загрузка…</span>}
        {!hasMore && tasks.length > 0 && <span className="muted">Больше заявок нет.</span>}
      </div>

      {editing && (
        <EditTaskModal
          task={editing}
          executors={executors}
          clients={clients}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

interface EditModalProps {
  task: Task;
  executors: User[];
  clients: User[];
  onClose: () => void;
  onSaved: (task: Task) => void;
}

function EditTaskModal({ task, executors, clients, onClose, onSaved }: EditModalProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [assigneeId, setAssigneeId] = useState(task.assignee_id ? String(task.assignee_id) : '');
  const [clientId, setClientId] = useState(task.client_id ? String(task.client_id) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.patch(`/tasks/${task.id}`, {
        title,
        description: description || null,
        status,
        priority,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        client_id: clientId ? Number(clientId) : null,
      });
      onSaved(res.data.task);
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleSubmit} className="form">
          <h2>Редактирование заявки</h2>
          {error && <div className="alert">{error}</div>}
          <label>
            Название
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label>
            Описание
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label>
            Статус
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </label>
          <label>
            Приоритет
            <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((p) => (
                <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
              ))}
            </select>
          </label>
          <label>
            Исполнитель
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">— Не назначен —</option>
              {executors.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.name}</option>
              ))}
            </select>
          </label>
          <label>
            Клиент
            <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">— Без клиента —</option>
              {clients.map((cl) => (
                <option key={cl.id} value={cl.id}>{cl.name}</option>
              ))}
            </select>
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Сохранение…' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---- Вкладка «Логи» (бесконечная подгрузка) ------------------------------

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

  // Первая загрузка.
  useEffect(() => {
    loadMore();
  }, [loadMore]);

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
