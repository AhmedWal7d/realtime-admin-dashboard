import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DB_PATH = process.env.DB_PATH || 'data/rased.db';
mkdirSync(dirname(resolve(DB_PATH)), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'agent' CHECK (role IN ('admin', 'agent')),
    job_title TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#3F6B57',
    muted INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_seen_at TEXT
  );

  CREATE TABLE IF NOT EXISTS channels (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY,
    channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    deleted_at TEXT,
    deleted_by INTEGER REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages (channel_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL,
    actor_id INTEGER REFERENCES users(id),
    subject_id INTEGER REFERENCES users(id),
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

// Older databases created before the demo flag existed still need the column.
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userColumns.includes('is_demo')) {
  db.exec('ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0');
}

const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const HOUR = 3600 * 1000;
const MIN = 60 * 1000;

const PEOPLE = [
  { name: 'Omar Hany', email: 'omar@rased.app', role: 'admin', job: 'Support lead', color: '#2F5D50' },
  { name: 'Salma Adel', email: 'salma@rased.app', role: 'agent', job: 'Tier 2 support', color: '#7A4E2D', demo: 1 },
  { name: 'Youssef Kamal', email: 'youssef@rased.app', role: 'agent', job: 'Billing support', color: '#3E4F7A' },
  { name: 'Nour Hassan', email: 'nour@rased.app', role: 'agent', job: 'Tier 1 support', color: '#6B4A63' },
  { name: 'Maha Fathy', email: 'maha@rased.app', role: 'agent', job: 'Onboarding', color: '#5B6338' },
  { name: 'Karim Salah', email: 'karim@rased.app', role: 'agent', job: 'Release engineer', color: '#7A3B3B' },
];

const CHANNELS = [
  { slug: 'general', name: 'general', topic: 'Team announcements and day to day coordination' },
  { slug: 'support-escalations', name: 'support-escalations', topic: 'Tickets that need a second pair of eyes' },
  { slug: 'releases', name: 'releases', topic: 'Deploys, rollbacks and release notes' },
];

const THREAD = [
  ['general', 0, 27 * HOUR, 'Morning all. Standup moves to 10:15 today, same link.'],
  ['general', 2, 26 * HOUR, 'Noted. I am on the billing queue until noon.'],
  ['general', 3, 25.4 * HOUR, 'النسخة الجديدة اتنشرت امبارح بالليل ومفيش شكاوى لحد دلوقتي'],
  ['general', 0, 25 * HOUR, 'Good. Keep an eye on the invoice sync job, it was slow on Sunday.'],
  ['general', 4, 24 * HOUR, 'Three new accounts onboarded this morning, all on the trial plan.'],
  ['general', 1, 22 * HOUR, 'Queue is down to 12 open tickets, it was 40 on Monday.'],
  ['general', 0, 21.5 * HOUR, 'Nice. Rotate the staging API keys before Thursday please.'],
  ['general', 5, 20 * HOUR, 'Rotated staging keys and updated the vault entry.'],
  ['general', 3, 6 * HOUR, 'حد عنده فكرة عن تقرير الاستخدام الشهري؟ العميل بيسأل عليه'],
  ['general', 0, 5.6 * HOUR, 'It rebuilds at 02:00. I will send it over once it finishes.'],
  ['general', 1, 2.2 * HOUR, 'Morning. I picked up the two tickets that came in overnight.'],
  ['general', 2, 0.6 * HOUR, 'Standup in five minutes.'],

  ['support-escalations', 1, 23 * HOUR, 'Customer 4412 says invoices still show the old VAT rate.'],
  ['support-escalations', 2, 22.6 * HOUR, 'Same account had this in November. It is the cached tax profile.'],
  ['support-escalations', 1, 22.4 * HOUR, 'تم تحويل التذكرة لفريق الفوترة، مستنيين رد منهم'],
  ['support-escalations', 2, 21 * HOUR, 'Finance confirmed the fix, the invoice will be reissued tonight.'],
  ['support-escalations', 3, 5 * HOUR, 'New one: login codes are arriving late for one customer on a corporate mail filter.'],
  ['support-escalations', 0, 4.6 * HOUR, 'Ask them to allow the sending domain, that fixed the last three cases.'],
  ['support-escalations', 4, 1.4 * HOUR, 'Escalation 4471 closed. Customer replied and confirmed it works.'],

  ['releases', 5, 26 * HOUR, 'v2.14.0 is on staging. Changelog: presence fix, faster member search, chat scroll.'],
  ['releases', 0, 25.2 * HOUR, 'Ran the smoke tests on staging, all green.'],
  ['releases', 5, 24.2 * HOUR, 'Deployed v2.14.0 to production at 21:40. No errors in the first hour.'],
  ['releases', 1, 23.6 * HOUR, 'الـ rollback plan جاهز لو حصل أي مشكلة'],
  ['releases', 5, 23.5 * HOUR, 'Error rate is flat at 0.1%, same as before the deploy.'],
  ['releases', 2, 3.2 * HOUR, 'v2.14.1 tagged with the VAT cache fix. Waiting on review.'],
  ['releases', 5, 1.1 * HOUR, 'v2.14.1 is live.'],
];

export function seedIfEmpty() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return false;

  const passwordHash = bcrypt.hashSync(process.env.DEMO_PASSWORD || 'rased2026', 10);
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, job_title, color, is_demo, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const ids = PEOPLE.map((p, i) =>
    insertUser.run(
      p.name, p.email, passwordHash, p.role, p.job, p.color, p.demo || 0,
      iso(60 * 24 * HOUR), iso((3 + i) * HOUR)
    ).lastInsertRowid
  );

  const insertChannel = db.prepare('INSERT INTO channels (slug, name, topic, created_at) VALUES (?, ?, ?, ?)');
  const channelIds = {};
  for (const c of CHANNELS) {
    channelIds[c.slug] = insertChannel.run(c.slug, c.name, c.topic, iso(60 * 24 * HOUR)).lastInsertRowid;
  }

  const insertMessage = db.prepare(
    'INSERT INTO messages (channel_id, user_id, body, created_at) VALUES (?, ?, ?, ?)'
  );
  for (const [slug, userIndex, ago, body] of THREAD) {
    insertMessage.run(channelIds[slug], ids[userIndex], body, iso(ago));
  }

  const insertEvent = db.prepare(
    'INSERT INTO events (kind, actor_id, subject_id, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  insertEvent.run('member_muted', ids[0], ids[4], 'Muted for 30 minutes after repeated off-topic messages', iso(2.5 * HOUR));
  insertEvent.run('member_unmuted', ids[0], ids[4], 'Mute lifted', iso(1.9 * HOUR));
  insertEvent.run('message_deleted', ids[0], ids[5], 'Removed a pasted customer email address from #support-escalations', iso(4.4 * HOUR));
  insertEvent.run('release', ids[5], null, 'v2.14.1 deployed to production', iso(1.1 * HOUR));

  db.prepare('UPDATE messages SET deleted_at = ?, deleted_by = ? WHERE id = (SELECT id FROM messages WHERE body LIKE ? LIMIT 1)')
    .run(iso(4.4 * HOUR), ids[0], '%corporate mail filter%');

  db.prepare('UPDATE users SET muted = 1 WHERE id = ?').run(ids[5]);

  return true;
}
