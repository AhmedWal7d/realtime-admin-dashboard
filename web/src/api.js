const TOKEN_KEY = 'rased.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function request(path, { token, ...options } = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.error || `request_failed_${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: (token) => request('/auth/me', { token }),
  stats: (token) => request('/stats', { token }),
  channels: (token) => request('/channels', { token }),
  messages: (token, slug, { limit = 40, before } = {}) =>
    request(`/channels/${slug}/messages?limit=${limit}${before ? `&before=${before}` : ''}`, { token }),
  members: (token, params) => {
    const search = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    return request(`/members?${search.toString()}`, { token });
  },
};
