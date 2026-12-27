import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { useResource } from '../api/useResource';
import { getErrorMessage } from '../api/errors';
import { STATUS_LABELS, type Contact, type Task, type User } from '../types';

type Directory = 'customers' | 'companies';

export function Contacts({ directory }: { directory: Directory }) {
  const { user } = useAuth();
  const { id } = useParams();
  if (user?.role !== 'creator' && user?.role !== 'admin') return <Navigate to="/" replace />;
  const path = '/' + directory;
  return id ? <Card key={path + id} path={path} id={id} /> : <List key={path} path={path} />;
}

function List({ path }: { path: string }) {
  const { data, error } = useResource<{ items: Contact[] }>(path);
  const [query, setQuery] = useState('');
  const people = path === '/customers';
  const matches = data?.items.filter(item => [item.name, item.email, item.phone, item.company_name, item.owner_name]
    .some(field => field?.toLowerCase().includes(query.trim().toLowerCase())));
  return <section className="page">
    <div className="actions spread">
      <h1>{people ? 'Клиенты' : 'Компании'}</h1>
      <Link to={path + '/new'} className="btn btn-primary">{people ? '+ Новый клиент' : '+ Новая компания'}</Link>
    </div>
    <input type="search" placeholder="Поиск по имени, компании, телефону или email"
      aria-label="Поиск" value={query} onChange={event => setQuery(event.target.value)} />
    {error && <div className="alert">{error}</div>}
    <div className="scroll">
      <table className="table">
        <thead><tr><th>Название</th>{people && <th>Компания</th>}<th>Телефон</th><th>Email</th><th>Ответственный</th></tr></thead>
        <tbody>{matches?.map(c => <tr key={c.id}>
          <td><Link to={path + '/' + c.id}>{c.name}</Link></td>
          {people && <td>{c.company_name || '—'}</td>}
          <td>{c.phone || '—'}</td><td>{c.email || '—'}</td><td>{c.owner_name || '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {matches?.length === 0 && <span className="muted">Записей нет</span>}
  </section>;
}

function Card({ path, id }: { path: string; id: string }) {
  const isNew = id === 'new';
  const people = path === '/customers';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [editing, setEditing] = useState(isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invite, setInvite] = useState('');
  const [copied, setCopied] = useState(false);
  const url = path + '/' + id;
  const { data, refresh, error: loadError } = useResource<{ item: Contact; contacts: Contact[]; tasks: Task[] }>(isNew ? '' : url);
  const users = useResource<{ users: User[] }>(editing ? '/auth/users' : '');
  const companies = useResource<{ items: Contact[] }>(editing && people ? '/companies' : '');
  const item = data?.item;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (isNew) {
        const response = await api.post(path, fields);
        navigate(path + '/' + response.data.id, { replace: true });
      } else {
        await api.patch(url, fields);
        setEditing(false);
        refresh();
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function createInvite() {
    setBusy(true);
    setError('');
    try {
      const response = await api.post(url + '/invite');
      setInvite(location.origin + '/register?invite=' + response.data.token);
      setCopied(false);
      refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const failure = error || loadError || users.error || companies.error;
  const ready = users.data && (!people || companies.data);
  return <section className="page">
    <Link to={path}>← {people ? 'Клиенты' : 'Компании'}</Link>
    {failure && <div className="alert">{failure}</div>}
    {editing && ready ? <form className="card form-inline" onSubmit={save}>
      <h1>{isNew ? (people ? 'Новый клиент' : 'Новая компания') : 'Редактирование карточки'}</h1>
      <div className="fields">
        <label>{people ? 'Имя' : 'Название'}<input name="name" required maxLength={people ? 100 : 150} defaultValue={item?.name} /></label>
        <label>Телефон<input type="tel" name="phone" maxLength={50} defaultValue={item?.phone ?? ''} /></label>
        <label>Email<input type="email" name="email" maxLength={255} defaultValue={item?.email ?? ''} /></label>
        <label>Ответственный<select name="owner_id" defaultValue={item ? item.owner_id ?? '' : user?.id}>
          <option value="">Не назначен</option>
          {users.data?.users.filter(u => u.role !== 'executor').map(u => <option value={u.id} key={u.id}>{u.name}</option>)}
        </select></label>
        {people && <label>Компания<select name="company_id" defaultValue={item?.company_id ?? ''}>
          <option value="">Без компании</option>
          {companies.data?.items.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
        </select></label>}
      </div>
      <label>Заметки<textarea name="notes" maxLength={10000} defaultValue={item?.notes ?? ''} /></label>
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>Сохранить</button>
        <button className="btn btn-ghost" type="button" onClick={() => isNew ? navigate(path) : setEditing(false)}>Отмена</button>
      </div>
    </form> : editing ? !failure && <p>Загрузка…</p> : item && data && <>
      <div className="actions spread">
        <h1>{item.name}</h1>
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => setEditing(true)}>Редактировать</button>
          {people && <Link className="btn btn-primary" to={'/?customer=' + id}>+ Новая заявка</Link>}
        </div>
      </div>
      <section className="card page">
        <div className="fields">
          <span>Телефон <strong>{item.phone || '—'}</strong></span>
          <span>Email <strong>{item.email || '—'}</strong></span>
          <span>Ответственный <strong>{item.owner_name || '—'}</strong></span>
          {item.company_id && <span>Компания <Link to={'/companies/' + item.company_id}>{item.company_name}</Link></span>}
        </div>
        {item.notes && <div className="comment-body">{item.notes}</div>}
        {people && (item.user_id ? <span>Личный кабинет подключён</span> : <div className="form-inline">
          <div className="actions">
            <button className="btn btn-ghost" disabled={busy} onClick={createInvite}>
              {item.expires_at ? 'Обновить приглашение' : 'Пригласить в кабинет'}
            </button>
            {item.expires_at && <span>Ссылка действует до {new Date(item.expires_at).toLocaleString('ru-RU')}</span>}
          </div>
          {invite && <div className="actions">
            <input className="grow" readOnly aria-label="Ссылка приглашения" value={invite} onClick={e => e.currentTarget.select()} />
            <button className="btn btn-primary" onClick={() => navigator.clipboard.writeText(invite)
              .then(() => setCopied(true)).catch(() => setError('Выделите ссылку и скопируйте вручную'))}>
              {copied ? 'Скопировано' : 'Скопировать'}
            </button>
          </div>}
        </div>)}
      </section>
      {!people && <section className="card page">
        <h2>Контакты</h2>
        {data.contacts.map(c => <Link key={c.id} to={'/customers/' + c.id}>{c.name} · {c.phone || c.email || '—'}</Link>)}
        {!data.contacts.length && <span className="muted">Контактов нет</span>}
      </section>}
      <section className="card page">
        <h2>История заявок</h2>
        {data.tasks.map(task => <div className="actions spread" key={task.id}>
          <Link to={'/tasks/' + task.id}>#{task.id} {task.title}</Link>
          <span className="muted">{new Date(task.created_at).toLocaleDateString('ru-RU')}</span>
          <span className={'badge badge-' + task.status}>{STATUS_LABELS[task.status]}</span>
        </div>)}
        {!data.tasks.length && <span className="muted">Заявок нет</span>}
      </section>
    </>}
  </section>;
}
