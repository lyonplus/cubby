import { effectiveSubtype, fieldValuesForSearch, typeUsesSubtype } from './schema.js';
import { expiryStatus, isExpiringOrExpired, isLive, isLowStock, liveItems } from './items.js';

export function itemSearchText(item) {
  const parts = [item?.name, item?.location, item?.notes, item?.type, ...fieldValuesForSearch(item)];
  return parts
    .filter((part) => part != null && part !== '')
    .join(' ')
    .toLowerCase();
}

export function matchesSearch(item, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return itemSearchText(item).includes(q);
}

export const NO_LOCATION = '__none__';

export function uniqueLocations(items) {
  const set = new Set();
  for (const item of liveItems(items)) {
    const location = String(item.location || '').trim();
    if (location) set.add(location);
  }
  return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

export function hasBlankLocation(items) {
  return liveItems(items).some((item) => !String(item.location || '').trim());
}

export function uniqueSubtypes(items, type) {
  const set = new Set();
  for (const item of liveItems(items)) {
    if (type && item.type !== type) continue;
    if (!typeUsesSubtype(item.type)) continue;
    const subtype = effectiveSubtype(item);
    if (subtype) set.add(subtype);
  }
  return [...set];
}

export function hasBlankSubtype(items, type) {
  return liveItems(items).some((item) => {
    if (type && item.type !== type) return false;
    if (!typeUsesSubtype(item.type)) return false;
    return !effectiveSubtype(item);
  });
}

export function uniqueClothesSubtypes(items) {
  return uniqueSubtypes(items, 'clothes');
}

export function hasBlankClothesSubtype(items) {
  return hasBlankSubtype(items, 'clothes');
}

export function emptyFilters() {
  return {
    query: '',
    type: '',
    location: '',
    status: '',
    owner: '',
    season: '',
    storage: '',
    brand: '',
    digitalCopy: '',
    category: '',
    subtype: '',
  };
}

export function filtersAreActive(filters = {}) {
  const current = { ...emptyFilters(), ...filters };
  return Object.values(current).some((value) => String(value || '').trim() !== '');
}

function fieldEquals(item, key, expected) {
  if (!expected) return true;
  const value = key === 'subtype' ? effectiveSubtype(item) : item?.fields?.[key];
  if (expected === NO_LOCATION) return value == null || String(value).trim() === '';
  return String(value ?? '') === expected;
}

export function filterItems(items, filters = {}, { today = new Date() } = {}) {
  const {
    query = '',
    type = '',
    location = '',
    status = '',
    owner = '',
    season = '',
    storage = '',
    brand = '',
    digitalCopy = '',
    category = '',
    subtype = '',
    includeDeleted = false,
  } = filters;

  return (items || []).filter((item) => {
    if (!includeDeleted && !isLive(item)) return false;
    if (type && item.type !== type) return false;
    if (location === NO_LOCATION) {
      if (String(item.location || '').trim()) return false;
    } else if (location && String(item.location || '') !== location) {
      return false;
    }
    if (status === 'expiring' && !isExpiringOrExpired(item, today)) return false;
    if (status === 'expired' && expiryStatus(item, today) !== 'expired') return false;
    if (status === 'expiring-soon' && expiryStatus(item, today) !== 'expiring') return false;
    if (status === 'low-stock' && !isLowStock(item)) return false;
    if (status === 'healthy' && (isExpiringOrExpired(item, today) || isLowStock(item))) return false;
    if (!fieldEquals(item, 'owner', owner)) return false;
    if (!fieldEquals(item, 'season', season)) return false;
    if (!fieldEquals(item, 'storage', storage)) return false;
    if (!fieldEquals(item, 'brand', brand)) return false;
    if (!fieldEquals(item, 'category', category)) return false;
    if (!fieldEquals(item, 'subtype', subtype)) return false;
    if (digitalCopy === 'yes' && item.fields?.hasDigitalCopy !== true) return false;
    if (digitalCopy === 'no' && item.fields?.hasDigitalCopy === true) return false;
    if (!matchesSearch(item, query)) return false;
    return true;
  });
}

export function sortItems(items) {
  return [...(items || [])].sort((a, b) => {
    const name = String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    if (name !== 0) return name;
    return String(a.updatedAt || '').localeCompare(String(b.updatedAt || ''));
  });
}

export function summarizeItems(items, { today = new Date() } = {}) {
  const live = liveItems(items);
  const byType = {
    clothes: 0,
    documents: 0,
    electronics: 0,
    groceries: 0,
    household: 0,
    tools: 0,
    furniture: 0,
  };
  let expiringSoon = 0;
  let expired = 0;
  let lowStock = 0;

  for (const item of live) {
    if (byType[item.type] != null) byType[item.type] += 1;
    const status = expiryStatus(item, today);
    if (status === 'expired') expired += 1;
    if (status === 'expired' || status === 'expiring') expiringSoon += 1;
    if (isLowStock(item)) lowStock += 1;
  }

  return {
    total: live.length,
    byType,
    expiringSoon,
    expired,
    lowStock,
  };
}
