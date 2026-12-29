import { io } from 'socket.io-client';
import { findUserByEmail } from './store.js';
import { signToken } from './auth.js';

/**
 * The demo workspace keeps one participant online so a visitor who opens the
 * link on their own still sees presence, typing and a reply in the chat.
 * It is a real Socket.IO client talking to this server over the same protocol
 * as the browser, not a mocked UI state.
 */
const CHANNEL = 'general';
const MIN_GAP_MS = 12000;
const TYPING_MS = 2400;

const REPLIES = [
  'Noted, thanks. I will pick this up after standup.',
  'Got it. I am on the billing queue right now, back to you in a bit.',
  'تم، هبص عليها وأرد عليك بعد الوقفة',
  'Sure. Can you paste the ticket number so I can look it up?',
  'Looks fine from my side, but let me check the logs and confirm.',
  'ماشي، هتابع الموضوع وأرجعلك بالتفاصيل',
];

export function startDemoPeer(port) {
  if (process.env.DEMO_PEER === 'off') return null;

  const account = findUserByEmail('salma@rased.app');
  if (!account) return null;

  const socket = io(`http://127.0.0.1:${port}`, {
    auth: { token: signToken(account) },
    transports: ['websocket'],
    reconnectionDelay: 4000,
  });

  let lastReplyAt = 0;
  let replyIndex = 0;
  let typingTimer = null;

  socket.on('connect', () => {
    socket.emit('channel:join', { slug: CHANNEL });
    console.log('[rased] demo participant online as Salma Adel');
  });

  socket.on('message:new', (message) => {
    if (message.channelSlug !== CHANNEL) return;
    if (message.author.id === account.id) return;
    if (Date.now() - lastReplyAt < MIN_GAP_MS) return;

    clearTimeout(typingTimer);
    setTimeout(() => socket.emit('typing', { slug: CHANNEL, typing: true }), 900);
    typingTimer = setTimeout(() => {
      socket.emit('typing', { slug: CHANNEL, typing: false });
      const body = REPLIES[replyIndex % REPLIES.length];
      replyIndex += 1;
      lastReplyAt = Date.now();
      socket.emit('message:send', { slug: CHANNEL, body });
    }, 900 + TYPING_MS);
  });

  socket.on('connect_error', (error) => {
    console.warn('[rased] demo participant could not connect:', error.message);
  });

  return socket;
}
