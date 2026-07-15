import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { getErrorMessage } from '../api/errors';
import { ROLE_LABELS } from '../types';

export function Profile() {
  const { user, updateProfile, changePassword } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  async function handleProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      await updateProfile(name, email);
      setProfileMsg('Профиль обновлён');
    } catch (err) {
      setProfileErr(getErrorMessage(err));
    }
  }

  async function handlePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    try {
      await changePassword(currentPassword, newPassword);
      setPwMsg('Пароль изменён');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwErr(getErrorMessage(err));
    }
  }

  return (
    <div className="page">
      <h1>Профиль</h1>

      <form onSubmit={handleProfile} className="card form">
        <h2>Личные данные</h2>
        <p className="muted">Роль: {user ? ROLE_LABELS[user.role] : ''}</p>
        {profileErr && <div className="alert">{profileErr}</div>}
        {profileMsg && <div className="notice">{profileMsg}</div>}
        <label>
          Имя
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <button type="submit" className="btn btn-primary">Сохранить</button>
      </form>

      <form onSubmit={handlePassword} className="card form">
        <h2>Смена пароля</h2>
        {pwErr && <div className="alert">{pwErr}</div>}
        {pwMsg && <div className="notice">{pwMsg}</div>}
        <label>
          Текущий пароль
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </label>
        <label>
          Новый пароль
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={6}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary">Изменить пароль</button>
      </form>
    </div>
  );
}
