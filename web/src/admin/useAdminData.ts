import { useEffect, useState } from 'react';
import { adminError } from './format';

type Answer<T> = { data?: T; response?: Response };

// loads data for an admin page, and loads it again when the key changes
export function useAdminData<T>(key: string, request: () => Promise<Answer<T>>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');

  useEffect(() => {
    let outdated = false; // a slow old answer must not replace a newer one
    request().then((answer) => {
      if (outdated) return;
      setData(answer.data);
      setError(answer.data ? '' : adminError(answer.response?.status));
    });
    return () => {
      outdated = true;
    };
  }, [key]);

  return { data, setData, error, setError };
}
