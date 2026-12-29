import { db } from './db.js';

const mapUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  jobTitle: row.job_title,
  color: row.color,
  muted: !!row.muted,
  isDemo: !!row.is_demo,
  lastSeenAt: row.last_seen_at,
});

const mapMessage = (row) => ({
  id: row.id,
  channelSlug: row.channel_slug,
  body: row.deleted_at ? '' : row.body,
  createdAt: row.created_at,
  deletedAt: row.deleted_at,
  author: {
    id: row.user_id,
    name: row.name,
    color: row.color,
    role: row.role,
  },
  deletedBy: row.deleted_by_name || null,
});

export const findUserByEmail = (email) =>
  db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);

export const findUserById = (id) => {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row ? mapUser(row) : null;
};

export const listChannels = () =>
  db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.channel_id = c.id AND m.deleted_at IS NULL) AS message_count
       FROM channels c ORDER BY c.id`
    )
    .all()
    .map((c) => ({ id: c.id, slug: c.slug, name: c.name, topic: c.topic, messageCount: c.message_count }));

export const findChannelBySlug = (slug) => db.prepare('SELECT * FROM channels WHERE slug = ?').get(slug);

export function listMembers({ q = '', role = '', status = '', sort = 'name', page = 1, pageSize = 8 } = {}) {
  const where = [];
  const params = {};
  if (q) {
    where.push('(u.name LIKE @q OR u.email LIKE @q OR u.job_title LIKE @q)');
    params.q = `%${q}%`;
  }
  if (role === 'admin' || role === 'agent') {
    where.push('u.role = @role');
    params.role = role;
  }
  if (status === 'muted') where.push('u.muted = 1');
  if (status === 'active') where.push('u.muted = 0');

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderSql =
    sort === 'messages'
      ? 'ORDER BY message_count DESC, u.name'
      : sort === 'lastSeen'
        ? 'ORDER BY u.last_seen_at DESC'
        : 'ORDER BY u.name';

  const total = db.prepare(`SELECT COUNT(*) AS n FROM users u ${whereSql}`).get(params).n;
  const rows = db
    .prepare(
      `SELECT u.*, (SELECT COUNT(*) FROM messages m WHERE m.user_id = u.id AND m.deleted_at IS NULL) AS message_count
       FROM users u ${whereSql} ${orderSql}
       LIMIT @limit OFFSET @offset`
    )
    .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });

  return {
    total,
    items: rows.map((r) => ({ ...mapUser(r), messageCount: r.message_count })),
  };
}

export function listMessages(channelId, { limit = 40, before = null } = {}) {
  const rows = db
    .prepare(
      `SELECT m.*, u.name, u.color, u.role, d.name AS deleted_by_name, c.slug AS channel_slug
       FROM messages m
       JOIN users u ON u.id = m.user_id
       JOIN channels c ON c.id = m.channel_id
       LEFT JOIN users d ON d.id = m.deleted_by
       WHERE m.channel_id = @channelId AND (@before IS NULL OR m.id < @before)
       ORDER BY m.id DESC LIMIT @limit`
    )
    .all({ channelId, before, limit: limit + 1 });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { hasMore, items: page.reverse().map(mapMessage) };
}

export function createMessage({ channelId, userId, body }) {
  const createdAt = new Date().toISOString();
  const info = db
    .prepare('INSERT INTO messages (channel_id, user_id, body, created_at) VALUES (?, ?, ?, ?)')
    .run(channelId, userId, body, createdAt);
  return getMessage(Number(info.lastInsertRowid));
}

export function getMessage(id) {
  const row = db
    .prepare(
      `SELECT m.*, u.name, u.color, u.role, d.name AS deleted_by_name, c.slug AS channel_slug
       FROM messages m
       JOIN users u ON u.id = m.user_id
       JOIN channels c ON c.id = m.channel_id
       LEFT JOIN users d ON d.id = m.deleted_by
       WHERE m.id = ?`
    )
    .get(id);
  return row ? mapMessage(row) : null;
}

export function softDeleteMessage(id, adminId) {
  const at = new Date().toISOString();
  const info = db
    .prepare('UPDATE messages SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL')
    .run(at, adminId, id);
  return info.changes > 0;
}

export function setMuted(userId, muted) {
  db.prepare('UPDATE users SET muted = ? WHERE id = ?').run(muted ? 1 : 0, userId);
  return findUserById(userId);
}

export function touchLastSeen(userId) {
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), userId);
}

export function addEvent({ kind, actorId, subjectId = null, detail = '' }) {
  db.prepare('INSERT INTO events (kind, actor_id, subject_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
    kind,
    actorId,
    subjectId,
    detail,
    new Date().toISOString()
  );
}

export function getStats(onlineIds) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toISOString();

  const messagesToday = db
    .prepare('SELECT COUNT(*) AS n FROM messages WHERE created_at >= ? AND deleted_at IS NULL')
    .get(startOfToday).n;
  const messagesYesterday = db
    .prepare('SELECT COUNT(*) AS n FROM messages WHERE created_at >= ? AND created_at < ? AND deleted_at IS NULL')
    .get(startOfYesterday, startOfToday).n;

  const members = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const muted = db.prepare('SELECT COUNT(*) AS n FROM users WHERE muted = 1').get().n;

  // Messages per hour for the last 12 hours, oldest first, including empty hours.
  const since = new Date(now.getTime() - 11 * 3600 * 1000);
  since.setMinutes(0, 0, 0);
  const buckets = db
    .prepare(
      `SELECT strftime('%Y-%m-%dT%H:00:00Z', created_at) AS hour, COUNT(*) AS n
       FROM messages WHERE created_at >= ? AND deleted_at IS NULL GROUP BY hour`
    )
    .all(since.toISOString());
  const byHour = new Map(buckets.map((b) => [b.hour, b.n]));
  const hourly = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 3600 * 1000);
    d.setMinutes(0, 0, 0);
    const key = d.toISOString().slice(0, 13) + ':00:00Z';
    hourly.push({ hour: d.toISOString(), count: byHour.get(key) || 0 });
  }

  const perChannel = db
    .prepare(
      `SELECT c.slug, c.name, COUNT(m.id) AS n FROM channels c
       LEFT JOIN messages m ON m.channel_id = c.id AND m.deleted_at IS NULL
       GROUP BY c.id ORDER BY n DESC`
    )
    .all();

  const activity = db
    .prepare(
      `SELECT e.*, a.name AS actor_name, s.name AS subject_name FROM events e
       LEFT JOIN users a ON a.id = e.actor_id
       LEFT JOIN users s ON s.id = e.subject_id
       ORDER BY e.id DESC LIMIT 6`
    )
    .all()
    .map((e) => ({
      id: e.id,
      kind: e.kind,
      actor: e.actor_name,
      subject: e.subject_name,
      detail: e.detail,
      createdAt: e.created_at,
    }));

  return {
    messagesToday,
    messagesYesterday,
    members,
    muted,
    online: onlineIds.length,
    hourly,
    perChannel,
    activity,
  };
}
