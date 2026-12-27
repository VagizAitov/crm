export type Role = 'creator' | 'executor' | 'client' | 'admin';
export type TaskStatus = 'new' | 'in_progress' | 'waiting' | 'review' | 'done';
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
  customer_id: number | null;
  due_date: string | null;
  today: string;
  allowed: TaskStatus[];
  version: number;
  manages: boolean;
  canDelete: boolean;
  creator_name: string;
  assignee_name: string | null;
  client_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  owner_id: number | null;
  owner_name: string | null;
  company_id?: number | null;
  company_name?: string | null;
  user_id?: number | null;
  expires_at?: string | null;
}

export interface Comment {
  internal: number;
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
  waiting: 'Ожидает клиента',
  review: 'На проверке',
  done: 'Выполнена',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export interface CategoryPoint {
  label: string;
  value: number;
}

export interface DailyPoint {
  day: string;
  value: number;
}

export interface Stats {
  workload: CategoryPoint[];
  replySeconds: number | null;
  timed: number;
  onTime: number;
  totals: {
    totalTasks: number;
    doneTasks: number;
    inProgressTasks: number;
    newTasks: number;
    openHighTasks: number;
    totalUsers: number;
    totalComments: number;
    activeToday: number;
  };
  tasksByStatus: CategoryPoint[];
  tasksByPriority: CategoryPoint[];
  usersByRole: CategoryPoint[];
  tasksCreatedDaily: DailyPoint[];
  tasksCompletedDaily: DailyPoint[];
  registrationsDaily: DailyPoint[];
  commentsDaily: DailyPoint[];
  activityDaily: DailyPoint[];
  actionsByType: CategoryPoint[];
  topExecutors: CategoryPoint[];
  topCreators: CategoryPoint[];
  tasksByClient: CategoryPoint[];
}

export const ACTION_LABELS: Record<string, string> = {
  create_contact: 'Новая карточка',
  edit_contact: 'Изменение карточки',
  register: 'Регистрация',
  login: 'Вход',
  create_task: 'Создание заявки',
  update_task: 'Изменение заявки',
  delete_task: 'Удаление заявки',
  add_comment: 'Комментарий',
  update_profile: 'Изменение профиля',
  change_password: 'Смена пароля',
  navigate: 'Переход на страницу',
  click: 'Клик',
};

// Понятные названия путей для журнала.
const PATH_LABELS: { test: RegExp; label: string }[] = [
  { test: /^\/$/, label: 'Заявки' },
  { test: /^\/tasks\/\d+/, label: 'Карточка заявки' },
  { test: /^\/customers/, label: 'Клиенты' },
  { test: /^\/companies/, label: 'Компании' },
  { test: /^\/notifications/, label: 'Уведомления' },
  { test: /^\/logs/, label: 'Журнал действий' },
  { test: /^\/profile/, label: 'Профиль' },
  { test: /^\/admin/, label: 'Админ-панель' },
  { test: /^\/login/, label: 'Вход' },
  { test: /^\/register/, label: 'Регистрация' },
];

// Реальный путь + понятное название страницы в скобках (если известно).
function pathWithName(path: string): string {
  const clean = path.split('?')[0];
  const match = PATH_LABELS.find((p) => p.test.test(clean));
  return match ? `${clean} (${match.label})` : clean;
}

// details приходит из БД строкой JSON (mysql2 не парсит JSON-колонку) —
// приводим к объекту в обоих случаях.
function parseDetails(raw: unknown): { path?: string; label?: string } | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') return raw as { path?: string; label?: string };
  return null;
}

// Человекочитаемое описание записи журнала для отображения в таблицах.
export function describeLog(log: LogEntry): string {
  const d = parseDetails(log.details);
  if (log.action === 'navigate' && d?.path) {
    return pathWithName(d.path);
  }
  if (log.action === 'click' && d?.label) {
    const where = d?.path ? ` — ${pathWithName(d.path)}` : '';
    return `«${d.label}»${where}`;
  }
  if (log.entity) {
    return `${log.entity} #${log.entity_id ?? ''}`;
  }
  return '—';
}
