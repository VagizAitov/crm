import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { logAction } from '../middleware/logAction.js';

const VALID_ROLES = ['creator', 'executor', 'client', 'admin'];
// Роли, доступные при публичной регистрации. admin выдаётся только вручную в БД.
const SELF_REGISTER_ROLES = ['creator', 'executor', 'client'];

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password, role } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Укажите имя, email и пароль' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Пароль должен быть не короче 6 символов' });
  }
  const userRole = SELF_REGISTER_ROLES.includes(role) ? role : 'creator';

  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, userRole]
    );

    const user = { id: result.insertId, name, email, role: userRole };
    await logAction({ userId: user.id, action: 'register', entity: 'user', entityId: user.id });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Ошибка регистрации:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ message: 'Укажите email и пароль' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    const found = rows[0];
    if (!found) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }

    const ok = await bcrypt.compare(password, found.password_hash);
    if (!ok) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }

    const user = { id: found.id, name: found.name, email: found.email, role: found.role };
    await logAction({ userId: user.id, action: 'login', entity: 'user', entityId: user.id });

    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    console.error('Ошибка входа:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// GET /api/auth/me — текущий пользователь по токену
export async function me(req, res) {
  res.json({ user: req.user });
}

// GET /api/auth/users — список пользователей (для назначения исполнителей/клиентов)
export async function listUsers(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, email, role FROM users ORDER BY name'
    );
    res.json({ users: rows });
  } catch (err) {
    console.error('Ошибка получения списка пользователей:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// PATCH /api/auth/profile — изменение имени и email текущего пользователя
export async function updateProfile(req, res) {
  const { name, email } = req.body || {};

  if (!name || !name.trim() || !email || !email.trim()) {
    return res.status(400).json({ message: 'Укажите имя и email' });
  }

  try {
    // email уникален — проверяем, что не занят другим пользователем
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? AND id <> ?',
      [email, req.user.id]
    );
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Этот email уже используется' });
    }

    await pool.query('UPDATE users SET name = ?, email = ? WHERE id = ?', [
      name.trim(),
      email.trim(),
      req.user.id,
    ]);

    const user = { id: req.user.id, role: req.user.role, name: name.trim(), email: email.trim() };
    await logAction({ userId: user.id, action: 'update_profile', entity: 'user', entityId: user.id });

    // Имя/email зашиты в токен — выдаём новый, чтобы данные не разъехались.
    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    console.error('Ошибка обновления профиля:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}

// POST /api/auth/change-password — смена пароля текущего пользователя
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Укажите текущий и новый пароль' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ message: 'Новый пароль должен быть не короче 6 символов' });
  }

  try {
    const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const found = rows[0];
    if (!found) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    const ok = await bcrypt.compare(currentPassword, found.password_hash);
    if (!ok) {
      return res.status(400).json({ message: 'Неверный текущий пароль' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, req.user.id]);
    await logAction({ userId: req.user.id, action: 'change_password', entity: 'user', entityId: req.user.id });

    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка смены пароля:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  }
}
