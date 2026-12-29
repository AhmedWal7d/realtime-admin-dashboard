import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api, clearToken, getToken, setToken } from './api.js';
import { AuthProvider } from './components/AuthContext.jsx';
import { SocketProvider } from './components/SocketContext.jsx';
import { Spinner } from './components/ui.jsx';
import { useI18n } from './i18n.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import Members from './pages/Members.jsx';
import Chat from './pages/Chat.jsx';

export default function App() {
  const { t } = useI18n();
  const [state, setState] = useState({ loading: true, token: null, user: null });

  useEffect(() => {
    const token = getToken();
    if (!token) return setState({ loading: false, token: null, user: null });
    api
      .me(token)
      .then(({ user }) => setState({ loading: false, token, user }))
      .catch(() => {
        clearToken();
        setState({ loading: false, token: null, user: null });
      });
  }, []);

  if (state.loading) {
    return (
      <div className="boot">
        <Spinner label={t('common.loading')} />
      </div>
    );
  }

  if (!state.user) {
    return (
      <Login
        onSignedIn={(token, user) => {
          setToken(token);
          setState({ loading: false, token, user });
        }}
      />
    );
  }

  return (
    <SocketProvider token={state.token} user={state.user}>
      <AuthProvider value={state.user}>
      <Routes>
        <Route
          element={
            <Layout
              user={state.user}
              onSignOut={() => {
                clearToken();
                setState({ loading: false, token: null, user: null });
              }}
            />
          }
        >
          <Route index element={<Overview />} />
          <Route path="members" element={<Members />} />
          <Route path="chat" element={<Chat />} />
          <Route path="chat/:slug" element={<Chat />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </AuthProvider>
    </SocketProvider>
  );
}
