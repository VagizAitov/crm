import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { logEvent } from '../api/activityLog';
import { useAuth } from '../auth/AuthContext';

// Достаёт понятную подпись кликнутого элемента.
function elementLabel(el: HTMLElement): string | null {
  const target = el.closest('button, a, [role="button"], [data-log-label]') as HTMLElement | null;
  if (!target) return null;
  const explicit = target.getAttribute('data-log-label');
  if (explicit) return explicit;
  const aria = target.getAttribute('aria-label');
  if (aria) return aria.trim();
  const text = target.textContent?.trim();
  if (text) return text.slice(0, 80);
  const title = target.getAttribute('title');
  return title ? title.trim() : null;
}

// Логирует навигацию пользователя и клики по интерактивным элементам.
// Монтируется один раз внутри защищённого layout (только для вошедших).
export function ActivityLogger() {
  const location = useLocation();
  const { user } = useAuth();
  const lastPath = useRef<string | null>(null);

  // Переход по страницам — логируем при каждой смене пути.
  useEffect(() => {
    if (!user) return;
    const path = location.pathname + location.search;
    if (lastPath.current === path) return; // защита от повторов (StrictMode и т.п.)
    lastPath.current = path;
    logEvent('navigate', { path });
  }, [location.pathname, location.search, user]);

  // Клики по кнопкам/ссылкам — глобальный перехватчик в фазе всплытия.
  useEffect(() => {
    if (!user) return;
    function onClick(e: MouseEvent) {
      const label = elementLabel(e.target as HTMLElement);
      if (!label) return;
      logEvent('click', { path: window.location.pathname, label });
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [user]);

  return null;
}
