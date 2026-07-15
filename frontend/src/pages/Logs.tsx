import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { getErrorMessage } from '../api/errors';
import { ACTION_LABELS, type LogEntry } from '../types';

export function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/logs')
      .then((res) => setLogs(res.data.logs))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="center">Загрузка…</div>;

  return (
    <div className="page">
      <h1>Журнал действий</h1>
      {error && <div className="alert">{error}</div>}
      {logs.length === 0 ? (
        <p className="muted">Записей пока нет.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Действие</th>
              <th>Объект</th>
              <th>Время</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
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
    </div>
  );
}
