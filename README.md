# Rased

Rased is an operations console for a small support team: live counters and hourly message volume on the overview, a searchable member directory with moderation, and a realtime team chat built on Socket.IO.

It is one Node service. Express serves the REST API, Socket.IO runs on the same HTTP server, and the built React app is served from the same origin, so there is no CORS to configure and no second deployment to keep in sync.

**Live demo:** https://realtime-admin-dashboard-production.up.railway.app

The login screen has a one-click **دخول كتجربة / Enter the demo dashboard** button that signs you in as the demo admin, so nothing has to be set up first. The same credentials are on the page if you prefer the form: `omar@rased.app` (admin) and `salma@rased.app` (agent), password `rased2026`.

## What is in it

- **Overview** - messages today compared with yesterday, online count, team size, a per-hour bar chart for the last 12 hours, busiest channels and a moderation activity feed. Every number comes from the database.
- **Members** - server-side search over name, email and job title, filters for role and status, three sort orders, pagination. Admins can mute and unmute from the row.
- **Chat** - channels, message history from the database with "load older", typing indicators, live presence, message deletion and member muting. Arabic messages render right to left, and the whole interface switches between English and Arabic.
- **Auth** - email and password, bcrypt hashes, a JWT in the `Authorization` header for REST and in the Socket.IO handshake for the socket.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, Vite, React Router, plain CSS with logical properties |
| Backend | Node.js, Express, Socket.IO |
| Database | SQLite through better-sqlite3 (WAL mode, seeded on first boot) |
| Auth | JWT (jsonwebtoken) with bcrypt password hashes |

## Realtime events

Client to server: `channel:join`, `message:send`, `typing`, `message:delete`, `member:mute`.

Server to client: `message:new`, `message:deleted`, `typing:update`, `presence:update`, `member:updated`.

Rooms are one per channel (`channel:<id>`), so a message only reaches the people looking at that channel. Presence is tracked in memory per socket and broadcast to everyone. Deleting a message and muting a member are admin-only and re-checked on the server, not just hidden in the UI.

## Running it locally

```bash
npm install
npm run build     # builds the React app into public/
npm start         # http://localhost:3000
```

The first start creates `data/rased.db` and seeds the demo team, three channels and two days of chat history. Set `JWT_SECRET` in production; `DB_PATH` moves the database file, `PORT` changes the port, and `DEMO_PEER=off` disables the demo participant described below.

## Layout

```
server/     Express API, Socket.IO handlers, SQLite schema and queries
web/        React app (pages, components, styles)
public/     Vite build output, served by Express
```

## The demo workspace

- The demo admin can delete messages and mute members, but deletion is a soft delete (`deleted_at`) and muting is reversible, so nothing is really lost. The database is seeded again from scratch whenever the service starts with an empty volume.
- One seeded participant, Salma Adel, is kept online by a small Socket.IO client the server runs itself (`server/demoPeer.js`). That is what gives a visitor presence and a typing indicator before anyone else opens the page. It is a real client speaking the same protocol as the browser, and the interface labels the account as a demo one.
