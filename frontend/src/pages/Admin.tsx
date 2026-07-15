import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import {
  ACTION_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type LogEntry,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type User,
} from '../types';

type Tab = 'tasks' | 'logs';

export function Admin() {
  const [tab, setTab] = useState<Tab>('tasks');

  return (
    <div className="page">
      <h1>Админ-панель</h1>
      <div className="tabs">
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

      {tab === 'tasks' ? <AdminTasks /> : <AdminLogs />}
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
              <th>Объект</th>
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
                <td className="muted">
                  {log.entity ? `${log.entity} #${log.entity_id ?? ''}` : '—'}
                </td>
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
