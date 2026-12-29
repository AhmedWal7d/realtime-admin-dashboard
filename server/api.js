import { Router } from 'express';
import { checkCredentials, requireAuth, signToken } from './auth.js';
import { findChannelBySlug, getStats, listChannels, listMembers, listMessages } from './store.js';
import { onlineIds } from './presence.js';

export const api = Router();

api.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = checkCredentials(email, password);
  if (!user) return res.status(401).json({ error: 'invalid_credentials' });
  res.json({ token: signToken(user), user });
});

api.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

api.get('/stats', requireAuth, (req, res) => {
  res.json(getStats(onlineIds()));
});

api.get('/channels', requireAuth, (req, res) => {
  res.json({ items: listChannels() });
});

api.get('/channels/:slug/messages', requireAuth, (req, res) => {
  const channel = findChannelBySlug(req.params.slug);
  if (!channel) return res.status(404).json({ error: 'channel_not_found' });
  const limit = Math.min(Number(req.query.limit) || 40, 80);
  const before = req.query.before ? Number(req.query.before) : null;
  res.json(listMessages(channel.id, { limit, before }));
});

api.get('/members', requireAuth, (req, res) => {
  const { q = '', role = '', status = '', sort = 'name' } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 8, 4), 50);
  const { items, total } = listMembers({ q, role, status, sort, page, pageSize });
  const online = new Set(onlineIds());
  res.json({
    items: items.map((m) => ({ ...m, online: online.has(m.id) })),
    total,
    page,
    pageSize,
    pages: Math.max(Math.ceil(total / pageSize), 1),
  });
});
