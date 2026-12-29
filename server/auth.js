import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { findUserByEmail, findUserById } from './store.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
const TTL = '12h';

if (!process.env.JWT_SECRET) {
  console.warn('[rased] JWT_SECRET is not set, using the development fallback');
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: TTL });
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, SECRET);
    return findUserById(payload.sub);
  } catch {
    return null;
  }
}

export function checkCredentials(email, password) {
  const row = findUserByEmail(email || '');
  if (!row) return null;
  if (!bcrypt.compareSync(password || '', row.password_hash)) return null;
  return findUserById(row.id);
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const user = token ? verifyToken(token) : null;
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'admins_only' });
  next();
}
