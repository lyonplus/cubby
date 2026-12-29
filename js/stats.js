import { ITEM_TYPES, TYPE_SCHEMAS, optionLabel, titleCase, typeUsesSubtype } from './schema.js';
import { expiryStatus, isExpiringOrExpired, isLowStock, liveItems } from './items.js';
import { NO_LOCATION } from './query.js';

function quantityOf(item) {
  const n = Number(item?.quantity);
  return Number.isFinite(n) ? n : 0;
}

function bump(map, key, label, quantity) {
  const current = map.get(key) || { key, label, count: 0, quantity: 0 };
  current.count += 1;
  current.quantity += quantity;
  map.set(key, current);
}

function sortedBuckets(map, { byCount = false } = {}) {
  const rows = [...map.values()];
  rows.sort((a, b) => {
    if (byCount && b.count !== a.count) return b.count - a.count;
    if (byCount && b.quantity !== a.quantity) return b.quantity - a.quantity;
    return String(a.label).localeCompare(String(b.label), undefined, { sensitivity: 'base' });
  });
  return rows;
}

function fieldBucket(item, key, emptyLabel) {
  const raw = item?.fields?.[key];
  if (raw == null || String(raw).trim() === '') {
    return { key: NO_LOCATION, label: emptyLabel };
  }
  const value = String(raw);
  const labeled = optionLabel(item.type, key, value);
  return { key: value, label: labeled || titleCase(value) };
}

