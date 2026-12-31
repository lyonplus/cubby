export const SESSION_KEY = 'cubby.session.v1';

function lsGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function lsSet(key, value) {
  try {
    if (value == null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function readSession() {
  try {
    const raw = lsGet(SESSION_KEY);
    if (!raw) return { token: '', user: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { token: '', user: null };
    return {
      token: String(parsed.token || ''),
      user: parsed.user && typeof parsed.user === 'object' ? parsed.user : null,
    };
  } catch {
    return { token: '', user: null };
  }
}

export function writeSession(session) {
  if (!session?.token) {
    lsSet(SESSION_KEY, null);
    return { token: '', user: null };
  }
  const next = { token: String(session.token), user: session.user || null };
  lsSet(SESSION_KEY, JSON.stringify(next));
  return next;
}

export function clearSession() {
  return writeSession(null);
}

export function currentUser() {
  return readSession().user;
}

export function isAdmin(user = currentUser()) {
  return Boolean(user && user.role === 'admin' && !user.disabled);
}

async function apiFetch(base, path, { method = 'GET', token = '', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body != null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    cache: 'no-store',
    body: body != null ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const error = new Error(data?.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}

export async function login(base, { username, password, device } = {}) {
  const data = await apiFetch(base, '/api/v1/login', {
    method: 'POST',
    body: { username, password, device: device || globalThis.navigator?.userAgent || '' },
  });
  return writeSession({ token: data.token, user: data.user });
}

export async function logout(base) {
  const session = readSession();
  if (base && session.token) {
    try {
      await apiFetch(base, '/api/v1/logout', { method: 'POST', token: session.token, body: {} });
    } catch {
      /* still clear local session */
    }
  }
  return clearSession();
}

export async function fetchMe(base, token = readSession().token) {
  if (!base || !token) return null;
  const data = await apiFetch(base, '/api/v1/me', { token });
  const session = readSession();
  writeSession({ token: session.token || token, user: data.user });
  return data.user;
}

export async function changePassword(base, { currentPassword, newPassword }) {
  return apiFetch(base, '/api/v1/password', {
    method: 'POST',
    token: readSession().token,
    body: { currentPassword, newPassword },
  });
}

export async function fetchDirectory(base) {
  const data = await apiFetch(base, '/api/v1/directory', { token: readSession().token });
  return data.users || [];
}

export async function listUsers(base) {
  const data = await apiFetch(base, '/api/v1/users', { token: readSession().token });
  return data.users || [];
}

export async function createUser(base, payload) {
  const data = await apiFetch(base, '/api/v1/users', {
    method: 'POST',
    token: readSession().token,
    body: payload,
  });
  return data.user;
}

export async function updateUser(base, id, payload) {
  const data = await apiFetch(base, `/api/v1/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token: readSession().token,
    body: payload,
  });
  return data.user;
}

export async function deleteUser(base, id) {
  return apiFetch(base, `/api/v1/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: readSession().token,
  });
}

export async function resetUserPassword(base, id, password) {
  return apiFetch(base, `/api/v1/users/${encodeURIComponent(id)}/password`, {
    method: 'POST',
    token: readSession().token,
    body: { password },
  });
}

export async function revokeUserSessions(base, id) {
  return apiFetch(base, `/api/v1/users/${encodeURIComponent(id)}/revoke-sessions`, {
    method: 'POST',
    token: readSession().token,
    body: {},
  });
}
