/**
 * Local item history. Diffs changed fields, including type-specific `fields` keys.
 * Entries are stored offline and pushed with sync.
 */

import { createId } from './items.js';
import { historyFieldLabel } from './schema.js';

const SHARED_KEYS = ['type', 'name', 'location', 'quantity', 'notes'];

function fieldValue(item, key) {
  if (!item) return null;
  if (key.startsWith('fields.')) {
    const inner = key.slice('fields.'.length);
    const value = item.fields?.[inner];
    return value === undefined ? null : value;
  }
  const value = item[key];
  return value === undefined ? null : value;
}

function isBlank(value) {
  return value == null || value === '' || value === false;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (isBlank(a) && isBlank(b)) return true;
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return JSON.stringify(a) === JSON.stringify(b);
}

export function diffItem(before, after) {
  const changes = {};
  const keys = new Set(SHARED_KEYS);
  for (const key of Object.keys(before?.fields || {})) keys.add(`fields.${key}`);
  for (const key of Object.keys(after?.fields || {})) keys.add(`fields.${key}`);
  for (const key of keys) {
    const oldValue = fieldValue(before, key);
    const newValue = fieldValue(after, key);
    if (!sameValue(oldValue, newValue)) {
      changes[key] = { old: oldValue, new: newValue };
    }
  }
  if (Boolean(before?.deletedAt) !== Boolean(after?.deletedAt)) {
    changes.deletedAt = { old: before?.deletedAt || null, new: after?.deletedAt || null };
  }
  return changes;
}

export function historyAction(before, after) {
  if (!before) return 'create';
  const wasDeleted = Boolean(before.deletedAt);
  const isDeleted = Boolean(after?.deletedAt);
  if (!wasDeleted && isDeleted) return 'delete';
  if (wasDeleted && !isDeleted) return 'restore';
  return 'update';
}

export function createHistoryEntry({
  item,
  before = null,
  after = null,
  action,
  user = null,
  now = new Date(),
  id,
} = {}) {
  const next = after || item;
  const prev = before;
  const resolvedAction = action || historyAction(prev, next);
  const changes = resolvedAction === 'create' && !prev
    ? diffItem({ fields: {} }, next)
    : diffItem(prev, next);
  const signedIn = Boolean(user?.id);
  return {
    id: id || createId(),
    itemId: next?.id || prev?.id,
    userId: signedIn ? user.id : null,
    userDisplayName: signedIn ? (user.displayName || user.username || '') : '',
    action: resolvedAction,
    at: (now instanceof Date ? now : new Date(now)).toISOString(),
    changes,
    attributedOnSync: !signedIn,
    pendingSync: true,
  };
}

export function coerceHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const itemId = typeof raw.itemId === 'string' ? raw.itemId.trim() : '';
  if (!id || !itemId) return null;
  const action = String(raw.action || '');
  if (!['create', 'update', 'delete', 'restore'].includes(action)) return null;
  const at = typeof raw.at === 'string' && raw.at ? raw.at : null;
  if (!at) return null;
  const changes = raw.changes && typeof raw.changes === 'object' && !Array.isArray(raw.changes) ? raw.changes : {};
  return {
    id,
    itemId,
    userId: raw.userId ? String(raw.userId) : null,
    userDisplayName: raw.userDisplayName ? String(raw.userDisplayName) : '',
    action,
    at,
    receivedAt: raw.receivedAt || null,
    changes,
    attributedOnSync: Boolean(raw.attributedOnSync),
    pendingSync: Boolean(raw.pendingSync),
    syncRev: raw.syncRev || 0,
  };
}

export function mergeHistory(localEntries, remoteEntries) {
  const byId = new Map((localEntries || []).map((entry) => [entry.id, { ...entry, changes: { ...(entry.changes || {}) } }]));
  for (const raw of remoteEntries || []) {
    const adopted = coerceHistoryEntry({ ...raw, pendingSync: false });
    if (!adopted) continue;
    const local = byId.get(adopted.id);
    if (local?.pendingSync) continue;
    byId.set(adopted.id, adopted);
  }
  return [...byId.values()];
}

export function pendingHistoryPayload(entries) {
  return (entries || [])
    .filter((entry) => entry?.pendingSync)
    .map((entry) => ({
      id: entry.id,
      itemId: entry.itemId,
      action: entry.action,
      at: entry.at,
      changes: entry.changes || {},
      attributedOnSync: Boolean(entry.attributedOnSync),
    }));
}

export function applyHistoryPushResults(localEntries, results) {
  const accepted = new Set(
    (results || [])
      .filter((result) => result && (result.status === 'accepted' || result.status === 'unchanged'))
      .map((result) => String(result.id)),
  );
  return (localEntries || []).map((entry) => (
    accepted.has(entry.id) ? { ...entry, pendingSync: false } : entry
  ));
}

export function historyForItem(entries, itemId) {
  return (entries || [])
    .filter((entry) => entry.itemId === itemId)
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')) || String(b.id).localeCompare(String(a.id)));
}

export function displayUserName(userId, directory, fallback = 'Unknown') {
  if (!userId) return fallback;
  const row = (directory || []).find((user) => user.id === userId);
  return row?.displayName || row?.username || fallback;
}

export function historyActorLabel(entry, directory) {
  const name = entry?.userDisplayName || displayUserName(entry?.userId, directory, entry?.userId ? 'Unknown' : 'Unknown');
  if (entry?.attributedOnSync) return `${name} (signed in later)`;
  return name || 'Unknown';
}

export function formatLocalDateTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '';
  return date.toLocaleString();
}

export function formatChangeValue(value) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function changeLines(changes, { type } = {}) {
  return Object.entries(changes || {}).map(([key, change]) => {
    const oldValue = change && typeof change === 'object' && 'old' in change ? change.old : null;
    const newValue = change && typeof change === 'object' && 'new' in change ? change.new : change;
    const label = historyFieldLabel(key, type);
    return { key, oldValue, newValue, text: `${label}: ${formatChangeValue(oldValue)} → ${formatChangeValue(newValue)}` };
  });
}
