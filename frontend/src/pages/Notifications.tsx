import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';

import { useNotifications } from '../api/useNotifications';

export function Notifications() {
  const { items, error } = useNotifications();
  const [failure, setFailure] = useState('');
  async function mark(id: number | 'all') {
    try {
      await api.patch('/notifications/' + id);
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  }

  return <section className="page">
    <div className="actions spread">
      <h1>Уведомления</h1>
      {items?.some(item => !item.is_read) && <button className="btn btn-ghost" onClick={() => mark('all')}>Прочитать все</button>}
    </div>
    {(error || failure) && <div className="alert">{error || failure}</div>}
    {items?.length === 0 && <span className="muted">Уведомлений нет</span>}
    {items?.map(item => <article key={item.id} className={'card actions spread ' + (item.is_read ? '' : 'unread')}>
      <div>
        <Link to={'/tasks/' + item.task_id} onClick={() => { if (!item.is_read) void mark(item.id); }}>#{item.task_id} {item.title}</Link>
        <div>{item.message}{item.due_date && ' · Срок ' + item.due_date.split('-').reverse().join('.')}</div>
        <small className="muted">{new Date(item.created_at).toLocaleString('ru-RU')}</small>
      </div>
      {!item.is_read && <button className="btn btn-ghost" onClick={() => mark(item.id)}>Прочитано</button>}
    </article>)}
  </section>;
}
