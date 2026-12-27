import { useCallback, useEffect, useState } from 'react';
import { api } from './client';
import { getErrorMessage } from './errors';

export function useResource<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api.get<T>(path, { signal: controller.signal }).then(response => {
      setData(response.data);
      setError('');
    }).catch(err => {
      if (!controller.signal.aborted) setError(getErrorMessage(err));
    });
    return () => controller.abort();
  }, [path, revision]);

  return { data, error, refresh, setData };
}
