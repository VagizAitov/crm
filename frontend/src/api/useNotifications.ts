import { useEffect } from 'react';
import { useResource } from './useResource';

interface Notice {
  id: number;
  task_id: number;
  title: string;
  message: string;
  created_at: string;
  due_date: string | null;
  is_read: number;
}

export function useNotifications() {
  const { data, refresh, error } = useResource<{ items: Notice[] }>('/notifications');
  useEffect(() => {
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    window.addEventListener('notifications-changed', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('notifications-changed', refresh);
    };
  }, [refresh]);
  return { items: data?.items, error };
}
