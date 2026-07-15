import { AxiosError } from 'axios';

// Достаёт человекочитаемое сообщение об ошибке из ответа API.
export function getErrorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    return err.response?.data?.message || err.message || 'Ошибка запроса';
  }
  if (err instanceof Error) return err.message;
  return 'Неизвестная ошибка';
}
