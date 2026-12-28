import {
  adoptRemote,
  advanceCursor,
  apiBase,
  applyPushResults,
  chunk,
  mergePull,
  pendingPayload,
} from './sync-logic.js';
import {
  applyHistoryPushResults,
  mergeHistory,
  pendingHistoryPayload,
} from './history.js';
import {
  changePassword,
  clearSession,
  fetchDirectory,
  fetchMe,
  login,
  logout,
  readSession,
} from './auth.js';

export const SYNC_SETTINGS_KEY = 'cubby.syncSettings.v1';
export const SYNC_DEBOUNCE_MS = 1500;

function lsGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function lsSet(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function readSyncSettings() {
  try {
    const raw = lsGet(SYNC_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { url: String(parsed.url || ''), off: Boolean(parsed.off) };
      }
    }
  } catch {
    /* ignore */
  }
  return { url: '', off: false };
}

export function writeSyncSettings(settings) {
  lsSet(SYNC_SETTINGS_KEY, JSON.stringify({
    url: settings.url || '',
    off: Boolean(settings.off),
  }));
}

function sameOriginBase() {
  try {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '';
    return location.origin;
  } catch {
    return '';
  }
}

async function syncFetch(url, method, payload, token) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => {
    try { ctrl.abort(); } catch { /* ignore */ }
  }, 20000) : null;
  const headers = { Accept: 'application/json' };
  if (payload != null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(url, {
      method,
      headers,
      cache: 'no-store',
      body: payload != null ? JSON.stringify(payload) : undefined,
      signal: ctrl?.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function syncError(res) {
  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  let message = body?.error || `Sync failed (${res.status})`;
  if (res.status === 401) message = 'Sign in to sync.';
  const error = new Error(message);
  error.status = res.status;
  throw error;
}

export function createSyncController({
  store,
  statusEl,
  onItemsChanged,
  onSessionChanged,
  toast,
} = {}) {
  let phase = 'local';
  let detail = '';
  let timer = null;
  let syncing = false;
  let queued = false;
  let probeCache = null;
  let sessionReady = false;

  function pendingCount(items, history) {
    const itemN = (items || []).filter((item) => item?.pendingSync).length;
    const histN = (history || []).filter((entry) => entry?.pendingSync).length;
    return itemN + histN;
  }

  async function renderStatus() {
    if (!statusEl) return;
    const items = store ? await store.getAllItems() : [];
    const history = store?.getAllHistory ? await store.getAllHistory() : [];
    const n = pendingCount(items, history);
    const offline = globalThis.navigator?.onLine === false;
    const configured = Boolean(syncActiveBase()) && sessionReady;
    let text = 'Local only';
    let state = 'local';
    if (phase === 'syncing') {
      text = 'Syncing…';
      state = 'syncing';
    } else if (!configured) {
      text = 'Local only';
      state = 'local';
    } else if (phase === 'error') {
      text = 'Sync error';
      state = 'error';
    } else if (offline) {
      text = n ? `Offline · ${n} pending` : 'Offline';
      state = 'offline';
    } else if (n > 0) {
      text = n === 1 ? '1 pending' : `${n} pending`;
      state = 'pending';
    } else {
      text = 'Synced';
      state = 'synced';
    }
    statusEl.dataset.state = state;
    statusEl.textContent = text;
    statusEl.setAttribute('aria-label', text);
    updateMenuBadge(state);
  }

  function updateMenuBadge(state) {
    const badge = globalThis.document?.getElementById('menu-badge');
    const trigger = globalThis.document?.getElementById('btn-app-menu');
    const alert = state === 'pending' || state === 'offline' || state === 'error';
    if (badge) {
      badge.hidden = !alert;
      badge.dataset.state = state;
    }
    if (trigger) {
      trigger.dataset.syncState = state;
      const baseLabel = 'Menu';
      trigger.setAttribute('aria-label', alert ? `${baseLabel}, sync ${state}` : baseLabel);
    }
  }

  function syncActiveBase() {
    const settings = readSyncSettings();
    if (settings.off) return '';
    const custom = apiBase(settings.url);
    if (custom) return custom;
    return probeCache || '';
  }

  async function probe(base) {
    try {
      const res = await syncFetch(`${base}/healthz`, 'GET', null, '');
      if (!res.ok) return false;
      const body = await res.json();
      return Boolean(body && body.status === 'ok');
    } catch {
      return false;
    }
  }

  async function resolveBase() {
    const settings = readSyncSettings();
    if (settings.off) return '';
    const custom = apiBase(settings.url);
    if (custom) return custom;
    if (probeCache !== null) return probeCache;
    const origin = sameOriginBase();
    if (!origin) {
      probeCache = '';
      return '';
    }
    probeCache = (await probe(origin)) ? origin : '';
    return probeCache;
  }

  function scheduleSync(delay) {
    if (timer) clearTimeout(timer);
    const wait = delay == null ? SYNC_DEBOUNCE_MS : delay;
    timer = setTimeout(() => {
      timer = null;
      autoSync();
    }, wait);
  }

  async function autoSync() {
    const settings = readSyncSettings();
    if (settings.off) {
      phase = 'local';
      await renderStatus();
      return;
    }
    try {
      const base = await resolveBase();
      if (!base) {
        phase = 'local';
        await renderStatus();
        return;
      }
      if (globalThis.navigator?.onLine === false) {
        phase = 'offline';
        await renderStatus();
        return;
      }
      await syncNow({ quiet: true });
    } catch {
      phase = 'error';
      await renderStatus();
    }
  }

  async function persistItems(items) {
    await store.putItems(items);
    if (onItemsChanged) await onItemsChanged();
  }

  async function persistHistory(entries) {
    if (store.putHistoryEntries) await store.putHistoryEntries(entries);
  }

  async function pushAll(base, token) {
    const local = await store.getAllItems();
    const history = store.getAllHistory ? await store.getAllHistory() : [];
    const batch = pendingPayload(local);
    const historyBatch = pendingHistoryPayload(history);
    if (!batch.length && !historyBatch.length) return;
    const sent = {};
    for (const item of batch) sent[item.id] = item.updatedAt;
    const itemParts = chunk(batch, 200);
    const historyParts = chunk(historyBatch, 200);
    const rounds = Math.max(itemParts.length, historyParts.length, 1);
    for (let i = 0; i < rounds; i += 1) {
      const items = itemParts[i] || [];
      const partHistory = historyParts[i] || [];
      if (!items.length && !partHistory.length) continue;
      const res = await syncFetch(`${base}/api/v1/sync`, 'POST', { items, history: partHistory }, token);
      if (!res.ok) await syncError(res);
      const body = await res.json();
      if (items.length) {
        const current = await store.getAllItems();
        const next = applyPushResults(current, body?.results || [], sent);
        await persistItems(next);
      }
      if (partHistory.length && store.getAllHistory) {
        const currentHistory = await store.getAllHistory();
        await persistHistory(applyHistoryPushResults(currentHistory, body?.historyResults || []));
      }
    }
  }

  async function pullAll(base, token) {
    for (;;) {
      const since = Number(await store.getMeta('syncRev', 0)) || 0;
      const historySince = Number(await store.getMeta('historyRev', 0)) || 0;
      const res = await syncFetch(
        `${base}/api/v1/sync?since=${encodeURIComponent(String(since))}&historySince=${encodeURIComponent(String(historySince))}`,
        'GET',
        null,
        token,
      );
      if (!res.ok) await syncError(res);
      const page = (await res.json()) || {};
      const remote = (page.items || []).map((raw) => adoptRemote(raw)).filter(Boolean);
      const current = await store.getAllItems();
      const next = mergePull(current, remote);
      await persistItems(next);
      if (store.getAllHistory) {
        const localHistory = await store.getAllHistory();
        await persistHistory(mergeHistory(localHistory, page.history || []));
      }
      await store.setMeta('syncRev', advanceCursor(since, page.cursor));
      await store.setMeta('historyRev', advanceCursor(historySince, page.historyCursor));
      if (!page.hasMore && !page.historyHasMore) break;
    }
    try {
      const users = await fetchDirectory(base);
      await store.setMeta('userDirectory', users);
    } catch {
      /* directory is optional for labels */
    }
  }

  async function syncNow({ quiet = false } = {}) {
    if (syncing) {
      queued = true;
      return;
    }
    syncing = true;
    phase = 'syncing';
    await renderStatus();
    try {
      const base = await resolveBase();
      if (!base) {
        phase = 'local';
        return;
      }
      if (globalThis.navigator?.onLine === false) {
        phase = 'offline';
        return;
      }
      const token = readSession().token;
      if (!token) {
        sessionReady = false;
        phase = 'local';
        detail = 'Sign in to sync.';
        if (!quiet) toast?.(detail);
        return;
      }
      await pushAll(base, token);
      await pullAll(base, token);
      try {
        await fetchMe(base, token);
        onSessionChanged?.();
      } catch {
        /* keep the cached user */
      }
      sessionReady = true;
      if (phase === 'syncing') phase = 'idle';
      detail = '';
    } catch (error) {
      if (error?.status === 401) {
        clearSession();
        sessionReady = false;
        phase = 'local';
        detail = 'Sign in to sync.';
        onSessionChanged?.();
        if (!quiet) toast?.(detail);
      } else {
        phase = 'error';
        detail = error?.message || 'Sync failed';
        if (!quiet) toast?.(detail);
      }
    } finally {
      syncing = false;
      await renderStatus();
      if (queued) {
        queued = false;
        await syncNow({ quiet });
      }
    }
  }

  let openSettingsDialog = () => {
    globalThis.document?.getElementById('sync-dialog')?.showModal();
  };

  function bindSettingsDialog(dialog) {
    if (!dialog) return;
    const server = dialog.querySelector('#sync-server');
    const username = dialog.querySelector('#sync-username');
    const password = dialog.querySelector('#sync-password');
    const signedIn = dialog.querySelector('#sync-signed-in');
    const loginFields = dialog.querySelector('#sync-login-fields');
    const sessionActions = dialog.querySelector('#sync-session-actions');
    const msg = dialog.querySelector('#sync-msg');

    const showMsg = (text, kind) => {
      if (!msg) return;
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.dataset.kind = kind || '';
    };

    const fill = () => {
      const settings = readSyncSettings();
      const session = readSession();
      if (server) server.value = settings.url || '';
      if (username) username.value = session.user?.username || '';
      if (password) password.value = '';
      const signed = Boolean(session.token && session.user);
      if (signedIn) {
        signedIn.hidden = !signed;
        signedIn.textContent = signed ? `Signed in as ${session.user.displayName || session.user.username}` : '';
      }
      if (loginFields) loginFields.hidden = signed;
      if (sessionActions) sessionActions.hidden = !signed;
      const loginBtn = dialog.querySelector('#btn-login');
      if (loginBtn) loginBtn.hidden = signed;
      if (detail && phase === 'error') showMsg(detail, 'err');
      else showMsg('', '');
    };

    const open = () => {
      fill();
      dialog.showModal();
      server?.focus();
    };
    openSettingsDialog = open;
    document.getElementById('btn-sync-settings')?.addEventListener('click', open);
    document.getElementById('btn-sync-settings-stats')?.addEventListener('click', open);
    dialog.querySelector('#btn-close-sync')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('#btn-save-sync')?.addEventListener('click', () => {
      const url = (server?.value || '').trim();
      if (url) {
        const base = apiBase(url);
        if (!base) {
          showMsg('Enter the full server address, including the scheme.', 'err');
          return;
        }
        if (server) server.value = base;
        writeSyncSettings({ url: base, off: false });
        showMsg('Saved. Sync will use that server.', 'ok');
      } else {
        writeSyncSettings({ url: '', off: false });
        showMsg('Saved. If this site hosts Cubby, sync will use it.', 'ok');
      }
      probeCache = null;
      sessionReady = false;
      scheduleSync(0);
    });
    dialog.querySelector('#btn-login')?.addEventListener('click', async () => {
      dialog.querySelector('#btn-save-sync')?.click();
      const base = await resolveBase();
      if (!base) {
        showMsg('No sync server yet. Paste the cluster address, or open this page from that server.', 'err');
        return;
      }
      try {
        await login(base, { username: username?.value || '', password: password?.value || '' });
        if (password) password.value = '';
        sessionReady = false;
        onSessionChanged?.();
        fill();
        showMsg('Signed in.', 'ok');
        await syncNow();
      } catch (error) {
        showMsg(error.message || 'Could not sign in.', 'err');
      }
    });
    dialog.querySelector('#btn-logout')?.addEventListener('click', async () => {
      const base = await resolveBase();
      await logout(base);
      sessionReady = false;
      phase = 'local';
      onSessionChanged?.();
      fill();
      await renderStatus();
      showMsg('Signed out. Items stay on this device.', 'ok');
    });
    dialog.querySelector('#btn-change-password')?.addEventListener('click', () => {
      document.getElementById('password-dialog')?.showModal();
    });
    dialog.querySelector('#btn-sync-now-modal')?.addEventListener('click', async () => {
      dialog.querySelector('#btn-save-sync')?.click();
      await onSyncNowClick(showMsg);
    });
    dialog.querySelector('#btn-sync-off')?.addEventListener('click', () => {
      writeSyncSettings({ url: server?.value || '', off: true });
      probeCache = null;
      sessionReady = false;
      phase = 'local';
      renderStatus();
      showMsg('Sync is off. Items stay on this device. Export still works.', 'ok');
    });
  }

  function bindPasswordDialog(dialog) {
    if (!dialog) return;
    const msg = dialog.querySelector('#password-msg');
    dialog.querySelector('#btn-close-password')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('#btn-save-password')?.addEventListener('click', async () => {
      const currentPassword = dialog.querySelector('#password-current')?.value || '';
      const newPassword = dialog.querySelector('#password-new')?.value || '';
      const base = await resolveBase();
      try {
        await changePassword(base, { currentPassword, newPassword });
        dialog.querySelector('#password-current').value = '';
        dialog.querySelector('#password-new').value = '';
        if (msg) {
          msg.hidden = false;
          msg.textContent = 'Password changed.';
          msg.dataset.kind = 'ok';
        }
        toast?.('Password changed.');
        dialog.close();
      } catch (error) {
        if (msg) {
          msg.hidden = false;
          msg.textContent = error.message || 'Could not change password.';
          msg.dataset.kind = 'err';
        }
      }
    });
  }

  async function onSyncNowClick(showMsg) {
    const settings = readSyncSettings();
    if (settings.off) {
      document.getElementById('sync-dialog')?.showModal();
      showMsg?.('Sync is off. Save a server to turn it on.', 'err');
      return;
    }
    const base = await resolveBase();
    if (!base) {
      document.getElementById('sync-dialog')?.showModal();
      const text = 'No sync server yet. Paste the cluster address, or open this page from that server and leave the address blank.';
      if (showMsg) showMsg(text, 'err');
      else toast?.(text);
      return;
    }
    if (!readSession().token) {
      document.getElementById('sync-dialog')?.showModal();
      const text = 'Sign in to sync.';
      if (showMsg) showMsg(text, 'err');
      else toast?.(text);
      phase = 'local';
      await renderStatus();
      return;
    }
    if (globalThis.navigator?.onLine === false) {
      phase = 'offline';
      await renderStatus();
      toast?.('This device is offline. Items stay here and sync when it is back online.');
      return;
    }
    await syncNow();
  }

  async function signOut() {
    const base = await resolveBase();
    await logout(base);
    sessionReady = false;
    phase = 'local';
    onSessionChanged?.();
    await renderStatus();
    toast?.('Signed out. Items stay on this device.');
  }

  function start() {
    renderStatus();
    scheduleSync(0);
    globalThis.addEventListener('online', () => scheduleSync(0));
    globalThis.addEventListener('offline', () => {
      renderStatus();
    });
  }

  return {
    start,
    scheduleSync,
    syncNow,
    renderStatus,
    bindSettingsDialog,
    bindPasswordDialog,
    onSyncNowClick,
    resolveBase,
    openSettings: () => openSettingsDialog(),
    signOut,
  };
}
