import jwt from 'jsonwebtoken';

// Проверяет JWT из заголовка Authorization: Bearer <token>.
// При успехе кладёт данные пользователя в req.user.
export function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Требуется авторизация' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role, name: payload.name, email: payload.email };
    next();
  } catch {
    return res.status(401).json({ message: 'Недействительный или истёкший токен' });
  }
}
