import { useState } from 'react';
import { api } from '../api.js';
import { Icon } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

const DEMO_PASSWORD = 'rased2026';
const DEMO_ACCOUNTS = [
  { name: 'Omar Hany', email: 'omar@rased.app', role: 'admin' },
  { name: 'Salma Adel', email: 'salma@rased.app', role: 'agent' },
];

export default function Login({ onSignedIn }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('omar@rased.app');
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function enterDemo() {
    setBusy(true);
    setError('');
    try {
      const { token, user } = await api.login('omar@rased.app', DEMO_PASSWORD);
      onSignedIn(token, user);
    } catch {
      setError(t('auth.error'));
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, user } = await api.login(email.trim(), password);
      onSignedIn(token, user);
    } catch {
      setError(t('auth.error'));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth__aside">
        <div className="brand brand--light">
          <span className="brand__mark">R</span>
          <span className="brand__text">
            <strong>{t('app.name')}</strong>
            <small>{t('app.tagline')}</small>
          </span>
        </div>
        <h1 className="auth__headline">A calm console for a support team that works in real time.</h1>
        <p className="auth__lede">
          Live counters, a searchable team directory, and one chat where escalations actually get answered.
        </p>
        <ul className="auth__facts">
          <li>
            <Icon name="chat" size={16} />
            Socket.IO chat with channels, presence and typing
          </li>
          <li>
            <Icon name="users" size={16} />
            Member directory with filters and moderation
          </li>
          <li>
            <Icon name="overview" size={16} />
            Counters and hourly volume straight from the database
          </li>
        </ul>
      </section>

      <section className="auth__panel">
        <form className="auth__form" onSubmit={submit}>
          <h2>{t('auth.title')}</h2>
          <p className="muted">{t('auth.subtitle')}</p>

          <button type="button" className="btn btn--primary btn--wide demo-enter" onClick={enterDemo} disabled={busy}>
            <span className="demo-enter__ar" dir="rtl">دخول كتجربة</span>
            <small>Enter the demo dashboard</small>
          </button>
          <p className="demo-enter__note">{t('auth.demoNote')}</p>

          <label className="field">
            <span>{t('auth.email')}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              dir="ltr"
              required
            />
          </label>

          <label className="field">
            <span>{t('auth.password')}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              dir="ltr"
              required
            />
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn--primary btn--wide" disabled={busy}>
            {busy ? t('auth.signingIn') : t('auth.submit')}
          </button>

          <div className="demo">
            <p className="demo__title">{t('auth.demo')}</p>
            <p className="demo__hint">{t('auth.demoHint')}</p>
            <ul className="demo__list">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.email}>
                  <button
                    type="button"
                    className="demo__item"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(DEMO_PASSWORD);
                      setError('');
                    }}
                  >
                    <span>
                      <strong>{account.name}</strong>
                      <small dir="ltr">{account.email}</small>
                    </span>
                    <span className="tag">{t(`auth.role.${account.role}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="demo__note">{t('auth.demoNote')}</p>
          </div>
        </form>
      </section>
    </div>
  );
}
