import { verifyToken } from './auth.js';
import { connect, disconnect, onlineIds } from './presence.js';
import {
  addEvent,
  createMessage,
  findChannelBySlug,
  getMessage,
  setMuted,
  softDeleteMessage,
  touchLastSeen,
} from './store.js';

const MAX_BODY = 2000;

export function registerSockets(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const user = token ? verifyToken(token) : null;
    if (!user) return next(new Error('unauthorized'));
    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    connect(user.id, socket.id);
    io.emit('presence:update', { online: onlineIds() });

    socket.on('channel:join', ({ slug } = {}, ack) => {
      const channel = findChannelBySlug(slug);
      if (!channel) return ack?.({ ok: false, error: 'channel_not_found' });
      for (const room of socket.rooms) {
        if (room !== socket.id) socket.leave(room);
      }
      socket.join(`channel:${channel.id}`);
      ack?.({ ok: true });
    });

    socket.on('message:send', ({ slug, body } = {}, ack) => {
      const channel = findChannelBySlug(slug);
      if (!channel) return ack?.({ ok: false, error: 'channel_not_found' });
      if (user.muted) return ack?.({ ok: false, error: 'muted' });

      const text = String(body || '').trim().slice(0, MAX_BODY);
      if (!text) return ack?.({ ok: false, error: 'empty' });

      const message = createMessage({ channelId: channel.id, userId: user.id, body: text });
      io.to(`channel:${channel.id}`).emit('message:new', message);
      ack?.({ ok: true, message });
    });

    socket.on('typing', ({ slug, typing } = {}) => {
      const channel = findChannelBySlug(slug);
      if (!channel) return;
      socket.to(`channel:${channel.id}`).emit('typing:update', {
        slug,
        user: { id: user.id, name: user.name },
        typing: !!typing,
      });
    });

    socket.on('message:delete', ({ id } = {}, ack) => {
      if (user.role !== 'admin') return ack?.({ ok: false, error: 'admins_only' });
      const message = getMessage(Number(id));
      if (!message) return ack?.({ ok: false, error: 'not_found' });
      const done = softDeleteMessage(message.id, user.id);
      if (!done) return ack?.({ ok: false, error: 'already_deleted' });

      addEvent({
        kind: 'message_deleted',
        actorId: user.id,
        subjectId: message.author.id,
        detail: `Deleted a message in #${message.channelSlug}`,
      });
      io.emit('message:deleted', { id: message.id, channelSlug: message.channelSlug, deletedBy: user.name });
      ack?.({ ok: true });
    });

    socket.on('member:mute', ({ userId, muted } = {}, ack) => {
      if (user.role !== 'admin') return ack?.({ ok: false, error: 'admins_only' });
      const target = setMuted(Number(userId), !!muted);
      if (!target) return ack?.({ ok: false, error: 'not_found' });

      addEvent({
        kind: muted ? 'member_muted' : 'member_unmuted',
        actorId: user.id,
        subjectId: target.id,
        detail: muted ? 'Muted from the chat' : 'Mute lifted',
      });
      io.emit('member:updated', target);
      ack?.({ ok: true, member: target });
    });

    socket.on('disconnect', () => {
      disconnect(user.id, socket.id);
      if (!onlineIds().includes(user.id)) touchLastSeen(user.id);
      io.emit('presence:update', { online: onlineIds() });
    });
  });
}
