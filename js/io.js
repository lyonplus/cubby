import { ITEM_TYPES, typeFields } from './schema.js';
import { coerceStoredItem, liveItems } from './items.js';
import { coerceHistoryEntry, displayUserName } from './history.js';

export const EXPORT_APP = 'cubby';
export const EXPORT_VERSION = 2;

export function buildExportPayload(items, { exportedAt = new Date().toISOString(), history = [] } = {}) {
  return {
    app: EXPORT_APP,
    version: EXPORT_VERSION,
    exportedAt,
    items: (items || []).map((item) => ({ ...item, fields: { ...(item.fields || {}) } })),
    history: (history || []).map((entry) => ({ ...entry, changes: { ...(entry.changes || {}) } })),
  };
}

export function serializeJsonExport(items, options) {
  return `${JSON.stringify(buildExportPayload(items, options), null, 2)}\n`;
}

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvColumns() {
  const extra = new Set();
  for (const type of ITEM_TYPES) {
    for (const field of typeFields(type)) extra.add(field.key);
  }
  return [
    'id',
    'type',
    'name',
    'location',
    'quantity',
    'notes',
    'createdAt',
    'updatedAt',
    'createdBy',
    'updatedBy',
    ...extra,
  ];
}

export function serializeCsvExport(items, directory = []) {
  const columns = csvColumns();
  const rows = [columns.join(',')];
  for (const item of liveItems(items)) {
    const record = {
      id: item.id,
      type: item.type,
      name: item.name,
      location: item.location,
      quantity: item.quantity,
      notes: item.notes,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      createdBy: item.createdByName || displayUserName(item.createdBy, directory),
      updatedBy: item.updatedByName || displayUserName(item.updatedBy, directory),
      ...(item.fields || {}),
    };
    rows.push(columns.map((col) => csvEscape(record[col])).join(','));
  }
  return `${rows.join('\n')}\n`;
}

export function parseImportJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File is not valid JSON.', items: [] };
  }

  const rawItems = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(rawItems)) {
    return { ok: false, error: 'JSON must be an array of items or a Cubby export object.', items: [] };
  }
  if (data && !Array.isArray(data) && data.app && data.app !== EXPORT_APP) {
    return { ok: false, error: 'This file is not a Cubby backup.', items: [] };
  }

  const items = [];
  const rejected = [];
  rawItems.forEach((raw, index) => {
    const item = coerceStoredItem(raw);
    if (!item) rejected.push(index);
    else items.push(item);
  });

  if (items.length === 0 && rawItems.length > 0) {
    return { ok: false, error: 'No valid Cubby items were found in this file.', items: [], rejected };
  }

  const history = [];
  const rawHistory = Array.isArray(data?.history) ? data.history : [];
  rawHistory.forEach((raw) => {
    const entry = coerceHistoryEntry(raw);
    if (entry) history.push({ ...entry, pendingSync: true });
  });

  return { ok: true, items, rejected, history, exportedAt: data?.exportedAt || null };
}

function timestamp(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Last-write-wins merge by id/updatedAt.
 * Incoming records win only when strictly newer. Tombstones are preserved.
 */
export function mergeItems(localItems, incomingItems, { markPendingSync = true } = {}) {
  const byId = new Map((localItems || []).map((item) => [item.id, { ...item, fields: { ...(item.fields || {}) } }]));
  const stats = { inserted: 0, updated: 0, kept: 0, skipped: 0 };

  for (const incoming of incomingItems || []) {
    const coerced = incoming?.id && incoming?.name && incoming?.type ? incoming : coerceStoredItem(incoming);
    if (!coerced) {
      stats.skipped += 1;
      continue;
    }
    const local = byId.get(coerced.id);
    if (!local) {
      byId.set(coerced.id, {
        ...coerced,
        fields: { ...(coerced.fields || {}) },
        pendingSync: markPendingSync ? true : Boolean(coerced.pendingSync),
      });
      stats.inserted += 1;
      continue;
    }
    if (timestamp(coerced.updatedAt) > timestamp(local.updatedAt)) {
      byId.set(coerced.id, {
        ...local,
        ...coerced,
        id: local.id,
        createdAt: local.createdAt || coerced.createdAt,
        fields: { ...(coerced.fields || {}) },
        pendingSync: markPendingSync ? true : Boolean(coerced.pendingSync),
      });
      stats.updated += 1;
    } else {
      stats.kept += 1;
    }
  }

  return { items: [...byId.values()], stats };
}

export async function applyImport(store, incomingItems, incomingHistory = []) {
  const local = await store.getAllItems();
  const { items, stats } = mergeItems(local, incomingItems);
  const changedIds = new Set();
  const localById = new Map(local.map((item) => [item.id, item]));
  for (const item of items) {
    const prev = localById.get(item.id);
    if (!prev || prev.updatedAt !== item.updatedAt || prev.deletedAt !== item.deletedAt) {
      changedIds.add(item.id);
    }
  }
  const toWrite = items.filter((item) => changedIds.has(item.id) || !localById.has(item.id));
  if (toWrite.length) await store.putItems(toWrite);
  if (incomingHistory.length && store.getAllHistory && store.putHistoryEntries) {
    const localHistory = await store.getAllHistory();
    const byId = new Map(localHistory.map((entry) => [entry.id, entry]));
    const toStore = [];
    for (const raw of incomingHistory) {
      const entry = coerceHistoryEntry(raw);
      if (!entry || byId.has(entry.id)) continue;
      toStore.push({ ...entry, pendingSync: true });
    }
    if (toStore.length) await store.putHistoryEntries(toStore);
  }
  return { items, stats };
}
