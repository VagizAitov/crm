import { api, TOKEN_KEY } from './client';

// Отправка клиентского события в журнал (переход по странице, клик).
// «Выстрелил и забыл»: сбой логирования не должен мешать работе пользователя,
// поэтому ошибки глотаем. Без токена (гость) не логируем.
export function logEvent(action: 'navigate' | 'click', details: { path?: string; label?: string }) {
  if (!localStorage.getItem(TOKEN_KEY)) return;
  api.post('/logs', { action, details }).catch(() => {
    /* тихо игнорируем — логирование не критично */
  });
}
