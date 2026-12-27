import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useResource } from '../api/useResource';
import { getErrorMessage } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { TaskForm } from '../components/TaskForm';
import { PRIORITY_LABELS, STATUS_LABELS, type Task, type TaskStatus } from '../types';

const queues = { all: 'Все', today: 'На сегодня', overdue: 'Просрочено', unassigned: 'Без исполнителя' };

function queueMatches(task: Task, queue: string) {
  if (queue === 'all') return true;
  if (task.status === 'done') return false;
  if (queue === 'unassigned') return !task.assignee_id;
  if (queue === 'today') return task.due_date === task.today;
  return !!task.due_date && task.due_date < task.today;
}

function Deadline({ task }: { task: Task }) {
  if (!task.due_date) return <span className="muted">Без срока</span>;
  return <span className={queueMatches(task, 'overdue') ? 'overdue' : ''}>
    {task.due_date.split('-').reverse().join('.')}
  </span>;
}

function Status({ task, change, disabled }: { task: Task; change: (task: Task, status: TaskStatus) => void; disabled: boolean }) {
  if (!task.allowed.length) return <span className={'badge badge-' + task.status}>{STATUS_LABELS[task.status]}</span>;
  return <select value={task.status} disabled={disabled} aria-label={'Статус заявки ' + task.id}
    onChange={event => change(task, event.target.value as TaskStatus)}>
    {[task.status, ...task.allowed].map(key => <option value={key} key={key}>{STATUS_LABELS[key]}</option>)}
  </select>;
}

export function Tasks({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.has('customer'));
  const [error, setError] = useState('');
  const [pending, setPending] = useState<number>();
  const [dragged, setDragged] = useState<Task>();
  const { data, setData, refresh, error: loadError } = useResource<{ tasks: Task[] }>('/tasks?all=1');
  const tasks = data?.tasks ?? [];
  const board = params.get('view') === 'board';
  const queue = params.get('queue') || 'all';
  const query = (params.get('q') || '').trim().toLowerCase();
  const filtered = tasks.filter(task =>
    queueMatches(task, queue) &&
    (!params.get('status') || task.status === params.get('status')) &&
    (!params.get('priority') || task.priority === params.get('priority')) &&
    (!params.get('date') || task.due_date === params.get('date')) &&
    (!query || String(task.id) === query.replace(/^#/, '') ||
      task.title.toLowerCase().includes(query) || task.client_name?.toLowerCase().includes(query))
  );

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  async function change(task: Task, status: TaskStatus) {
    setError('');
    setPending(task.id);
    try {
      const response = await api.patch<{ task: Task }>('/tasks/' + task.id, { status, version: task.version });
      setData(previous => previous && {
        tasks: previous.tasks.map(row => row.id === task.id ? response.data.task : row),
      });
    } catch (err) {
      setError(getErrorMessage(err));
      refresh();
    } finally {
      setPending(undefined);
    }
  }

  const client = user?.role === 'client';
  const columns = (Object.keys(STATUS_LABELS) as TaskStatus[]).filter(key => !params.get('status') || key === params.get('status'));
  return <section className="page">
    <div className="actions spread">
      {!embedded && <h1>{client ? 'Мои заявки' : 'Рабочий стол'}</h1>}
      <div className="actions">
        <button className={'tab ' + (!board ? 'tab-active' : '')} onClick={() => set('view', '')}>Таблица</button>
        <button className={'tab ' + (board ? 'tab-active' : '')} onClick={() => set('view', 'board')}>Канбан</button>
        {user?.role !== 'executor' && <button className="btn btn-primary" onClick={() => setCreating(true)}>+ Новая заявка</button>}
      </div>
    </div>
    {creating && <TaskForm customerId={params.get('customer') ?? undefined}
      onCancel={() => { setCreating(false); set('customer', ''); }}
      onSave={task => navigate('/tasks/' + task.id)} />}
    <div className="actions">
      {Object.entries(queues).map(([key, label]) => <button key={key}
        className={'queue ' + (queue === key ? 'selected' : '')} onClick={() => set('queue', key)}>
        {label} <strong>{tasks.filter(t => queueMatches(t, key)).length}</strong>
      </button>)}
    </div>
    <div className="filters">
      <input type="search" aria-label="Поиск заявок" placeholder="Номер, название или клиент"
        value={params.get('q') || ''} onChange={e => set('q', e.target.value)} />
      <select aria-label="Статус" value={params.get('status') || ''} onChange={e => set('status', e.target.value)}>
        <option value="">Все статусы</option>
        {Object.entries(STATUS_LABELS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
      <select aria-label="Приоритет" value={params.get('priority') || ''} onChange={e => set('priority', e.target.value)}>
        <option value="">Все приоритеты</option>
        {Object.entries(PRIORITY_LABELS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
      <input aria-label="Срок" type="date" value={params.get('date') || ''} onChange={e => set('date', e.target.value)} />
      <button className="btn btn-ghost" onClick={() => setParams(board ? { view: 'board' } : {})}>Сбросить</button>
    </div>
    {(error || loadError) && <div className="alert">{error || loadError}</div>}
    {!data && !loadError && <p>Загрузка…</p>}
    {data && !filtered.length && <p className="muted">Заявок нет</p>}
    {board ? <div className="board">
      {columns.map(key => <section key={key} className={'lane ' + (dragged?.allowed.includes(key) ? 'target' : '')}
        onDragOver={e => { if (dragged?.allowed.includes(key)) e.preventDefault(); }}
        onDrop={e => {
          e.preventDefault();
          if (dragged?.allowed.includes(key)) void change(dragged, key);
          setDragged(undefined);
        }}>
        <h2>{STATUS_LABELS[key]} · {filtered.filter(t => t.status === key).length}</h2>
        {filtered.filter(t => t.status === key).map(task => <article key={task.id} className="card ticket"
          draggable={task.allowed.length > 0 && pending !== task.id} onDragStart={() => setDragged(task)} onDragEnd={() => setDragged(undefined)}>
          <Link to={'/tasks/' + task.id}>#{task.id} {task.title}</Link>
          <span>{task.client_name || 'Без клиента'}</span>
          <span className="muted">{task.assignee_name || 'Без исполнителя'}</span>
          <div className="actions spread">
            <span className={'badge badge-priority-' + task.priority}>{PRIORITY_LABELS[task.priority]}</span>
            <Deadline task={task} />
          </div>
          {task.allowed.length > 0 && <Status task={task} change={change} disabled={pending === task.id} />}
        </article>)}
      </section>)}
    </div> : <div className="scroll">
      <table className="table">
        <thead><tr><th>Заявка</th><th>Клиент</th><th>Исполнитель</th><th>Приоритет</th><th>Срок</th><th>Статус</th></tr></thead>
        <tbody>{filtered.map(task => <tr key={task.id}>
          <td><Link to={'/tasks/' + task.id}>#{task.id} {task.title}</Link></td>
          <td>{task.client_name || '—'}</td><td>{task.assignee_name || '—'}</td>
          <td><span className={'badge badge-priority-' + task.priority}>{PRIORITY_LABELS[task.priority]}</span></td>
          <td><Deadline task={task} /></td>
          <td><Status task={task} change={change} disabled={pending === task.id} /></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
