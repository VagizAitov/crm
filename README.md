# CRM

Простая CRM: регистрация/авторизация, роли (постановщик/исполнитель), заявки и журнал действий.

**Стек:** React + TypeScript + Vite (frontend) · Node.js + Express + mysql2 (backend) · MySQL (XAMPP) · JWT-авторизация.

## Требования

- Node.js 18+
- XAMPP с запущенным MySQL

## Запуск

### 1. База данных

Запустите MySQL в XAMPP (панель управления → Start напротив MySQL).

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # при необходимости отредактируйте доступы к MySQL
npm run init-db           # создаёт базу crm и таблицы
npm run dev               # сервер на http://localhost:4000
```

Настройки подключения — в `.env`. По умолчанию для XAMPP: пользователь `root`, пустой пароль.
**Важно:** замените `JWT_SECRET` на свой случайный ключ.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev               # приложение на http://localhost:5173
```

## Роли

- **Постановщик** (`creator`) — создаёт заявки, назначает исполнителя, редактирует и удаляет свои заявки.
- **Исполнитель** (`executor`) — видит назначенные ему заявки и меняет их статус (Новая → В работе → Выполнена).
- **Клиент** (`client`) — просматривает свои заявки и оставляет комментарии.
- **Администратор** (`admin`) — отдельная админ-панель: все заявки CRM (просмотр, редактирование, удаление) и полный журнал логов с подгрузкой по мере прокрутки.

Роль выбирается при регистрации.

> Если база уже создана, выполните миграцию для добавления роли администратора:
> ```bash
> cd backend
> npm run migrate-admin
> ```

## Сценарий проверки

1. Зарегистрируйте постановщика и (в другом окне/после выхода) исполнителя.
2. Постановщиком создайте заявку и назначьте исполнителя.
3. Войдите исполнителем — смените статус заявки.
4. Откройте «Логи» — там журнал ваших действий.

## Структура

```
backend/
  schema.sql              # таблицы users, tasks, action_logs
  src/
    index.js              # Express-сервер
    db.js                 # пул подключений mysql2
    initDb.js             # создание БД из schema.sql
    middleware/           # auth (JWT), requireRole, logAction
    controllers/          # auth, task, log
    routes/               # auth, task, log
frontend/
  src/
    api/                  # axios-клиент + обработка ошибок
    auth/                 # AuthContext (JWT в localStorage)
    components/           # Layout, ProtectedRoute
    pages/                # Login, Register, Tasks, Logs
    types.ts
```

## API

| Метод | Путь | Доступ | Назначение |
|-------|------|--------|------------|
| POST | `/api/auth/register` | все | регистрация |
| POST | `/api/auth/login` | все | вход |
| GET | `/api/auth/me` | авторизован | текущий пользователь |
| GET | `/api/auth/users` | авторизован | список пользователей |
| GET | `/api/tasks` | авторизован | заявки (по роли) |
| POST | `/api/tasks` | постановщик | создать заявку |
| PATCH | `/api/tasks/:id` | по роли | изменить (исполнитель — только статус; admin — любую) |
| DELETE | `/api/tasks/:id` | постановщик, admin | удалить заявку (admin — любую) |
| GET | `/api/logs` | авторизован | журнал действий (admin — все; курсор `beforeId`, `limit`) |
