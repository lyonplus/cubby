import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createItem, softDeleteItem } from '../js/items.js';
import { NO_LOCATION, filterItems } from '../js/query.js';
import { computeStats, statsSummaryText } from '../js/stats.js';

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
    quantity: 1,
    fields: { subtype: 'coat', owner: 'Sam', category: 'jacket', season: 'winter', size: 'M', color: 'navy', brand: 'Uniqlo' },
  }),
  item({
    id: 'c2',
    type: 'clothes',
    name: 'Sun hat',
    location: '',
    quantity: 2,
    fields: { subtype: 'accessories', owner: 'Alex', season: 'summer' },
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
];

describe('statistics calculations', () => {
  it('counts live totals, units, type, location, and status buckets', () => {
    const deleted = softDeleteItem(item({ id: 'gone', name: 'Gone', quantity: 9 }), { now: new Date('2026-12-20T00:00:00.000Z') });
    const stats = computeStats([...inventory, deleted], { today });

    assert.equal(stats.totalItems, 8);
    assert.equal(stats.totalUnits, 12);
    assert.equal(stats.expiringOrExpired, 4);
    assert.equal(stats.expired, 1);
    assert.equal(stats.lowStock, 1);

    assert.deepEqual(
      stats.byType.map((row) => [row.key, row.count, row.quantity]),
      [
        ['clothes', 2, 3],
        ['documents', 2, 2],
        ['electronics', 2, 2],
        ['groceries', 2, 5],
        ['household', 0, 0],
        ['tools', 0, 0],
        ['furniture', 0, 0],
      ],
    );

    assert.equal(stats.byLocation[0].label, 'Hall closet');
    assert.equal(stats.byLocation[0].count, 2);
    const blank = stats.byLocation.find((row) => row.key === NO_LOCATION);
    assert.equal(blank.label, '(No location)');
    assert.equal(blank.count, 1);
    assert.equal(blank.quantity, 2);

    const byStatus = Object.fromEntries(stats.byStatus.map((row) => [row.key, row.count]));
    assert.equal(byStatus.expired, 1);
    assert.equal(byStatus['expiring-soon'], 3);
    assert.equal(byStatus['low-stock'], 1);
    assert.equal(byStatus.healthy, 4);
  });

  it('builds compact type-specific breakdowns when data exists', () => {
    const stats = computeStats(inventory, { today });
    const ids = stats.typeSpecific.map((group) => group.id);
    assert.deepEqual(ids, ['clothes-subtype', 'clothes-owner', 'clothes-season', 'groceries-subtype', 'groceries-storage', 'documents-subtype', 'documents-digital', 'electronics-subtype', 'electronics-brand']);

    const subtypes = stats.typeSpecific.find((group) => group.id === 'clothes-subtype');
    assert.deepEqual(subtypes.rows.map((row) => row.label).sort(), ['Accessories', 'Coat']);
    assert.equal(subtypes.filterKey, 'subtype');

    const documentSubtypes = stats.typeSpecific.find((group) => group.id === 'documents-subtype');
    assert.deepEqual(documentSubtypes.rows.map((row) => row.label).sort(), ['ID', 'Receipts / warranties']);
    assert.equal(documentSubtypes.filterKey, 'subtype');
    assert.equal(documentSubtypes.type, 'documents');

    const owners = stats.typeSpecific.find((group) => group.id === 'clothes-owner');
    assert.deepEqual(owners.rows.map((row) => row.label).sort(), ['Alex', 'Sam']);

    const digital = stats.typeSpecific.find((group) => group.id === 'documents-digital');
    assert.equal(digital.rows.find((row) => row.key === 'yes').count, 1);
    assert.equal(digital.rows.find((row) => row.key === 'no').count, 1);

    const brands = stats.typeSpecific.find((group) => group.id === 'electronics-brand');
    assert.deepEqual(brands.rows.map((row) => row.label).sort(), ['Eero', 'Sony']);
  });

  it('writes a plain-text stats summary', () => {
    const stats = computeStats(inventory, { today });
    const text = statsSummaryText(stats, { generatedAt: new Date('2026-12-24T15:00:00.000Z') });
    assert.match(text, /Cubby stats \(2026-12-24 15:00:00 UTC\)/);
    assert.match(text, /Total items: 8/);
    assert.match(text, /Total units: 12/);
    assert.match(text, /Expiring soon \/ Expired: 4/);
    assert.match(text, /Low stock: 1/);
    assert.match(text, /By type:/);
    assert.match(text, /Clothes: 2 items, 3 units/);
    assert.match(text, /By location:/);
    assert.match(text, /\(No location\): 1 item, 2 units/);
    assert.match(text, /By status:/);
    assert.match(text, /Healthy \/ OK: 4 items/);
    assert.match(text, /Clothes by subtype:/);
    assert.match(text, /Clothes by owner:/);
    assert.match(text, /Documents by subtype:/);
    assert.match(text, /Documents digital copy:/);
    assert.match(text, /Has digital copy: 1/);
  });
});

describe('stats jump filters', () => {
  it('filters blank locations, granular status, and type-specific fields', () => {
    assert.deepEqual(filterItems(inventory, { location: NO_LOCATION }, { today }).map((entry) => entry.id), ['c2']);
    assert.deepEqual(filterItems(inventory, { status: 'expired' }, { today }).map((entry) => entry.id), ['d2']);
    assert.deepEqual(filterItems(inventory, { status: 'expiring-soon' }, { today }).map((entry) => entry.id).sort(), ['d1', 'e2', 'g1']);
    assert.deepEqual(filterItems(inventory, { status: 'healthy' }, { today }).map((entry) => entry.id).sort(), ['c1', 'c2', 'e1', 'g2']);
    assert.deepEqual(filterItems(inventory, { type: 'clothes', owner: 'Sam' }, { today }).map((entry) => entry.id), ['c1']);
    assert.deepEqual(filterItems(inventory, { type: 'clothes', subtype: 'coat' }, { today }).map((entry) => entry.id), ['c1']);
    assert.deepEqual(filterItems(inventory, { type: 'clothes', subtype: 'accessories' }, { today }).map((entry) => entry.id), ['c2']);
    assert.deepEqual(filterItems(inventory, { type: 'documents', subtype: 'id' }, { today }).map((entry) => entry.id), ['d1']);
    assert.deepEqual(filterItems(inventory, { type: 'documents', subtype: 'receipts-warranties' }, { today }).map((entry) => entry.id), ['d2']);
    assert.deepEqual(filterItems(inventory, { type: 'groceries', storage: 'fridge' }, { today }).map((entry) => entry.id), ['g1']);
    assert.deepEqual(filterItems(inventory, { type: 'documents', digitalCopy: 'yes' }, { today }).map((entry) => entry.id), ['d1']);
    assert.deepEqual(filterItems(inventory, { type: 'electronics', brand: 'Sony' }, { today }).map((entry) => entry.id), ['e1']);
  });
});

describe('household and tools statistics', () => {
  it('counts the new types and builds subtype breakdowns', () => {
    const extra = [
      ...inventory,
      item({
        id: 'h1',
        type: 'household',
        name: 'Umbrella',
        location: 'Hall closet',
        quantity: 1,
        fields: { category: 'personal', brand: 'Muji', owner: 'Sam' },
      }),
      item({
        id: 'h2',
        type: 'household',
        name: 'Hand soap',
        location: 'Bath',
        quantity: 2,
        fields: { category: 'bath', expiryDate: '2027-06-01', unit: 'bottle' },
      }),
      item({
        id: 't1',
        type: 'tools',
        name: 'Screwdriver',
        location: 'Garage',
        fields: { category: 'hand', brand: 'Wiha' },
      }),
      item({
        id: 't2',
        type: 'tools',
        name: 'Drill',
        location: 'Garage',
        fields: { category: 'power', brand: 'Makita', warrantyUntil: '2028-01-01' },
      }),
    ];
    const stats = computeStats(extra, { today });
    assert.equal(stats.totalItems, 12);
    assert.deepEqual(
      stats.byType.map((row) => [row.key, row.count, row.quantity]),
      [
        ['clothes', 2, 3],
        ['documents', 2, 2],
        ['electronics', 2, 2],
        ['groceries', 2, 5],
        ['household', 2, 3],
        ['tools', 2, 2],
        ['furniture', 0, 0],
      ],
    );

    const ids = stats.typeSpecific.map((group) => group.id);
    assert.deepEqual(ids, [
      'clothes-subtype',
      'clothes-owner',
      'clothes-season',
      'groceries-subtype',
      'groceries-storage',
      'documents-subtype',
      'documents-digital',
      'electronics-subtype',
      'electronics-brand',
      'household-subtype',
      'tools-subtype',
    ]);

    const household = stats.typeSpecific.find((group) => group.id === 'household-subtype');
    assert.deepEqual(household.rows.map((row) => row.label).sort(), ['Bath', 'Personal care']);
    const tools = stats.typeSpecific.find((group) => group.id === 'tools-subtype');
    assert.deepEqual(tools.rows.map((row) => row.label).sort(), ['Hand tools', 'Power tools']);

    const text = statsSummaryText(stats, { generatedAt: new Date('2026-12-24T15:00:00.000Z') });
    assert.match(text, /Household: 2 items, 3 units/);
    assert.match(text, /Tools: 2 items, 2 units/);
    assert.match(text, /Household by subtype:/);
    assert.match(text, /Tools by subtype:/);
    assert.equal(text.includes('by category'), false);

    assert.deepEqual(filterItems(extra, { type: 'household', subtype: 'bath' }, { today }).map((entry) => entry.id), ['h2']);
    assert.deepEqual(filterItems(extra, { type: 'tools', subtype: 'power-tools' }, { today }).map((entry) => entry.id), ['t2']);
  });
});

describe('furniture statistics', () => {
  it('counts furniture and builds a subtype breakdown', () => {
    const extra = [
      ...inventory,
      item({
        id: 'f1',
        type: 'furniture',
        name: 'Living room sofa',
        location: 'Living room',
        quantity: 1,
        fields: { subtype: 'sofa', brand: 'IKEA', dimensions: 'W 228 x D 95 x H 83 cm' },
      }),
      item({
        id: 'f2',
        type: 'furniture',
        name: 'Guest mattress',
        location: 'Guest room',
        quantity: 1,
        fields: { subtype: 'mattress', bedSize: 'queen', firmness: 'medium' },
      }),
    ];
    const stats = computeStats(extra, { today });
    assert.equal(stats.totalItems, 10);
    assert.deepEqual(
      stats.byType.map((row) => [row.key, row.count, row.quantity]),
      [
        ['clothes', 2, 3],
        ['documents', 2, 2],
        ['electronics', 2, 2],
        ['groceries', 2, 5],
        ['household', 0, 0],
        ['tools', 0, 0],
        ['furniture', 2, 2],
      ],
    );

    const furniture = stats.typeSpecific.find((group) => group.id === 'furniture-subtype');
    assert.deepEqual(furniture.rows.map((row) => row.label).sort(), ['Mattress', 'Sofa / couch']);

    const text = statsSummaryText(stats, { generatedAt: new Date('2026-12-24T15:00:00.000Z') });
    assert.match(text, /Furniture: 2 items, 2 units/);
    assert.match(text, /Furniture by subtype:/);

    assert.deepEqual(filterItems(extra, { type: 'furniture', subtype: 'sofa' }, { today }).map((entry) => entry.id), ['f1']);
  });
});

describe('documents subtype statistics', () => {
  it('builds a tappable documents-by-subtype breakdown', () => {
    const extra = [
      ...inventory,
      item({
        id: 'd3',
        type: 'documents',
        name: 'T4 slip',
        fields: { subtype: 'tax', docType: 'tax' },
      }),
      item({
        id: 'd4',
        type: 'documents',
        name: 'Car ownership',
        fields: { subtype: 'vehicle' },
      }),
    ];
    const stats = computeStats(extra, { today });
    const group = stats.typeSpecific.find((entry) => entry.id === 'documents-subtype');
    assert.deepEqual(group.rows.map((row) => row.label).sort(), ['ID', 'Receipts / warranties', 'Tax', 'Vehicle']);
    assert.equal(group.filterKey, 'subtype');
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'tax' }, { today }).map((entry) => entry.id), ['d3']);
    assert.deepEqual(filterItems(extra, { type: 'documents', subtype: 'vehicle' }, { today }).map((entry) => entry.id), ['d4']);
  });
});
