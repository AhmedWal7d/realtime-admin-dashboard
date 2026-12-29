import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getToken } from '../api.js';
import { useSocket } from '../components/SocketContext.jsx';
import { Icon, Spinner } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

export default function Overview() {
  const { t, locale } = useI18n();
  const { socket, online } = useSocket();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .stats(getToken())
        .then((data) => alive && setStats(data))
        .catch(() => alive && setError(true));
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => api.stats(getToken()).then(setStats).catch(() => {});
    socket.on('message:new', refresh);
    socket.on('message:deleted', refresh);
    socket.on('member:updated', refresh);
    return () => {
      socket.off('message:new', refresh);
      socket.off('message:deleted', refresh);
      socket.off('member:updated', refresh);
    };
  }, [socket]);

  if (error) return <p className="page-error">{t('common.error')}</p>;
  if (!stats) return <Spinner label={t('common.loading')} />;

  const delta = stats.messagesToday - stats.messagesYesterday;
  const max = Math.max(...stats.hourly.map((h) => h.count), 1);
  const hourFormat = new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true });
  const biggestChannel = Math.max(stats.perChannel[0]?.n || 1, 1);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1>{t('overview.title')}</h1>
          <p className="muted">{t('overview.subtitle')}</p>
        </div>
        <Link className="btn btn--ghost" to="/chat">
          <Icon name="chat" size={16} />
          {t('overview.openChat')}
        </Link>
      </header>

      <div className="stats">
        <article className="stat">
          <p className="stat__label">{t('overview.messagesToday')}</p>
          <p className="stat__value">{stats.messagesToday}</p>
          <p className={`stat__foot ${delta >= 0 ? 'is-up' : 'is-down'}`}>
            {delta >= 0 ? '+' : ''}
            {delta} {t('overview.vsYesterday')}
          </p>
        </article>
        <article className="stat">
          <p className="stat__label">{t('overview.online')}</p>
          <p className="stat__value">{Math.max(online.size, stats.online)}</p>
          <p className="stat__foot">{t('overview.live')}</p>
        </article>
        <article className="stat">
          <p className="stat__label">{t('overview.members')}</p>
          <p className="stat__value">{stats.members}</p>
          <p className="stat__foot">
            {stats.muted} {t('overview.muted')}
          </p>
        </article>
        <article className="stat">
          <p className="stat__label">{t('overview.channels')}</p>
          <p className="stat__value">{stats.perChannel.length}</p>
          <p className="stat__foot">
            {stats.perChannel.length} {t('overview.active')}
          </p>
        </article>
      </div>

      <div className="overview-grid">
        <section className="card card--chart">
          <div className="card__head">
            <h2>{t('overview.hourly')}</h2>
            <span className="muted">{t('overview.hourlyHint')}</span>
          </div>
          <div className="chart">
            {stats.hourly.map((bucket, index) => (
              <div className="chart__col" key={bucket.hour}>
                <span className="chart__count">{bucket.count || ''}</span>
                <div
                  className={`chart__bar${bucket.count === 0 ? ' is-empty' : ''}`}
                  style={{ height: `${Math.max((bucket.count / max) * 100, bucket.count ? 8 : 2)}%` }}
                  title={`${bucket.count} · ${hourFormat.format(new Date(bucket.hour))}`}
                />
                <span className="chart__tick">{index % 3 === 0 ? hourFormat.format(new Date(bucket.hour)) : ''}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>{t('overview.busiest')}</h2>
          </div>
          <ul className="ranking">
            {stats.perChannel.map((channel) => (
              <li key={channel.slug}>
                <div className="ranking__row">
                  <Link to={`/chat/${channel.slug}`}>#{channel.name}</Link>
                  <span className="mono">{channel.n}</span>
                </div>
                <div className="ranking__bar">
                  <span style={{ width: `${(channel.n / biggestChannel) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card card--activity">
          <div className="card__head">
            <h2>{t('overview.activity')}</h2>
          </div>
          {stats.activity.length === 0 ? (
            <p className="muted">{t('overview.noActivity')}</p>
          ) : (
            <ul className="activity">
              {stats.activity.map((event) => (
                <li key={event.id}>
                  <span className="activity__dot" />
                  <div>
                    <p>
                      {t(`event.${event.kind}`, {
                        actor: event.actor || '-',
                        subject: event.subject || '-',
                      })}
                    </p>
                    <small className="muted">
                      {new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
                        new Date(event.createdAt)
                      )}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
