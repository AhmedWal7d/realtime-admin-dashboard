import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, getToken } from '../api.js';
import { useUser } from '../components/AuthContext.jsx';
import { useSocket } from '../components/SocketContext.jsx';
import { Avatar, Icon, Spinner } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

export default function Chat() {
  const { t, locale } = useI18n();
  const { slug } = useParams();
  const navigate = useNavigate();
  const me = useUser();
  const { socket, connected, online } = useSocket();

  const [channels, setChannels] = useState(null);
  const [messages, setMessages] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [members, setMembers] = useState([]);
  const [draft, setDraft] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const [pendingDelete, setPendingDelete] = useState(null);
  const [notice, setNotice] = useState('');
  const [showPeople, setShowPeople] = useState(false);

  const activeSlug = slug || channels?.[0]?.slug || null;
  const activeSlugRef = useRef(activeSlug);
  const scroller = useRef(null);
  const typingTimer = useRef(null);
  const typingSent = useRef(false);

  useEffect(() => {
    activeSlugRef.current = activeSlug;
  }, [activeSlug]);

  useEffect(() => {
    api
      .channels(getToken())
      .then(({ items }) => {
        setChannels(items);
        if (!slug && items[0]) navigate(`/chat/${items[0].slug}`, { replace: true });
      })
      .catch(() => setChannels([]));
    api
      .members(getToken(), { pageSize: 50 })
      .then(({ items }) => setMembers(items))
      .catch(() => {});
  }, []);

  const loadMessages = useCallback((channelSlug) => {
    setMessages(null);
    api
      .messages(getToken(), channelSlug, { limit: 40 })
      .then(({ items, hasMore: more }) => {
        setMessages(items);
        setHasMore(more);
        setTimeout(() => {
          const node = scroller.current;
          if (node) node.scrollTop = node.scrollHeight;
        }, 60);
      })
      .catch(() => setMessages([]));
  }, []);

  useEffect(() => {
    if (!activeSlug) return;
    loadMessages(activeSlug);
    setPendingDelete(null);
    setNotice('');
    setTypingUsers({});
    if (socket) socket.emit('channel:join', { slug: activeSlug });
  }, [activeSlug, socket, loadMessages]);

  useEffect(() => {
    if (!socket) return;

    const onNew = (message) => {
      if (message.channelSlug !== activeSlugRef.current) return;
      setMessages((prev) => {
        if (!prev || prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      requestAnimationFrame(() => {
        const node = scroller.current;
        if (node && node.scrollHeight - node.scrollTop - node.clientHeight < 240) node.scrollTop = node.scrollHeight;
      });
    };

    const onDeleted = ({ id, deletedBy }) => {
      setMessages((prev) =>
        prev ? prev.map((m) => (m.id === id ? { ...m, body: '', deletedAt: new Date().toISOString(), deletedBy } : m)) : prev
      );
    };

    const onTyping = ({ slug: channelSlug, user, typing }) => {
      if (channelSlug !== activeSlugRef.current || user.id === me.id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (typing) next[user.id] = { name: user.name, until: Date.now() + 4000 };
        else delete next[user.id];
        return next;
      });
    };

    const onMember = (member) => {
      setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, ...member } : m)));
    };

    socket.on('message:new', onNew);
    socket.on('message:deleted', onDeleted);
    socket.on('typing:update', onTyping);
    socket.on('member:updated', onMember);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:deleted', onDeleted);
      socket.off('typing:update', onTyping);
      socket.off('member:updated', onMember);
    };
  }, [socket, me.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTypingUsers((prev) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(prev).filter(([, v]) => v.until > now));
        return Object.keys(next).length === Object.keys(prev).length ? prev : next;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  function updateDraft(value) {
    setDraft(value);
    if (!socket || !activeSlug) return;
    if (value.trim() && !typingSent.current) {
      typingSent.current = true;
      socket.emit('typing', { slug: activeSlug, typing: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingSent.current = false;
      socket.emit('typing', { slug: activeSlug, typing: false });
    }, 1600);
  }

  function send(event) {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !socket) return;
    setNotice('');
    socket.emit('message:send', { slug: activeSlug, body }, (result) => {
      if (result?.ok) {
        setDraft('');
        clearTimeout(typingTimer.current);
        typingSent.current = false;
        socket.emit('typing', { slug: activeSlug, typing: false });
      } else if (result?.error === 'muted') {
        setNotice(t('chat.muted'));
      }
    });
  }

  function removeMessage(id) {
    socket.emit('message:delete', { id }, (result) => {
      setPendingDelete(null);
      if (!result?.ok) setNotice(t('common.error'));
    });
  }

  function toggleMute(member) {
    socket.emit('member:mute', { userId: member.id, muted: !member.muted });
  }

  function loadOlder() {
    if (!messages?.length) return;
    const before = messages[0].id;
    const node = scroller.current;
    const previousHeight = node?.scrollHeight || 0;
    api.messages(getToken(), activeSlug, { limit: 40, before }).then(({ items, hasMore: more }) => {
      setMessages((prev) => [...items, ...(prev || [])]);
      setHasMore(more);
      requestAnimationFrame(() => {
        if (node) node.scrollTop = node.scrollHeight - previousHeight;
      });
    });
  }

  const typingNames = Object.values(typingUsers).map((u) => u.name);
  const typingLabel =
    typingNames.length === 0
      ? ''
      : typingNames.length === 1
        ? t('chat.typing', { name: typingNames[0] })
        : typingNames.length === 2
          ? t('chat.typingTwo', { a: typingNames[0], b: typingNames[1] })
          : t('chat.typingMany');

  const activeChannel = channels?.find((c) => c.slug === activeSlug);
  const onlineMembers = useMemo(
    () => members.filter((m) => online.has(m.id) || m.id === me.id),
    [members, online, me.id]
  );
  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const timeFormat = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });

  function dayLabel(iso) {
    const date = new Date(iso);
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    if (date.toDateString() === today.toDateString()) return t('common.today');
    if (date.toDateString() === yesterday.toDateString()) return t('common.yesterday');
    return dayFormat.format(date);
  }

  return (
    <div className="page page--chat">
      <header className="page__head">
        <div>
          <h1>{t('chat.title')}</h1>
          <p className="muted">{t('chat.subtitle')}</p>
        </div>
      </header>

      <div className="chat">
        <aside className="chat__channels">
          <p className="chat__label">{t('chat.channels')}</p>
          {!channels ? (
            <Spinner />
          ) : (
            <ul>
              {channels.map((channel) => (
                <li key={channel.slug}>
                  <button
                    type="button"
                    className={`channel${channel.slug === activeSlug ? ' is-active' : ''}`}
                    onClick={() => navigate(`/chat/${channel.slug}`)}
                  >
                    <span className="channel__name">#{channel.name}</span>
                    <span className="channel__count mono">{channel.messageCount}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="chat__main">
          <div className="chat__head">
            <div>
              <h2>#{activeChannel?.name || activeSlug}</h2>
              <p className="muted">{activeChannel?.topic}</p>
            </div>
            <div className="chat__head-actions">
              <span className="muted mono">{messages ? messages.length : 0}</span>
              <button
                type="button"
                className="icon-btn chat__people-toggle"
                onClick={() => setShowPeople((open) => !open)}
                title={t('chat.onlineIn')}
              >
                <Icon name="users" size={16} />
              </button>
            </div>
          </div>

          <div className="chat__scroll" ref={scroller}>
            {!messages ? (
              <Spinner label={t('common.loading')} />
            ) : messages.length === 0 ? (
              <p className="empty">{t('chat.empty')}</p>
            ) : (
              <>
                {hasMore ? (
                  <button type="button" className="btn btn--tiny load-older" onClick={loadOlder}>
                    {t('chat.loadOlder')}
                  </button>
                ) : null}
                {messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
                  const compact =
                    previous &&
                    previous.author.id === message.author.id &&
                    !newDay &&
                    new Date(message.createdAt) - new Date(previous.createdAt) < 5 * 60000;
                  const mine = message.author.id === me.id;

                  return (
                    <div key={message.id}>
                      {newDay ? <p className="day">{dayLabel(message.createdAt)}</p> : null}
                      <article className={`msg${compact ? ' msg--compact' : ''}${mine ? ' msg--mine' : ''}`}>
                        {compact ? (
                          <span className="msg__avatar-space" />
                        ) : (
                          <Avatar name={message.author.name} color={message.author.color} size={34} />
                        )}
                        <div className="msg__body">
                          {compact ? null : (
                            <header className="msg__head">
                              <strong>{message.author.name}</strong>
                              {message.author.role === 'admin' ? <span className="tag tag--admin">{t('auth.role.admin')}</span> : null}
                              <time className="muted">{timeFormat.format(new Date(message.createdAt))}</time>
                            </header>
                          )}
                          {message.deletedAt ? (
                            <p className="msg__deleted">
                              {t('chat.deleted')}
                              {message.deletedBy ? <span className="muted"> · {t('chat.deletedBy', { name: message.deletedBy })}</span> : null}
                            </p>
                          ) : (
                            <p className="msg__text" dir="auto">
                              {message.body}
                            </p>
                          )}
                        </div>
                        {me.role === 'admin' && !message.deletedAt ? (
                          <div className="msg__tools">
                            {pendingDelete === message.id ? (
                              <span className="confirm">
                                {t('chat.deleteConfirm')}
                                <button type="button" className="btn btn--tiny btn--danger" onClick={() => removeMessage(message.id)}>
                                  {t('chat.delete')}
                                </button>
                                <button type="button" className="btn btn--tiny" onClick={() => setPendingDelete(null)}>
                                  {t('chat.cancel')}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="icon-btn"
                                title={t('chat.delete')}
                                onClick={() => setPendingDelete(message.id)}
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            )}
                          </div>
                        ) : null}
                      </article>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          <div className="chat__typing">{typingLabel}</div>

          {notice ? <p className="form-error">{notice}</p> : null}

          <form className="composer" onSubmit={send}>
            <textarea
              value={draft}
              onChange={(e) => updateDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t('chat.placeholder', { channel: activeChannel?.name || '' })}
              rows={2}
              dir="auto"
            />
            <button type="submit" className="btn btn--primary" disabled={!draft.trim() || me.muted}>
              <Icon name="send" size={16} />
              {t('chat.send')}
            </button>
          </form>
        </section>

        <aside className={`chat__people${showPeople ? ' is-open' : ''}`}>
          <button
            type="button"
            className="icon-btn chat__people-close"
            onClick={() => setShowPeople(false)}
            title={t('chat.cancel')}
          >
            <Icon name="close" size={16} />
          </button>
          <p className="chat__label">{t('chat.onlineIn')}</p>
          <ul>
            {onlineMembers.map((member) => (
              <li key={member.id}>
                <Avatar name={member.name} color={member.color} size={28} online />
                <div className="chat__person">
                  <strong>
                    {member.name}
                    {member.id === me.id ? <span className="muted"> · {t('chat.you')}</span> : null}
                    {member.isDemo ? <span className="tag tag--demo">{t('chat.demoTag')}</span> : null}
                  </strong>
                  <small className="muted">{member.jobTitle}</small>
                </div>
                {me.role === 'admin' && member.id !== me.id ? (
                  <button type="button" className="btn btn--tiny" onClick={() => toggleMute(member)}>
                    {member.muted ? t('members.unmute') : t('members.mute')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {onlineMembers.length <= 1 ? <p className="muted chat__empty-people">{t('chat.noOnline')}</p> : null}
          {members.some((m) => m.isDemo) ? <p className="muted chat__empty-people">{t('chat.demoPeer')}</p> : null}
        </aside>
      </div>
    </div>
  );
}
