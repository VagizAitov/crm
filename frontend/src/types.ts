export type Role = 'creator' | 'executor' | 'client' | 'admin';
export type TaskStatus = 'new' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  creator_id: number;
  assignee_id: number | null;
  client_id: number | null;
  creator_name: string;
  assignee_name: string | null;
  client_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: number;
  body: string;
  created_at: string;
  user_id: number;
  user_name: string;
  user_role: Role;
}

export interface LogEntry {
  id: number;
  action: string;
  entity: string | null;
  entity_id: number | null;
  details: unknown;
  created_at: string;
  user_name: string | null;
  user_email: string | null;
}

export const ROLE_LABELS: Record<Role, string> = {
  creator: 'Постановщик',
  executor: 'Исполнитель',
  client: 'Клиент',
  admin: 'Администратор',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Выполнена',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export const ACTION_LABELS: Record<string, string> = {
  register: 'Регистрация',
  login: 'Вход',
  create_task: 'Создание заявки',
  update_task: 'Изменение заявки',
  delete_task: 'Удаление заявки',
  add_comment: 'Комментарий',
  update_profile: 'Изменение профиля',
  change_password: 'Смена пароля',
};
