import {
  adoptRemote,
  advanceCursor,
  apiBase,
  applyPushResults,
  chunk,
  mergePull,
  pendingPayload,
} from './sync-logic.js';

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
        return { url: String(parsed.url || ''), token: String(parsed.token || ''), off: Boolean(parsed.off) };
      }
    }
  } catch {
    /* ignore */
  }
  return { url: '', token: '', off: false };
}

export function writeSyncSettings(settings) {
  lsSet(SYNC_SETTINGS_KEY, JSON.stringify({
    url: settings.url || '',
    token: settings.token || '',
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
  if (res.status === 401) message = 'The server rejected the token.';
  const error = new Error(message);
  error.status = res.status;
  throw error;
}

export function createSyncController({
  store,
  statusEl,
  onItemsChanged,
  toast,
} = {}) {
  let phase = 'local';
  let detail = '';
  let timer = null;
  let syncing = false;
  let queued = false;
  let probeCache = null;
  let sessionReady = false;

  function pendingCount(items) {
    return (items || []).filter((item) => item?.pendingSync).length;
  }

  async function renderStatus() {
    if (!statusEl) return;
    const items = store ? await store.getAllItems() : [];
    const n = pendingCount(items);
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

  async function pushAll(base, token) {
    const local = await store.getAllItems();
    const batch = pendingPayload(local);
    if (!batch.length) return;
    const sent = {};
    for (const item of batch) sent[item.id] = item.updatedAt;
    for (const part of chunk(batch, 200)) {
      const res = await syncFetch(`${base}/api/v1/sync`, 'POST', { items: part }, token);
      if (!res.ok) await syncError(res);
      const body = await res.json();
      const current = await store.getAllItems();
      const next = applyPushResults(current, body?.results || [], sent);
      await persistItems(next);
    }
  }

  async function pullAll(base, token) {
    for (;;) {
      const since = Number(await store.getMeta('syncRev', 0)) || 0;
      const res = await syncFetch(`${base}/api/v1/sync?since=${encodeURIComponent(String(since))}`, 'GET', null, token);
      if (!res.ok) await syncError(res);
      const page = (await res.json()) || {};
      const remote = (page.items || []).map((raw) => adoptRemote(raw)).filter(Boolean);
      const current = await store.getAllItems();
      const next = mergePull(current, remote);
      await persistItems(next);
      await store.setMeta('syncRev', advanceCursor(since, page.cursor));
      if (!page.hasMore) break;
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
      const token = readSyncSettings().token;
      await pushAll(base, token);
      await pullAll(base, token);
      sessionReady = true;
      if (phase === 'syncing') phase = 'idle';
      detail = '';
    } catch (error) {
      const missingToken = error?.status === 401 && !readSyncSettings().token;
      if (missingToken) {
        sessionReady = false;
        phase = 'local';
        detail = 'Paste the bearer token in Sync settings.';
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

  function bindSettingsDialog(dialog) {
    if (!dialog) return;
    const server = dialog.querySelector('#sync-server');
    const token = dialog.querySelector('#sync-token');
    const msg = dialog.querySelector('#sync-msg');

    const showMsg = (text, kind) => {
      if (!msg) return;
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.dataset.kind = kind || '';
    };

    const fill = () => {
      const settings = readSyncSettings();
      if (server) server.value = settings.url || '';
      if (token) token.value = settings.token || '';
      if (detail && phase === 'error') showMsg(detail, 'err');
      else showMsg('', '');
    };

    const open = () => {
      fill();
      dialog.showModal();
      server?.focus();
    };
    document.getElementById('btn-sync-settings')?.addEventListener('click', open);
    document.getElementById('btn-sync-settings-stats')?.addEventListener('click', open);
    dialog.querySelector('#btn-close-sync')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('#btn-save-sync')?.addEventListener('click', () => {
      const url = (server?.value || '').trim();
      const bearer = token?.value || '';
      if (url) {
        const base = apiBase(url);
        if (!base) {
          showMsg('Enter the full server address, including the scheme.', 'err');
          return;
        }
        if (server) server.value = base;
        writeSyncSettings({ url: base, token: bearer, off: false });
        showMsg('Saved. Sync will use that server.', 'ok');
      } else {
        writeSyncSettings({ url: '', token: bearer, off: false });
        showMsg('Saved. If this site hosts Cubby, sync will use it.', 'ok');
      }
      probeCache = null;
      sessionReady = false;
      scheduleSync(0);
    });
    dialog.querySelector('#btn-sync-now-modal')?.addEventListener('click', async () => {
      dialog.querySelector('#btn-save-sync')?.click();
      await onSyncNowClick(showMsg);
    });
    dialog.querySelector('#btn-sync-off')?.addEventListener('click', () => {
      writeSyncSettings({ url: server?.value || '', token: token?.value || '', off: true });
      probeCache = null;
      sessionReady = false;
      phase = 'local';
      renderStatus();
      showMsg('Sync is off. Items stay on this device. Export still works.', 'ok');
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
    if (!readSyncSettings().token) {
      const probe = await syncFetch(`${base}/api/v1/sync?since=0`, 'GET', null, '');
      if (probe.status === 401) {
        document.getElementById('sync-dialog')?.showModal();
        const text = 'Paste the bearer token in Sync settings.';
        if (showMsg) showMsg(text, 'err');
        else toast?.(text);
        phase = 'local';
        await renderStatus();
        return;
      }
    }
    if (globalThis.navigator?.onLine === false) {
      phase = 'offline';
      await renderStatus();
      toast?.('This device is offline. Items stay here and sync when it is back online.');
      return;
    }
    await syncNow();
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
    onSyncNowClick,
    resolveBase,
  };
}
