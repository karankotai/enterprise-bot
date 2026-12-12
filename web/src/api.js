const TOKEN_KEY = 'ipl_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(method, path, body) {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (username, password) =>
    request('POST', '/auth/register', { username, password }),
  login: (username, password) =>
    request('POST', '/auth/login', { username, password }),
  me: () => request('GET', '/auth/me'),
  teams: () => request('GET', '/teams'),
  subscriptions: () => request('GET', '/subscriptions'),
  subscribe: (teamId, fields) =>
    request('POST', '/subscriptions', { teamId, fields }),
  unsubscribe: (teamId) => request('DELETE', `/subscriptions/${teamId}`),
  notifications: ({ unread = false, limit } = {}) => {
    const q = new URLSearchParams();
    if (unread) q.set('unread', '1');
    if (limit) q.set('limit', String(limit));
    const s = q.toString();
    return request('GET', `/notifications${s ? `?${s}` : ''}`);
  },
  markAllRead: () => request('POST', '/notifications/read-all'),
  matches: () => request('GET', '/matches'),
};
