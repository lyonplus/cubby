import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createItem, expiryStatus, isExpiringOrExpired, isLowStock, softDeleteItem } from '../js/items.js';
import { NO_LOCATION, filterItems, hasBlankClothesSubtype, hasBlankSubtype, matchesSearch, summarizeItems, uniqueClothesSubtypes, uniqueLocations, uniqueSubtypes } from '../js/query.js';

const today = new Date('2026-12-24T12:00:00');

function item(overrides) {
  return createItem(
    {
      type: 'clothes',
      name: 'Item',
      quantity: 1,
      location: '',
      notes: '',
      fields: {},
      ...overrides,
    },
    { now: new Date('2026-12-01T00:00:00.000Z'), id: overrides.id },
  );
}

const inventory = [
  item({
    id: 'c1',
    type: 'clothes',
    name: 'Navy jacket',
    location: 'Hall closet',
    notes: 'wool',
    fields: { subtype: 'coat', owner: 'Sam', category: 'jacket', season: 'winter', size: 'M', color: 'navy', brand: 'Uniqlo' },
  }),
  item({
    id: 'd1',
    type: 'documents',
    name: 'Passport',
    location: 'Safe',
    fields: { docType: 'id', holder: 'Alex', expiryDate: '2027-01-10', hasDigitalCopy: true },
  }),
  item({
    id: 'd2',
    type: 'documents',
    name: 'Old warranty card',
    location: 'Office drawer',
    fields: { docType: 'warranty', expiryDate: '2026-12-01' },
  }),
  item({
    id: 'e1',
    type: 'electronics',
    name: 'Headphones',
    location: 'Office',
    fields: { brand: 'Sony', model: 'XM5', warrantyUntil: '2027-06-01' },
  }),
  item({
    id: 'e2',
    type: 'electronics',
    name: 'Router',
    location: 'Hall closet',
    fields: { brand: 'Eero', warrantyUntil: '2026-12-30' },
  }),
  item({
    id: 'g1',
    type: 'groceries',
    name: 'Milk',
    location: 'Kitchen',
    quantity: 1,
    fields: { expiryDate: '2026-12-26', storage: 'fridge', unit: 'bottle', restockAt: 2 },
  }),
  item({
    id: 'g2',
    type: 'groceries',
    name: 'Rice',
    location: 'Pantry',
    quantity: 4,
    fields: { expiryDate: '2027-08-01', storage: 'pantry', unit: 'kg', restockAt: 1 },
  }),
  item({
    id: 'g3',
    type: 'groceries',
    name: 'Oats',
    location: 'Pantry',
    quantity: 1,
    fields: { storage: 'pantry', unit: 'pack' },
  }),
];

describe('search', () => {
  it('matches name, location, notes, and type-specific values', () => {
    assert.equal(matchesSearch(inventory[0], 'uniqlo'), true);
    assert.equal(matchesSearch(inventory[0], 'coat'), true);
    assert.equal(matchesSearch(inventory[0], 'hall closet'), true);
    assert.equal(matchesSearch(inventory[0], 'wool'), true);
    assert.equal(matchesSearch(inventory[1], 'passport'), true);
    assert.equal(matchesSearch(inventory[3], 'xm5'), true);
    assert.equal(matchesSearch(inventory[5], 'fridge'), true);
    assert.equal(matchesSearch(inventory[5], 'bottle'), true);
    assert.equal(matchesSearch(inventory[0], 'passport'), false);

    const screwdriver = item({
      id: 't1',
      type: 'tools',
      name: 'Screwdriver',
      fields: { category: 'hand', unit: 'set' },
    });
    assert.equal(matchesSearch(screwdriver, 'set'), true);
  });

  it('treats a blank query as a match', () => {
    assert.equal(matchesSearch(inventory[0], '  '), true);
  });
});

