import { effectiveSubtype, isItemType, normalizeItemInput, validateItemInput } from './schema.js';

export const EXPIRING_SOON_DAYS = 30;

export function nowIso(now = new Date()) {
  return now.toISOString();
}

export function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isLive(item) {
  return Boolean(item) && (item.deletedAt == null || item.deletedAt === '');
}

export function liveItems(items) {
  return (items || []).filter(isLive);
}

export function createItem(input, { now = new Date(), id, user = null } = {}) {
  const check = validateItemInput(input);
  if (!check.ok) {
    const error = new Error(check.errors.map((e) => e.message).join(' '));
    error.errors = check.errors;
    throw error;
  }
  const iso = nowIso(now);
  return {
    id: id || input.id || createId(),
    type: check.value.type,
    name: check.value.name,
    location: check.value.location,
    quantity: check.value.quantity,
    notes: check.value.notes,
    fields: check.value.fields,
    createdAt: input.createdAt || iso,
    updatedAt: iso,
    deletedAt: null,
    createdBy: user?.id || input.createdBy || null,
    updatedBy: user?.id || input.updatedBy || null,
    createdByName: user?.displayName || input.createdByName || '',
    updatedByName: user?.displayName || input.updatedByName || '',
    pendingSync: true,
  };
}

export function updateItem(existing, input, { now = new Date(), user = null } = {}) {
  if (!existing?.id) throw new Error('Cannot update a missing item.');
  const merged = {
    ...existing,
    ...input,
    fields: input.fields !== undefined ? input.fields : existing.fields,
    type: input.type !== undefined ? input.type : existing.type,
  };
  const check = validateItemInput(merged);
  if (!check.ok) {
    const error = new Error(check.errors.map((e) => e.message).join(' '));
    error.errors = check.errors;
    throw error;
  }
  return {
    ...existing,
    type: check.value.type,
    name: check.value.name,
    location: check.value.location,
    quantity: check.value.quantity,
    notes: check.value.notes,
    fields: check.value.fields,
    createdBy: existing.createdBy ?? null,
    updatedBy: user?.id || existing.updatedBy || null,
    createdByName: existing.createdByName || '',
    updatedByName: user?.displayName || existing.updatedByName || '',
    updatedAt: nowIso(now),
    deletedAt: existing.deletedAt ?? null,
    pendingSync: true,
  };
}

export function softDeleteItem(existing, { now = new Date(), user = null } = {}) {
  if (!existing?.id) throw new Error('Cannot delete a missing item.');
  const iso = nowIso(now);
  return {
    ...existing,
    deletedAt: iso,
    updatedAt: iso,
    updatedBy: user?.id || existing.updatedBy || null,
    updatedByName: user?.displayName || existing.updatedByName || '',
    pendingSync: true,
  };
}

export function reviveItem(existing, { now = new Date(), user = null } = {}) {
  return {
    ...existing,
    deletedAt: null,
    updatedAt: nowIso(now),
    updatedBy: user?.id || existing.updatedBy || null,
    updatedByName: user?.displayName || existing.updatedByName || '',
    pendingSync: true,
  };
}

/** Coerce a stored/imported record into the local item shape without bumping clocks. */
export function coerceStoredItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;
  const type = isItemType(raw.type) ? raw.type : null;
  if (!type) return null;
  const normalized = normalizeItemInput({ ...raw, type });
  if (!normalized.name) return null;
  if (!Number.isFinite(normalized.quantity) || normalized.quantity < 0) return null;

  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso();
  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt;
  const deletedAt = raw.deletedAt == null || raw.deletedAt === '' ? null : String(raw.deletedAt);

  return {
    id,
    type,
    name: normalized.name,
    location: normalized.location,
    quantity: normalized.quantity,
    notes: normalized.notes,
    fields: normalized.fields,
    createdAt,
    updatedAt,
    deletedAt,
    createdBy: raw.createdBy ? String(raw.createdBy) : null,
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : null,
    createdByName: raw.createdByName ? String(raw.createdByName) : '',
    updatedByName: raw.updatedByName ? String(raw.updatedByName) : '',
    pendingSync: Boolean(raw.pendingSync),
  };
}

export function startOfDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseDateOnly(value) {
  if (!value || typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function expiryDateFor(item) {
  if (!item?.fields) return null;
  if (item.type === 'documents' || item.type === 'groceries' || item.type === 'household') return item.fields.expiryDate || null;
  if (item.type === 'tools') return item.fields.expiryDate || item.fields.warrantyUntil || null;
  if (item.type === 'electronics' || item.type === 'furniture') return item.fields.warrantyUntil || null;
  return null;
}

export function daysUntil(dateValue, today = new Date()) {
  const date = parseDateOnly(dateValue);
  if (!date) return null;
  const ms = startOfDay(date) - startOfDay(today);
  return Math.round(ms / 86400000);
}

export function expiryStatus(item, today = new Date()) {
  const dateValue = expiryDateFor(item);
  const days = daysUntil(dateValue, today);
  if (days == null) return null;
  if (days < 0) return 'expired';
  if (days <= EXPIRING_SOON_DAYS) return 'expiring';
  return 'ok';
}

export function isExpiringOrExpired(item, today = new Date()) {
  const status = expiryStatus(item, today);
  return status === 'expired' || status === 'expiring';
}

export function isLowStock(item) {
  if (!item || item.type !== 'groceries') return false;
  const restockAt = item.fields?.restockAt;
  if (restockAt == null || restockAt === '') return false;
  const threshold = Number(restockAt);
  if (!Number.isFinite(threshold)) return false;
  return Number(item.quantity) <= threshold;
}

/** Unique identifiers that must not be copied onto a duplicate. */
export const UNIQUE_FIELD_KEYS = {
  documents: ['referenceNo'],
  electronics: ['serialNo'],
  tools: ['serialNo'],
};

export function uniqueFieldKeys(type) {
  return UNIQUE_FIELD_KEYS[type] ? [...UNIQUE_FIELD_KEYS[type]] : [];
}

export function mostRecentLiveItem(items) {
  const live = liveItems(items);
  if (!live.length) return null;
  return [...live].sort((a, b) => {
    const updated = String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    if (updated !== 0) return updated;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  })[0];
}

/**
 * Build a form draft from an existing item. The draft is a new item:
 * no id, and unique identifiers such as serialNo / referenceNo are cleared.
 */
export function duplicateDraft(item) {
  if (!item) return null;
  const fields = { ...(item.fields || {}) };
  const derived = effectiveSubtype(item);
  if (derived && !String(fields.subtype || '').trim()) fields.subtype = derived;
  const clearedUniqueFields = [];
  for (const key of uniqueFieldKeys(item.type)) {
    if (fields[key] != null && String(fields[key]).trim() !== '') {
      clearedUniqueFields.push(key);
    }
    fields[key] = '';
  }
  return {
    type: item.type,
    name: item.name || '',
    location: item.location || '',
    quantity: item.quantity ?? 1,
    notes: item.notes || '',
    fields,
    clearedUniqueFields,
    sourceId: item.id || null,
    sourceName: item.name || '',
  };
}

/** Persist a duplicate as a brand-new live item with a fresh id. */
export function duplicateItem(source, { now = new Date(), id } = {}) {
  const draft = duplicateDraft(source);
  if (!draft) throw new Error('Cannot duplicate a missing item.');
  return createItem(draft, { now, id });
}
