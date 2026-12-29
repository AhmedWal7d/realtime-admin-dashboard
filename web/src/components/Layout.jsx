import { NavLink, Outlet } from 'react-router-dom';
import { useI18n } from '../i18n.jsx';
import { Avatar, Icon } from './ui.jsx';
import { useSocket } from './SocketContext.jsx';

export default function Layout({ user, onSignOut }) {
  const { t, lang, setLang } = useI18n();
  const { connected, online } = useSocket();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark">R</span>
          <span className="brand__text">
            <strong>{t('app.name')}</strong>
            <small>{t('app.tagline')}</small>
          </span>
        </div>

        <nav className="nav">
          <p className="nav__label">{t('nav.workspace')}</p>
          <NavLink to="/" end className={({ isActive }) => `nav__item${isActive ? ' is-active' : ''}`}>
            <Icon name="overview" />
            <span>{t('nav.overview')}</span>
          </NavLink>
          <NavLink to="/members" className={({ isActive }) => `nav__item${isActive ? ' is-active' : ''}`}>
            <Icon name="users" />
            <span>{t('nav.members')}</span>
          </NavLink>
          <NavLink to="/chat" className={({ isActive }) => `nav__item${isActive ? ' is-active' : ''}`}>
            <Icon name="chat" />
            <span>{t('nav.chat')}</span>
          </NavLink>
        </nav>

        <div className="sidebar__foot">
          <div className="me">
            <Avatar name={user.name} color={user.color} size={34} online={connected} />
            <div className="me__text">
              <strong>{user.name}</strong>
              <small>{user.jobTitle || t(`auth.role.${user.role}`)}</small>
            </div>
          </div>
          <div className="sidebar__actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              title={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Icon name="globe" size={16} />
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button type="button" className="ghost-btn" onClick={onSignOut}>
              <Icon name="logout" size={16} />
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="main__status">
          <span className={`pill pill--${connected ? 'live' : 'warn'}`}>
            <span className="pill__dot" />
            {connected ? t('common.connected') : t('common.reconnecting')}
          </span>
          <span className="main__online">
            <span className="pill__dot pill__dot--muted" />
            {online.size} {t('common.online').toLowerCase()}
          </span>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
