import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import { useResource } from '../api/useResource';
import { PRIORITY_LABELS, type Task, type User, type Contact } from '../types';

interface Props {
  task?: Task;
  customerId?: string;
  onSave: (task: Task) => void;
  onCancel: () => void;
}

export function TaskForm({ task, customerId, onSave, onCancel }: Props) {
  const { user } = useAuth();
  const staff = user?.role !== 'client';
  const users = useResource<{ users: User[] }>(staff ? '/auth/users' : '');
  const customers = useResource<{ items: Contact[] }>(staff ? '/customers' : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = task
        ? await api.patch('/tasks/' + task.id, { ...fields, version: task.version })
        : await api.post('/tasks', fields);
      onSave(result.data.task);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <form className="card form-inline" onSubmit={submit}>
    <h2>{task ? 'Редактирование заявки' : 'Новая заявка'}</h2>
    <label>Название<input name="title" defaultValue={task?.title} maxLength={255} required autoFocus /></label>
    <label>Описание<textarea name="description" defaultValue={task?.description ?? ''} maxLength={20000} /></label>
    {staff && customers.data && users.data && <>
      <div className="fields">
        <label>Клиент
          <select name="customer_id" disabled={!!task?.client_id} defaultValue={task?.customer_id ?? customerId ?? ''}>
            <option value="">Без клиента</option>
            {customers.data?.items.map(c => <option value={c.id} key={c.id}>
              {c.name}{c.company_name && ' · ' + c.company_name}{c.phone && ' · ' + c.phone}
            </option>)}
          </select>
        </label>
        <label>Исполнитель
          <select name="assignee_id" defaultValue={task?.assignee_id ?? ''}>
            <option value="">Без исполнителя</option>
            {users.data?.users.filter(u => u.role === 'executor').map(u => <option value={u.id} key={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label>Приоритет
          <select name="priority" defaultValue={task?.priority ?? 'medium'}>
            {Object.entries(PRIORITY_LABELS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label>Срок<input name="due_date" type="date" defaultValue={task?.due_date ?? ''} /></label>
      </div>
    </>}
    {(error || users.error || customers.error) && <div className="alert">{error || users.error || customers.error}</div>}
    <div className="actions">
      <button className="btn btn-primary" disabled={busy || (staff && (!users.data || !customers.data))}>
        {task ? 'Сохранить' : 'Создать заявку'}
      </button>
      <button className="btn btn-ghost" type="button" onClick={onCancel}>Отмена</button>
    </div>
  </form>;
}
