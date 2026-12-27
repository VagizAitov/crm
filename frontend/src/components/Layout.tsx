import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { ROLE_LABELS } from '../types';
import { ActivityLogger } from './ActivityLogger';

import { useNotifications } from '../api/useNotifications';

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const unread = useNotifications().items?.filter(item => !item.is_read).length;
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="app">
      <ActivityLogger />
      <header className="topbar">
        <nav className="nav">
          <Link to="/" className="brand">CRM</Link>
          <Link to="/">Заявки</Link>
          {(user?.role === 'creator' || user?.role === 'admin') && <>
            <Link to="/customers">Клиенты</Link>
            <Link to="/companies">Компании</Link>
          </>}
          <Link to="/notifications">Уведомления {unread ? <strong className="count">{unread}</strong> : null}</Link>
          <Link to="/logs">Логи</Link>
          {user?.role === 'admin' && <Link to="/admin">Админ-панель</Link>}
          <Link to="/profile">Профиль</Link>
        </nav>
        <div className="user-box">
          {user && (
            <span className="user-info">
              {user.name} · {ROLE_LABELS[user.role]}
            </span>
          )}
          <button
            onClick={toggle}
            className="btn btn-icon"
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
          <button onClick={handleLogout} className="btn btn-ghost">Выйти</button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