describe('filters', () => {
  it('filters by type and location', () => {
    const clothes = filterItems(inventory, { type: 'clothes' }, { today });
    assert.deepEqual(clothes.map((i) => i.id), ['c1']);

    const extra = [
      ...inventory,
      item({ id: 'h1', type: 'household', name: 'Umbrella', fields: { category: 'personal' } }),
      item({ id: 't1', type: 'tools', name: 'Screwdriver', fields: { category: 'hand' } }),
    ];
    assert.deepEqual(filterItems(extra, { type: 'household' }, { today }).map((i) => i.id), ['h1']);
    assert.deepEqual(filterItems(extra, { type: 'tools' }, { today }).map((i) => i.id), ['t1']);
    assert.deepEqual(filterItems(extra, { type: 'household', subtype: 'personal-care' }, { today }).map((i) => i.id), ['h1']);

    const withFurniture = [
      ...extra,
      item({ id: 'f1', type: 'furniture', name: 'Sofa', fields: { subtype: 'sofa', brand: 'IKEA' } }),
    ];
    assert.deepEqual(filterItems(withFurniture, { type: 'furniture' }, { today }).map((i) => i.id), ['f1']);
    assert.deepEqual(filterItems(withFurniture, { type: 'furniture', subtype: 'sofa' }, { today }).map((i) => i.id), ['f1']);

    const pantry = filterItems(inventory, { location: 'Pantry' }, { today });
    assert.deepEqual(pantry.map((i) => i.id).sort(), ['g2', 'g3']);
  });

  it('filters clothes by subtype, including blank and legacy values', () => {
    const extra = [
      ...inventory,
      item({ id: 'c2', type: 'clothes', name: 'Oxford shirt', fields: { subtype: 'shirt' } }),
      item({ id: 'c3', type: 'clothes', name: 'Wool hat', fields: { category: 'hat' } }),
      item({ id: 'c4', type: 'clothes', name: 'Old parka', fields: { subtype: 'parka' } }),
    ];
    assert.deepEqual(filterItems(extra, { type: 'clothes', subtype: 'coat' }, { today }).map((i) => i.id), ['c1']);
    assert.deepEqual(filterItems(extra, { type: 'clothes', subtype: 'shirt' }, { today }).map((i) => i.id), ['c2']);
    assert.deepEqual(filterItems(extra, { type: 'clothes', subtype: 'accessories' }, { today }).map((i) => i.id), ['c3']);
    assert.deepEqual(filterItems(extra, { type: 'clothes', subtype: NO_LOCATION }, { today }).map((i) => i.id), []);
    assert.deepEqual(filterItems(extra, { type: 'clothes', subtype: 'parka' }, { today }).map((i) => i.id), ['c4']);
    assert.deepEqual(uniqueClothesSubtypes(extra).sort(), ['accessories', 'coat', 'parka', 'shirt']);
    assert.equal(hasBlankClothesSubtype(extra), false);
  });

  it('filters documents by subtype, including blank and legacy values', () => {
    const extra = [
      ...inventory,
      item({ id: 'd3', type: 'documents', name: 'T4 slip', fields: { subtype: 'tax', docType: 'tax' } }),
      item({ id: 'd4', type: 'documents', name: 'Old folder', fields: { subtype: 'binder', docType: 'other' } }),
    ];
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'tax' }, { today }).map((i) => i.id), ['d3']);
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'id' }, { today }).map((i) => i.id), ['d1']);
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'receipts-warranties' }, { today }).map((i) => i.id), ['d2']);
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: NO_LOCATION }, { today }).map((i) => i.id), []);
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'binder' }, { today }).map((i) => i.id), ['d4']);
    assert.deepEqual(uniqueSubtypes(extra, 'documents').sort(), ['binder', 'id', 'receipts-warranties', 'tax']);
    assert.equal(hasBlankSubtype(extra, 'documents'), false);
    assert.equal(matchesSearch(extra.find((entry) => entry.id === 'd3'), 'tax'), true);
  });

  it('hides soft-deleted items by default', () => {
    const deleted = softDeleteItem(inventory[0], { now: new Date('2026-12-20T00:00:00.000Z') });
    const visible = filterItems([deleted, inventory[1]], {}, { today });
    assert.deepEqual(visible.map((i) => i.id), ['d1']);
  });

  it('lists unique live locations', () => {
    assert.deepEqual(uniqueLocations(inventory), ['Hall closet', 'Kitchen', 'Office', 'Office drawer', 'Pantry', 'Safe']);
  });
});

describe('expiring soon / expired detection', () => {
  it('flags documents, groceries, and household by expiryDate and electronics, tools, and furniture by warrantyUntil', () => {
    assert.equal(expiryStatus(inventory[1], today), 'expiring'); // 2027-01-10 is within 30 days
    assert.equal(expiryStatus(inventory[2], today), 'expired');
    assert.equal(expiryStatus(inventory[3], today), 'ok');
    assert.equal(expiryStatus(inventory[4], today), 'expiring');
    assert.equal(expiryStatus(inventory[5], today), 'expiring');
    assert.equal(expiryStatus(inventory[0], today), null);

    const soap = item({
      id: 'h1',
      type: 'household',
      name: 'Hand soap',
      fields: { category: 'bath', expiryDate: '2026-12-26' },
    });
    assert.equal(expiryStatus(soap, today), 'expiring');

    const drill = item({
      id: 't1',
      type: 'tools',
      name: 'Drill',
      fields: { category: 'power', warrantyUntil: '2026-12-01' },
    });
    assert.equal(expiryStatus(drill, today), 'expired');

    const sofa = item({
      id: 'f1',
      type: 'furniture',
      name: 'Sofa',
      fields: { subtype: 'sofa', warrantyUntil: '2026-12-01' },
    });
    assert.equal(expiryStatus(sofa, today), 'expired');
  });

  it('treats a date exactly 30 days out as expiring soon', () => {
    const soon = item({
      id: 'd3',
      type: 'documents',
      name: 'Visa',
      fields: { expiryDate: '2027-01-23' },
    });
    assert.equal(isExpiringOrExpired(soon, today), true);
    const later = item({
      id: 'd4',
      type: 'documents',
      name: 'Lease',
      fields: { expiryDate: '2027-01-24' },
    });
    assert.equal(isExpiringOrExpired(later, today), false);
  });

  it('filters the expiring status', () => {
    const flagged = filterItems(inventory, { status: 'expiring' }, { today });
    assert.deepEqual(flagged.map((i) => i.id).sort(), ['d1', 'd2', 'e2', 'g1']);
  });
});

describe('low-stock detection', () => {
  it('flags groceries at or below restockAt', () => {
    assert.equal(isLowStock(inventory[5]), true);
    assert.equal(isLowStock(inventory[6]), false);
    assert.equal(isLowStock(inventory[7]), false);
    assert.equal(isLowStock(inventory[0]), false);
  });

  it('filters low-stock items', () => {
    const low = filterItems(inventory, { status: 'low-stock' }, { today });
    assert.deepEqual(low.map((i) => i.id), ['g1']);
  });
});

describe('summary', () => {
  it('counts live items, types, expiring, and low stock', () => {
    const summary = summarizeItems(inventory, { today });
    assert.equal(summary.total, 8);
    assert.deepEqual(summary.byType, { clothes: 1, documents: 2, electronics: 2, groceries: 3, household: 0, tools: 0, furniture: 0 });
    assert.equal(summary.expiringSoon, 4);
    assert.equal(summary.expired, 1);
    assert.equal(summary.lowStock, 1);
  });
});
