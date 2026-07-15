import axios from 'axios';

export const TOKEN_KEY = 'crm_token';

// Адрес API берётся из переменной сборки VITE_API_URL.
// Если не задана — localhost для локальной разработки.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
});

// Подставляем JWT в каждый запрос.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// При 401 (протух/некорректен токен) — чистим сессию и уводим на логин.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
