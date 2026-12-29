import { useEffect, useMemo, useState } from 'react';
import { api, getToken } from '../api.js';
import { useUser } from '../components/AuthContext.jsx';
import { useSocket } from '../components/SocketContext.jsx';
import { Avatar, Icon, Spinner } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

const PAGE_SIZE = 8;

export default function Members() {
  const { t, locale } = useI18n();
  const { socket, online } = useSocket();
  const [filters, setFilters] = useState({ q: '', role: '', status: '', sort: 'name' });
  const [query, setQuery] = useState({ q: '', role: '', status: '', sort: 'name' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const me = useUser();

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(filters);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters]);

  const params = useMemo(() => ({ ...query, page, pageSize: PAGE_SIZE }), [query, page]);

  function load() {
    api
      .members(getToken(), params)
      .then(setData)
      .catch(() => setData({ items: [], total: 0, page: 1, pages: 1 }));
  }

  useEffect(load, [params]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => load();
    socket.on('member:updated', reload);
    socket.on('presence:update', reload);
    return () => {
      socket.off('member:updated', reload);
      socket.off('presence:update', reload);
    };
  }, [socket, params]);

  function toggleMute(member) {
    setBusyId(member.id);
    socket.emit('member:mute', { userId: member.id, muted: !member.muted }, (result) => {
      setBusyId(null);
      if (result?.ok) load();
    });
  }

  const isAdmin = me?.role === 'admin';
  const lastSeen = (value) => {
    if (!value) return t('members.never');
    const diff = Date.now() - new Date(value).getTime();
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return t('common.online');
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h`;
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(value));
  };

  const from = data && data.total > 0 ? (data.page - 1) * PAGE_SIZE + 1 : 0;
  const to = data ? Math.min(data.page * PAGE_SIZE, data.total) : 0;

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1>{t('members.title')}</h1>
          <p className="muted">{t('members.subtitle')}</p>
        </div>
      </header>

      <div className="toolbar">
        <label className="search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={filters.q}
            placeholder={t('members.search')}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </label>

        <label className="select">
          <span>{t('members.role')}</span>
          <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
            <option value="">{t('members.all')}</option>
            <option value="admin">{t('auth.role.admin')}</option>
            <option value="agent">{t('auth.role.agent')}</option>
          </select>
        </label>

        <label className="select">
          <span>{t('members.status')}</span>
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">{t('members.all')}</option>
            <option value="active">{t('members.status.active')}</option>
            <option value="muted">{t('members.status.muted')}</option>
          </select>
        </label>

        <label className="select">
          <span>{t('members.sort')}</span>
          <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            <option value="name">{t('members.sort.name')}</option>
            <option value="messages">{t('members.sort.messages')}</option>
            <option value="lastSeen">{t('members.sort.lastSeen')}</option>
          </select>
        </label>
      </div>

      <div className="table-card">
        {!data ? (
          <Spinner label={t('common.loading')} />
        ) : data.items.length === 0 ? (
          <p className="empty">{t('members.empty')}</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t('members.col.member')}</th>
                <th>{t('members.col.role')}</th>
                <th className="num">{t('members.col.messages')}</th>
                <th>{t('members.col.lastSeen')}</th>
                <th>{t('members.col.status')}</th>
                <th aria-label={t('members.col.actions')} />
              </tr>
            </thead>
            <tbody>
              {data.items.map((member) => {
                const isOnline = member.online || online.has(member.id);
                return (
                  <tr key={member.id}>
                    <td>
                      <div className="cell-member">
                        <Avatar name={member.name} color={member.color} size={34} online={isOnline} />
                        <div>
                          <strong>{member.name}</strong>
                          <small className="muted" dir="ltr">
                            {member.email}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`tag${member.role === 'admin' ? ' tag--admin' : ''}`}>
                        {t(`auth.role.${member.role}`)}
                      </span>
                      <small className="muted block">{member.jobTitle}</small>
                    </td>
                    <td className="num mono">{member.messageCount}</td>
                    <td className="muted">{isOnline ? t('members.status.online') : lastSeen(member.lastSeenAt)}</td>
                    <td>
                      {member.muted ? (
                        <span className="status status--muted">{t('members.status.muted')}</span>
                      ) : isOnline ? (
                        <span className="status status--online">{t('members.status.online')}</span>
                      ) : (
                        <span className="status">{t('members.status.offline')}</span>
                      )}
                    </td>
                    <td className="actions">
                      {isAdmin && member.id !== me?.id ? (
                        <button
                          type="button"
                          className="btn btn--tiny"
                          disabled={busyId === member.id}
                          onClick={() => toggleMute(member)}
                        >
                          {member.muted ? t('members.unmute') : t('members.mute')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {data && data.items.length > 0 ? (
          <ul className="member-cards">
            {data.items.map((member) => {
              const isOnline = member.online || online.has(member.id);
              return (
                <li className="member-card" key={member.id}>
                  <div className="member-card__top">
                    <Avatar name={member.name} color={member.color} size={36} online={isOnline} />
                    <div className="member-card__id">
                      <strong>{member.name}</strong>
                      <small className="muted" dir="ltr">{member.email}</small>
                    </div>
                    {member.muted ? (
                      <span className="status status--muted">{t('members.status.muted')}</span>
                    ) : isOnline ? (
                      <span className="status status--online">{t('members.status.online')}</span>
                    ) : (
                      <span className="status">{t('members.status.offline')}</span>
                    )}
                  </div>
                  <div className="member-card__meta">
                    <span className={`tag${member.role === 'admin' ? ' tag--admin' : ''}`}>
                      {t(`auth.role.${member.role}`)}
                    </span>
                    <span className="muted">{member.jobTitle}</span>
                    <span className="muted mono">
                      {member.messageCount} {t('overview.messages')}
                    </span>
                  </div>
                  {isAdmin && member.id !== me?.id ? (
                    <button
                      type="button"
                      className="btn btn--tiny member-card__action"
                      disabled={busyId === member.id}
                      onClick={() => toggleMute(member)}
                    >
                      {member.muted ? t('members.unmute') : t('members.mute')}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {data ? (
          <footer className="table-foot">
            <span className="muted">{t('members.showing', { from, to, total: data.total })}</span>
            <div className="pager">
              <button type="button" className="btn btn--tiny" disabled={data.page <= 1} onClick={() => setPage(page - 1)}>
                <Icon name="left" size={14} />
                {t('members.prev')}
              </button>
              <button
                type="button"
                className="btn btn--tiny"
                disabled={data.page >= data.pages}
                onClick={() => setPage(page + 1)}
              >
                {t('members.next')}
                <Icon name="right" size={14} />
              </button>
            </div>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
