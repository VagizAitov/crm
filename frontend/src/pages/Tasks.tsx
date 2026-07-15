import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type Task,
  type TaskPriority,
  type User,
} from '../types';

export function Tasks() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isCreator = user?.role === 'creator';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [executors, setExecutors] = useState<User[]>([]);
  const [clients, setClients] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Поля формы создания (только для постановщика)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [clientId, setClientId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');

  async function loadTasks() {
    try {
      const res = await api.get('/tasks');
      setTasks(res.data.tasks);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadUsers() {
    const res = await api.get('/auth/users');
    const users: User[] = res.data.users;
    setExecutors(users.filter((u) => u.role === 'executor'));
    setClients(users.filter((u) => u.role === 'client'));
  }

  useEffect(() => {
    loadTasks();
    if (isCreator) loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/tasks', {
        title,
        description: description || null,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        client_id: clientId ? Number(clientId) : null,
        priority,
      });
      setTitle('');
      setDescription('');
      setAssigneeId('');
      setClientId('');
      setPriority('medium');
      await loadTasks();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (loading) return <div className="center">Загрузка…</div>;

  return (
    <div className="page">
      <h1>Заявки</h1>
      {error && <div className="alert">{error}</div>}

      {isCreator && (
        <form onSubmit={handleCreate} className="card form-inline">
          <h2>Новая заявка</h2>
          <input
            placeholder="Название"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <textarea
            placeholder="Описание"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="form-row">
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
            <label>
              Приоритет
              <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                {(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((p) => (
                  <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className="btn btn-primary">Создать</button>
        </form>
      )}

      {tasks.length === 0 ? (
        <p className="muted">Заявок пока нет.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Название</th>
              <th>Приоритет</th>
              <th>Статус</th>
              <th>{user?.role === 'client' ? 'Постановщик' : 'Клиент'}</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr
                key={task.id}
                className="row-link"
                onClick={() => navigate(`/tasks/${task.id}`)}
              >
                <td>{task.title}</td>
                <td>
                  <span className={`badge badge-priority-${task.priority}`}>
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </td>
                <td>
                  <span className={`badge badge-${task.status}`}>{STATUS_LABELS[task.status]}</span>
                </td>
                <td>{user?.role === 'client' ? task.creator_name : (task.client_name || '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
