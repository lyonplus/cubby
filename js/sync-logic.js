/**
 * Cubby offline sync helpers. No network and no DOM, so Node tests can import this file.
 * Tombstones stay in the same items list with deletedAt set.
 */

import { coerceStoredItem } from './items.js';

export function timeCmp(a, b) {
  const ta = Date.parse(a || '');
  const tb = Date.parse(b || '');
  const left = Number.isFinite(ta) ? ta : 0;
  const right = Number.isFinite(tb) ? tb : 0;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Server URL the user typed, or "" when it is not an http(s) URL. */
export function apiBase(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  let path = url.pathname.replace(/\/+$/, '');
  path = path.replace(/\/api\/v1\/sync$/, '').replace(/\/healthz$/, '');
  return url.origin + path;
}

export function adoptRemote(row) {
  const item = coerceStoredItem(row);
  if (!item) return null;
  return { ...item, pendingSync: false, deletedAt: item.deletedAt || null };
}

function cloneItem(item) {
  return { ...item, fields: { ...(item.fields || {}) } };
}

/**
 * Remote wins unless this device has a pending write with a newer updatedAt.
 * Tombstones stay in the list. A newer remote row brings a deleted item back.
 */
export function mergePull(localItems, remoteItems) {
  const byId = new Map((localItems || []).map((item) => [item.id, cloneItem(item)]));
  for (const remote of remoteItems || []) {
    const adopted = adoptRemote(remote);
    if (!adopted) continue;
    const local = byId.get(adopted.id);
    if (local && local.pendingSync && timeCmp(local.updatedAt, adopted.updatedAt) > 0) continue;
    byId.set(adopted.id, adopted);
  }
  return [...byId.values()];
}

export function pendingPayload(items) {
  return (items || [])
    .filter((item) => item && item.pendingSync)
    .map((item) => {
      const copy = cloneItem(item);
      delete copy.pendingSync;
      delete copy.syncRev;
      delete copy.createdBy;
      delete copy.updatedBy;
      delete copy.createdByName;
      delete copy.updatedByName;
      return copy;
    });
}

/**
 * sent maps id -> updatedAt that was posted. A local edit during the request
 * has a different updatedAt and stays pending. A conflict adopts the server
 * row unless that newer local edit is strictly later than the server copy.
 */
export function applyPushResults(localItems, results, sent) {
  const byId = new Map((localItems || []).map((item) => [item.id, cloneItem(item)]));
  for (const result of results || []) {
    if (!result || result.id == null) continue;
    const id = String(result.id);
    const local = byId.get(id);
    if (!local) continue;
    const sentAt = sent ? sent[id] : undefined;
    const editedSince = sentAt != null && sentAt !== '' && local.updatedAt !== sentAt;
    if ((result.status === 'accepted' || result.status === 'unchanged') && !editedSince) {
      local.pendingSync = false;
      byId.set(id, local);
      continue;
    }
    if (result.status === 'conflict' && result.item) {
      if (editedSince && timeCmp(local.updatedAt, result.item.updatedAt) > 0) continue;
      const adopted = adoptRemote(result.item);
      if (adopted) byId.set(id, adopted);
    }
  }
  return [...byId.values()];
}

export function advanceCursor(current, next) {
  const num = (value) => {
    const n = typeof value === 'number' ? value : parseInt(value, 10);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  };
  const cursor = num(current);
  const incoming = num(next);
  return incoming > cursor ? incoming : cursor;
}

export function chunk(list, size) {
  const out = [];
  const n = size > 0 ? size : (list || []).length || 1;
  for (let i = 0; i < (list || []).length; i += n) out.push(list.slice(i, i + n));
  return out;
}
