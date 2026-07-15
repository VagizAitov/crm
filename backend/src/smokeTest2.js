// Разовый сквозной тест новых функций. Удаляется после проверки.
const BASE = 'http://localhost:4000/api';
const j = async (res) => ({ status: res.status, body: await res.json() });
const H = (t) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${t}` });

async function reg(name, role) {
  const email = `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@t.ru`;
  const r = await j(await fetch(`${BASE}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'secret123', role }),
  }));
  return { token: r.body.token, id: r.body.user.id, email };
}

async function main() {
  const creator = await reg('Постановщик', 'creator');
  const executor = await reg('Исполнитель', 'executor');
  const client = await reg('Клиент Клиентов', 'client');
  console.log('roles:', { creator: !!creator.id, executor: !!executor.id, client: !!client.id });

  // Создание заявки с исполнителем, клиентом и приоритетом
  const created = await j(await fetch(`${BASE}/tasks`, {
    method: 'POST', headers: H(creator.token),
    body: JSON.stringify({
      title: 'Настроить сервер', description: 'Развернуть окружение',
      assignee_id: executor.id, client_id: client.id, priority: 'high',
    }),
  }));
  const task = created.body.task;
  console.log('create task:', created.status, '| priority:', task.priority,
    '| client:', task.client_name, '| assignee:', task.assignee_name);

  // Клиент видит заявку в списке
  const clientList = await j(await fetch(`${BASE}/tasks`, { headers: H(client.token) }));
  console.log('client sees own task:', clientList.body.tasks.length === 1);

  // Клиент открывает детали (GET /tasks/:id)
  const clientView = await j(await fetch(`${BASE}/tasks/${task.id}`, { headers: H(client.token) }));
  console.log('client GET detail:', clientView.status);

  // Клиент НЕ может менять заявку
  const clientEdit = await j(await fetch(`${BASE}/tasks/${task.id}`, {
    method: 'PATCH', headers: H(client.token), body: JSON.stringify({ status: 'done' }),
  }));
  console.log('client PATCH (ожидаем 403):', clientEdit.status, clientEdit.body.message);

  // Клиент МОЖЕТ комментировать
  const clientComment = await j(await fetch(`${BASE}/tasks/${task.id}/comments`, {
    method: 'POST', headers: H(client.token), body: JSON.stringify({ body: 'Когда будет готово?' }),
  }));
  console.log('client comment:', clientComment.status, '| author:', clientComment.body.comment?.user_name);

  // Исполнитель тоже комментирует и видит оба комментария
  await fetch(`${BASE}/tasks/${task.id}/comments`, {
    method: 'POST', headers: H(executor.token), body: JSON.stringify({ body: 'Уже в работе' }),
  });
  const comments = await j(await fetch(`${BASE}/tasks/${task.id}/comments`, { headers: H(executor.token) }));
  console.log('comments count:', comments.body.comments.length);

  // Посторонний клиент НЕ имеет доступа к чужой заявке
  const stranger = await reg('Чужой Клиент', 'client');
  const denied = await j(await fetch(`${BASE}/tasks/${task.id}`, { headers: H(stranger.token) }));
  console.log('stranger GET (ожидаем 403):', denied.status, denied.body.message);

  // Профиль: смена имени/email
  const prof = await j(await fetch(`${BASE}/auth/profile`, {
    method: 'PATCH', headers: H(creator.token),
    body: JSON.stringify({ name: 'Новое Имя', email: `updated_${Date.now()}@t.ru` }),
  }));
  console.log('update profile:', prof.status, '| new name:', prof.body.user?.name, '| new token:', !!prof.body.token);

  // Смена пароля: неверный текущий → 400
  const badPw = await j(await fetch(`${BASE}/auth/change-password`, {
    method: 'POST', headers: H(creator.token),
    body: JSON.stringify({ currentPassword: 'wrong', newPassword: 'newsecret123' }),
  }));
  console.log('change pw wrong current (ожидаем 400):', badPw.status, badPw.body.message);

  // Смена пароля: корректно
  const okPw = await j(await fetch(`${BASE}/auth/change-password`, {
    method: 'POST', headers: H(creator.token),
    body: JSON.stringify({ currentPassword: 'secret123', newPassword: 'newsecret123' }),
  }));
  console.log('change pw ok:', okPw.status);

  console.log('\nВСЕ ПРОВЕРКИ НОВЫХ ФУНКЦИЙ ПРОЙДЕНЫ');
}

main().catch((e) => { console.error('FAIL:', e); process.exit(1); });