export function computeStats(items, { today = new Date() } = {}) {
  const live = liveItems(items);
  const byType = ITEM_TYPES.map((type) => ({
    key: type,
    label: TYPE_SCHEMAS[type].label,
    count: 0,
    quantity: 0,
  }));
  const typeIndex = Object.fromEntries(byType.map((row, index) => [row.key, index]));

  const locations = new Map();
  const status = {
    expired: { key: 'expired', label: 'Expired', count: 0, quantity: 0 },
    expiringSoon: { key: 'expiring-soon', label: 'Expiring soon', count: 0, quantity: 0 },
    lowStock: { key: 'low-stock', label: 'Low stock', count: 0, quantity: 0 },
    healthy: { key: 'healthy', label: 'Healthy / OK', count: 0, quantity: 0 },
  };

  const subtypeBuckets = Object.fromEntries(
    ITEM_TYPES.filter((type) => typeUsesSubtype(type)).map((type) => [type, new Map()]),
  );
  const clothesOwner = new Map();
  const clothesSeason = new Map();
  const groceryStorage = new Map();
  const electronicsBrand = new Map();
  const householdCategory = new Map();
  const toolsCategory = new Map();
  let documentsDigitalYes = 0;
  let documentsDigitalNo = 0;
  let documentsCount = 0;
  let clothesCount = 0;
  let groceriesCount = 0;
  let electronicsCount = 0;
  let householdCount = 0;
  let toolsCount = 0;

  let totalUnits = 0;
  let expiringOrExpired = 0;
  let expired = 0;
  let lowStock = 0;

  for (const item of live) {
    const qty = quantityOf(item);
    totalUnits += qty;

    const typeRow = byType[typeIndex[item.type]];
    if (typeRow) {
      typeRow.count += 1;
      typeRow.quantity += qty;
    }

    const location = String(item.location || '').trim();
    if (location) bump(locations, location, location, qty);
    else bump(locations, NO_LOCATION, '(No location)', qty);

    const expiry = expiryStatus(item, today);
    if (expiry === 'expired') {
      status.expired.count += 1;
      status.expired.quantity += qty;
      expired += 1;
    } else if (expiry === 'expiring') {
      status.expiringSoon.count += 1;
      status.expiringSoon.quantity += qty;
    }
    if (expiry === 'expired' || expiry === 'expiring') expiringOrExpired += 1;

    if (isLowStock(item)) {
      status.lowStock.count += 1;
      status.lowStock.quantity += qty;
      lowStock += 1;
    }

    if (!isExpiringOrExpired(item, today) && !isLowStock(item)) {
      status.healthy.count += 1;
      status.healthy.quantity += qty;
    }

    if (typeUsesSubtype(item.type) && subtypeBuckets[item.type]) {
      const subtype = fieldBucket(item, 'subtype', '(No subtype)');
      bump(subtypeBuckets[item.type], subtype.key, subtype.label, qty);
    }

    if (item.type === 'clothes') {
      clothesCount += 1;
      const owner = fieldBucket(item, 'owner', '(No owner)');
      bump(clothesOwner, owner.key, owner.label, qty);
      const season = fieldBucket(item, 'season', '(No season)');
      bump(clothesSeason, season.key, season.label, qty);
    } else if (item.type === 'groceries') {
      groceriesCount += 1;
      const storage = fieldBucket(item, 'storage', '(No storage)');
      bump(groceryStorage, storage.key, storage.label, qty);
    } else if (item.type === 'documents') {
      documentsCount += 1;
      if (item.fields?.hasDigitalCopy) documentsDigitalYes += 1;
      else documentsDigitalNo += 1;
    } else if (item.type === 'electronics') {
      electronicsCount += 1;
      const brand = fieldBucket(item, 'brand', '(No brand)');
      bump(electronicsBrand, brand.key, brand.label, qty);
    } else if (item.type === 'household') {
      householdCount += 1;
      const category = fieldBucket(item, 'category', '(No category)');
      bump(householdCategory, category.key, category.label, qty);
    } else if (item.type === 'tools') {
      toolsCount += 1;
      const category = fieldBucket(item, 'category', '(No category)');
      bump(toolsCategory, category.key, category.label, qty);
    }
  }

  const typeSpecific = [];
  const pushSubtypeBreakdown = (type) => {
    if (!typeUsesSubtype(type) || !subtypeBuckets[type]?.size) return;
    typeSpecific.push({
      id: `${type}-subtype`,
      title: `${TYPE_SCHEMAS[type].label} by subtype`,
      filterKey: 'subtype',
      type,
      rows: sortedBuckets(subtypeBuckets[type], { byCount: true }),
    });
  };

  if (clothesCount) {
    pushSubtypeBreakdown('clothes');
    typeSpecific.push({
      id: 'clothes-owner',
      title: 'Clothes by owner',
      filterKey: 'owner',
      type: 'clothes',
      rows: sortedBuckets(clothesOwner, { byCount: true }),
    });
    typeSpecific.push({
      id: 'clothes-season',
      title: 'Clothes by season',
      filterKey: 'season',
      type: 'clothes',
      rows: sortedBuckets(clothesSeason, { byCount: true }),
    });
  }
  if (groceriesCount) {
    typeSpecific.push({
      id: 'groceries-storage',
      title: 'Groceries by storage',
      filterKey: 'storage',
      type: 'groceries',
      rows: sortedBuckets(groceryStorage, { byCount: true }),
    });
  }
  if (documentsCount) {
    pushSubtypeBreakdown('documents');
    typeSpecific.push({
      id: 'documents-digital',
      title: 'Documents digital copy',
      filterKey: 'digitalCopy',
      type: 'documents',
      rows: [
        { key: 'yes', label: 'Has digital copy', count: documentsDigitalYes, quantity: documentsDigitalYes },
        { key: 'no', label: 'No digital copy', count: documentsDigitalNo, quantity: documentsDigitalNo },
      ],
    });
  }
  if (electronicsCount) {
    typeSpecific.push({
      id: 'electronics-brand',
      title: 'Electronics by brand',
      filterKey: 'brand',
      type: 'electronics',
      rows: sortedBuckets(electronicsBrand, { byCount: true }),
    });
  }
  if (householdCount) {
    typeSpecific.push({
      id: 'household-category',
      title: 'Household by category',
      filterKey: 'category',
      type: 'household',
      rows: sortedBuckets(householdCategory, { byCount: true }),
    });
  }
  if (toolsCount) {
    typeSpecific.push({
      id: 'tools-category',
      title: 'Tools by category',
      filterKey: 'category',
      type: 'tools',
      rows: sortedBuckets(toolsCategory, { byCount: true }),
    });
  }

  return {
    totalItems: live.length,
    totalUnits,
    expiringOrExpired,
    expired,
    lowStock,
    byType,
    byLocation: sortedBuckets(locations, { byCount: true }),
    byStatus: [status.expired, status.expiringSoon, status.lowStock, status.healthy],
    typeSpecific,
  };
}

function formatBucketLine(row) {
  return `- ${row.label}: ${row.count} item${row.count === 1 ? '' : 's'}, ${row.quantity} unit${row.quantity === 1 ? '' : 's'}`;
}

export function statsSummaryText(stats, { generatedAt = new Date() } = {}) {
  const when = generatedAt instanceof Date ? generatedAt.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : String(generatedAt);
  const lines = [
    `Cubby stats (${when})`,
    `Total items: ${stats.totalItems}`,
    `Total units: ${stats.totalUnits}`,
    `Expiring soon / Expired: ${stats.expiringOrExpired}`,
    `Low stock: ${stats.lowStock}`,
    '',
    'By type:',
    ...stats.byType.map(formatBucketLine),
    '',
    'By location:',
    ...(stats.byLocation.length ? stats.byLocation.map(formatBucketLine) : ['- No items yet']),
    '',
    'By status:',
    ...stats.byStatus.map(formatBucketLine),
  ];

  for (const group of stats.typeSpecific || []) {
    lines.push('', `${group.title}:`);
    if (!group.rows.length) lines.push('- No data yet');
    else if (group.filterKey === 'digitalCopy') {
      for (const row of group.rows) lines.push(`- ${row.label}: ${row.count}`);
    } else {
      lines.push(...group.rows.map(formatBucketLine));
    }
  }

  return `${lines.join('\n')}\n`;
}
