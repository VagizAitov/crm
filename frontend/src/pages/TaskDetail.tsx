import { useState, type FormEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client';
import { useResource } from '../api/useResource';
import { getErrorMessage } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { TaskForm } from '../components/TaskForm';
import { PRIORITY_LABELS, ROLE_LABELS, STATUS_LABELS, type Comment, type Task, type TaskStatus } from '../types';

interface Attachment { id: number; name: string; size: number; user_name: string }
interface Item { id: number; title: string; checked: number }
interface Event {
  id: number;
  kind: string;
  user_name: string;
  created_at: string;
  details: string | Record<string, unknown>;
}
interface Activity { events: Event[]; files: Attachment[]; checklist: Item[] }

const labels: Record<string, string> = {
  title: 'Название', description: 'Описание', priority: 'Приоритет', status: 'Статус',
  customer_id: 'Клиент', assignee_id: 'Исполнитель', due_date: 'Срок',
};
const eventLabels: Record<string, string> = {
  created: 'Создана заявка', comment: 'Добавлен комментарий', file: 'Добавлен файл',
  item: 'Добавлен пункт', checked: 'Выполнен пункт', unchecked: 'Возвращён пункт', removed: 'Удалён пункт',
};

function eventText(event: Event) {
  const details = typeof event.details === 'string' ? JSON.parse(event.details) : event.details;
  if (event.kind !== 'changed') return [eventLabels[event.kind], details.title, details.name].filter(Boolean).join(' · ');
  return Object.entries(details).map(([field, change]) => {
    const { from, to } = change as { from: string; to: string };
    const format = (value: string) => {
      if (!value) return '—';
      if (field === 'status') return STATUS_LABELS[value as TaskStatus];
      if (field === 'priority') return PRIORITY_LABELS[value as keyof typeof PRIORITY_LABELS];
      return value;
    };
    return field === 'description' ? 'Изменено описание' : labels[field] + ' · ' + format(from) + ' → ' + format(to);
  }).join('\n');
}

export function TaskDetail() {
  const { id } = useParams();
  return <Detail key={id} path={'/tasks/' + id} />;
}

function Detail({ path }: { path: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const current = useResource<{ task: Task }>(path);
  const comments = useResource<{ comments: Comment[] }>(path + '/comments');
  const activity = useResource<Activity>(path + '/activity');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const task = current.data?.task;
  const staff = user?.role !== 'client';
  const items = activity.data?.checklist ?? [];

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      current.refresh();
      comments.refresh();
      activity.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
      activity.refresh();
      current.refresh();
    } finally {
      setBusy(false);
    }
  }

  function post(event: FormEvent<HTMLFormElement>, endpoint: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await api.post(path + endpoint, endpoint === '/comments'
        ? { body: data.get('body'), internal: data.has('internal') }
        : { title: data.get('title') });
      form.reset();
    });
  }

  async function download(file: Attachment) {
    const response = await api.get(path + '/files/' + file.id, { responseType: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(response.data);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  if (!task || current.error) return <div className="page"><Link to="/">К заявкам</Link>{current.error || 'Загрузка…'}</div>;
  const failure = error || comments.error || activity.error;
  return <div className="page">
    <Link to="/">← Заявки</Link>
    <div className="actions spread">
      <h1>#{task.id} {task.title}</h1>
      <span className={'badge badge-' + task.status}>{STATUS_LABELS[task.status]}</span>
    </div>
    {failure && <div role="alert" className="alert">{failure}</div>}
    {editing ? <TaskForm task={task} onCancel={() => setEditing(false)} onSave={() => {
      setEditing(false);
      current.refresh();
      activity.refresh();
    }} /> : <section className="card page">
      <div className="fields">
        <span>Клиент <strong>{task.customer_id && task.manages
          ? <Link to={'/customers/' + task.customer_id}>{task.client_name}</Link> : task.client_name || '—'}</strong></span>
        <span>Автор <strong>{task.creator_name}</strong></span>
        <span>Исполнитель <strong>{task.assignee_name || 'Не назначен'}</strong></span>
        <span>Срок <strong className={task.due_date && task.due_date < task.today && task.status !== 'done' ? 'overdue' : ''}>
          {task.due_date?.split('-').reverse().join('.') || 'Без срока'}
        </strong></span>
        <span>Приоритет <strong>{PRIORITY_LABELS[task.priority]}</strong></span>
        <span>Создана <strong>{new Date(task.created_at).toLocaleString('ru-RU')}</strong></span>
      </div>
      {task.description && <div className="comment-body">{task.description}</div>}
      <div className="actions">
        {task.allowed.map(status => <button key={status} className="btn btn-primary" disabled={busy}
          onClick={() => run(() => api.patch(path, { status, version: task.version }))}>
          {status === 'review' ? 'Передать на проверку' : status === 'done' ? 'Принять результат' :
            status === 'in_progress' && task.status === 'review' ? 'Вернуть в работу' : STATUS_LABELS[status]}
        </button>)}
        {task.manages && <button className="btn btn-ghost" onClick={() => setEditing(true)}>Редактировать</button>}
        {task.canDelete && <button className="btn btn-danger" disabled={busy} onClick={() => {
          if (confirm('Удалить заявку вместе с файлами и комментариями?')) void run(async () => {
            await api.delete(path);
            navigate('/');
          });
        }}>Удалить</button>}
      </div>
    </section>}
    <div className="detail-grid">
      <div className="page">
        <section className="card page">
          <h2>Обсуждение</h2>
          {comments.data?.comments.map(c => <div key={c.id} className={'comment ' + (c.internal ? 'internal' : '')}>
            <div className="comment-head">{c.user_name} · {ROLE_LABELS[c.user_role]} · {new Date(c.created_at).toLocaleString('ru-RU')}</div>
            {c.internal === 1 && <strong>Внутренняя заметка</strong>}
            <div className="comment-body">{c.body}</div>
          </div>)}
          <form className="form-inline" onSubmit={event => post(event, '/comments')}>
            <textarea name="body" placeholder="Напишите комментарий" aria-label="Комментарий" maxLength={10000} required />
            <div className="actions spread">
              {staff && <label className="radio"><input name="internal" type="checkbox" />Внутренняя заметка</label>}
              <button className="btn btn-primary" disabled={busy}>Отправить</button>
            </div>
          </form>
        </section>
        <section className="card page">
          <h2>История изменений</h2>
          {activity.data?.events.map(event => <div className="history" key={event.id}>
            <small className="muted">{new Date(event.created_at).toLocaleString('ru-RU')} · {event.user_name}</small>
            <div className="comment-body">{eventText(event)}</div>
          </div>)}
        </section>
      </div>
      <div className="page">
        <section className="card page">
          <h2>Вложения</h2>
          {activity.data?.files.map(file => <div key={file.id}>
            <button className="file" onClick={() => run(() => download(file))}>{file.name}</button>
            <div className="muted">{Math.ceil(file.size / 1024)} КБ · {file.user_name}</div>
          </div>)}
          <label>Прикрепить файл до 8 МБ
            <input type="file" disabled={busy} onChange={event => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void run(async () => {
                await api.post(path + '/files', file, { params: { name: file.name }, headers: { 'Content-Type': 'application/octet-stream' } });
                input.value = '';
              });
            }} />
          </label>
        </section>
        {(staff || items.length > 0) && <section className="card page">
          <h2>Чек-лист · {items.filter(item => item.checked).length} из {items.length}</h2>
          {items.map(item => <div key={item.id} className="actions spread">
            <label className="radio">
              <input type="checkbox" checked={!!item.checked} disabled={busy || !staff}
                onChange={e => {
                  const checked = e.target.checked;
                  activity.setData(data => data && {
                    ...data,
                    checklist: data.checklist.map(row => row.id === item.id ? { ...row, checked: Number(checked) } : row),
                  });
                  void run(() => api.patch(path + '/checklist/' + item.id, { checked }));
                }} />
              {item.title}
            </label>
            {task.manages && <button className="btn btn-ghost" aria-label={'Удалить ' + item.title} disabled={busy}
              onClick={() => run(() => api.delete(path + '/checklist/' + item.id))}>×</button>}
          </div>)}
          {staff && <form className="form-inline" onSubmit={event => post(event, '/checklist')}>
            <input name="title" placeholder="Новый пункт" maxLength={255} required />
            <button className="btn btn-ghost" disabled={busy}>Добавить пункт</button>
          </form>}
        </section>}
      </div>
    </div>
  </div>;
}
