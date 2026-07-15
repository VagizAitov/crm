import { useEffect, useState, type FormEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import {
  PRIORITY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type Comment,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type User,
} from '../types';

export function TaskDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [executors, setExecutors] = useState<User[]>([]);
  const [clients, setClients] = useState<User[]>([]);
  const [newComment, setNewComment] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const isExecutor = user?.role === 'executor';
  // Постановщик управляет только своими заявками.
  const isOwner = user?.role === 'creator' && task?.creator_id === user?.id;

  async function load() {
    try {
      const [taskRes, commentsRes] = await Promise.all([
        api.get(`/tasks/${id}`),
        api.get(`/tasks/${id}/comments`),
      ]);
      setTask(taskRes.data.task);
      setComments(commentsRes.data.comments);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Постановщику нужны списки исполнителей/клиентов для формы редактирования.
  useEffect(() => {
    if (user?.role !== 'creator') return;
    api.get('/auth/users').then((res) => {
      const users: User[] = res.data.users;
      setExecutors(users.filter((u) => u.role === 'executor'));
      setClients(users.filter((u) => u.role === 'client'));
    });
  }, [user]);

  async function handleStatusChange(status: TaskStatus) {
    setError('');
    try {
      const res = await api.patch(`/tasks/${id}`, { status });
      setTask(res.data.task);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleDelete() {
    if (!task || !window.confirm(`Удалить заявку «${task.title}»?`)) return;
    setError('');
    try {
      await api.delete(`/tasks/${id}`);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!newComment.trim()) return;
    setError('');
    try {
      const res = await api.post(`/tasks/${id}/comments`, { body: newComment });
      setComments((prev) => [...prev, res.data.comment]);
      setNewComment('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (loading) return <div className="center">Загрузка…</div>;
  if (error && !task) {
    return (
      <div className="page">
        <div className="alert">{error}</div>
        <Link to="/">← К списку заявок</Link>
      </div>
    );
  }
  if (!task) return null;

  if (editing && isOwner) {
    return (
      <EditTaskForm
        task={task}
        executors={executors}
        clients={clients}
        onCancel={() => setEditing(false)}
        onSaved={(updated) => {
          setTask(updated);
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="page">
      <Link to="/" className="muted">← К списку заявок</Link>
      <div className="card">
        <div className="detail-head">
          <h1>{task.title}</h1>
          <span className={`badge badge-priority-${task.priority}`}>
            {PRIORITY_LABELS[task.priority]}
          </span>
        </div>

        <p>{task.description || <span className="muted">Без описания</span>}</p>

        <dl className="meta">
          <div>
            <dt>Статус</dt>
            <dd>
              {isExecutor && task.assignee_id === user?.id ? (
                <select
                  value={task.status}
                  onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                >
                  {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
              ) : (
                <span className={`badge badge-${task.status}`}>{STATUS_LABELS[task.status]}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Постановщик</dt>
            <dd>{task.creator_name}</dd>
          </div>
          <div>
            <dt>Исполнитель</dt>
            <dd>{task.assignee_name || '—'}</dd>
          </div>
          <div>
            <dt>Клиент</dt>
            <dd>{task.client_name || '—'}</dd>
          </div>
        </dl>

        {isOwner && (
          <div className="detail-actions">
            <button className="btn btn-ghost" onClick={() => setEditing(true)}>
              Редактировать
            </button>
            <button className="btn btn-danger" onClick={handleDelete}>
              Удалить
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Комментарии</h2>
        {error && <div className="alert">{error}</div>}
        {comments.length === 0 ? (
          <p className="muted">Комментариев пока нет.</p>
        ) : (
          <ul className="comments">
            {comments.map((c) => (
              <li key={c.id} className="comment">
                <div className="comment-head">
                  <strong>{c.user_name}</strong>
                  <span className="muted">
                    {ROLE_LABELS[c.user_role]} · {new Date(c.created_at).toLocaleString('ru-RU')}
                  </span>
                </div>
                <div className="comment-body">{c.body}</div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddComment} className="comment-form">
          <textarea
            placeholder="Написать комментарий…"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!newComment.trim()}>
            Отправить
          </button>
        </form>
      </div>
    </div>
  );
}

interface EditFormProps {
  task: Task;
  executors: User[];
  clients: User[];
  onCancel: () => void;
  onSaved: (task: Task) => void;
}

function EditTaskForm({ task, executors, clients, onCancel, onSaved }: EditFormProps) {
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
    <div className="page">
      <form onSubmit={handleSubmit} className="card form">
        <h1>Редактирование заявки</h1>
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
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </form>
    </div>
  );
}
