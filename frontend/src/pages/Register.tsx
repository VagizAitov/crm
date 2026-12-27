import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getErrorMessage } from '../api/errors';
import type { Role } from '../types';

export function Register() {
  const [params] = useSearchParams();
  const invitation = params.get('invite') || undefined;
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('creator');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(name, email, password, invitation ? 'client' : role, invitation);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <form onSubmit={handleSubmit} className="card form">
        <h1>{invitation ? 'Кабинет клиента' : 'Регистрация'}</h1>
        {invitation && <p>Укажите email, который вы сообщили сотруднику.</p>}
        {error && <div className="alert">{error}</div>}
        <label>
          Имя
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Пароль
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </label>
        {!invitation && <fieldset className="roles">
          <legend>Роль</legend>
          <label className="radio">
            <input
              type="radio"
              name="role"
              checked={role === 'creator'}
              onChange={() => setRole('creator')}
            />
            Постановщик (создаёт заявки)
          </label>
          <label className="radio">
            <input
              type="radio"
              name="role"
              checked={role === 'executor'}
              onChange={() => setRole('executor')}
            />
            Исполнитель (выполняет заявки)
          </label>
          <label className="radio">
            <input
              type="radio"
              name="role"
              checked={role === 'client'}
              onChange={() => setRole('client')}
            />
            Клиент (создание и просмотр своих заявок)
          </label>
        </fieldset>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Создание…' : 'Зарегистрироваться'}
        </button>
        <p className="muted">
          Уже есть аккаунт? <Link to="/login">Вход</Link>
        </p>
      </form>
    </div>
  );
}
