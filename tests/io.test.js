import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createItem, softDeleteItem } from '../js/items.js';
import { createMemoryStore } from '../js/db.js';
import {
  applyImport,
  mergeItems,
  parseImportJson,
  serializeCsvExport,
  serializeJsonExport,
} from '../js/io.js';

function make(id, name, updatedAt, extra = {}) {
  const item = createItem(
    { type: extra.type || 'clothes', name, location: extra.location || 'Attic', fields: extra.fields || {}, quantity: extra.quantity ?? 1 },
    { id, now: new Date(updatedAt) },
  );
  return { ...item, createdAt: extra.createdAt || item.createdAt, updatedAt, deletedAt: extra.deletedAt ?? null, pendingSync: extra.pendingSync ?? false };
}

describe('JSON export / import', () => {
  it('round-trips a Cubby backup including tombstones', () => {
    const live = make('a', 'Coat', '2026-12-01T00:00:00.000Z');
    const tombstone = softDeleteItem(make('b', 'Hat', '2026-12-02T00:00:00.000Z'), { now: new Date('2026-12-03T00:00:00.000Z') });
    const json = serializeJsonExport([live, tombstone], { exportedAt: '2026-12-24T00:00:00.000Z' });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items.find((i) => i.id === 'b').deletedAt, '2026-12-03T00:00:00.000Z');
  });

  it('rejects invalid JSON and non-Cubby payloads', () => {
    assert.equal(parseImportJson('{').ok, false);
    assert.equal(parseImportJson('{"hello":true}').ok, false);
    assert.equal(parseImportJson('{"app":"other","items":[]}').ok, false);
  });

  it('accepts a bare array of items', () => {
    const live = make('a', 'Coat', '2026-12-01T00:00:00.000Z');
    const parsed = parseImportJson(JSON.stringify([live]));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items[0].id, 'a');
  });
});

describe('JSON merge last-write-wins and tombstones', () => {
  it('inserts unknown ids and keeps local records when incoming is older', () => {
    const local = [make('a', 'Coat', '2026-12-10T00:00:00.000Z')];
    const incoming = [
      make('a', 'Old coat', '2026-12-01T00:00:00.000Z'),
      make('b', 'Boots', '2026-12-11T00:00:00.000Z'),
    ];
    const { items, stats } = mergeItems(local, incoming);
    assert.equal(stats.kept, 1);
    assert.equal(stats.inserted, 1);
    assert.equal(items.find((i) => i.id === 'a').name, 'Coat');
    assert.equal(items.find((i) => i.id === 'b').name, 'Boots');
  });

  it('overwrites local records when incoming updatedAt is newer', () => {
    const local = [make('a', 'Coat', '2026-12-01T00:00:00.000Z')];
    const incoming = [make('a', 'Winter coat', '2026-12-12T00:00:00.000Z')];
    const { items, stats } = mergeItems(local, incoming);
    assert.equal(stats.updated, 1);
    assert.equal(items[0].name, 'Winter coat');
    assert.equal(items[0].pendingSync, true);
  });

  it('keeps local data when timestamps are equal', () => {
    const local = [make('a', 'Coat', '2026-12-01T00:00:00.000Z')];
    const incoming = [make('a', 'Other coat', '2026-12-01T00:00:00.000Z')];
    const { items, stats } = mergeItems(local, incoming);
    assert.equal(stats.kept, 1);
    assert.equal(items[0].name, 'Coat');
  });

  it('applies a newer tombstone and does not resurrect from an older live copy', () => {
    const localLive = make('a', 'Coat', '2026-12-01T00:00:00.000Z');
    const incomingDeleted = {
      ...make('a', 'Coat', '2026-12-05T00:00:00.000Z'),
      deletedAt: '2026-12-05T00:00:00.000Z',
    };
    const deleted = mergeItems([localLive], [incomingDeleted]);
    assert.equal(deleted.items[0].deletedAt, '2026-12-05T00:00:00.000Z');

    const localDeleted = {
      ...make('a', 'Coat', '2026-12-08T00:00:00.000Z'),
      deletedAt: '2026-12-08T00:00:00.000Z',
    };
    const staleLive = make('a', 'Coat', '2026-12-04T00:00:00.000Z');
    const kept = mergeItems([localDeleted], [staleLive]);
    assert.equal(kept.items[0].deletedAt, '2026-12-08T00:00:00.000Z');
    assert.equal(kept.stats.kept, 1);
  });

  it('writes merged records through a store', async () => {
    const store = createMemoryStore([make('a', 'Coat', '2026-12-01T00:00:00.000Z')]);
    const result = await applyImport(store, [
      make('a', 'Parka', '2026-12-20T00:00:00.000Z'),
      make('c', 'Scarf', '2026-12-20T00:00:00.000Z'),
    ]);
    assert.equal(result.stats.updated, 1);
    assert.equal(result.stats.inserted, 1);
    const stored = await store.getAllItems();
    assert.equal(stored.find((i) => i.id === 'a').name, 'Parka');
    assert.equal(stored.find((i) => i.id === 'c').name, 'Scarf');
  });
});

describe('CSV export', () => {
  it('exports live items with shared and type-specific columns', () => {
    const live = make('g1', 'Milk, whole', '2026-12-01T00:00:00.000Z', {
      type: 'groceries',
      quantity: 2,
      fields: { storage: 'fridge', unit: 'bottle', expiryDate: '2026-12-30' },
    });
    const deleted = {
      ...make('c1', 'Coat', '2026-12-01T00:00:00.000Z'),
      deletedAt: '2026-12-02T00:00:00.000Z',
    };
    const csv = serializeCsvExport([live, deleted]);
    const [header, row] = csv.trim().split('\n');
    assert.match(header, /^id,type,name,location,quantity,notes,createdAt,updatedAt,createdBy,updatedBy,/);
    assert.match(header, /expiryDate/);
    assert.match(header, /serialNo/);
    assert.equal(csv.includes('Coat'), false);
    assert.match(row, /"Milk, whole"/);
    assert.match(row, /fridge/);
  });

  it('exports clothes subtype in JSON and CSV', () => {
    const coat = make('c1', 'Navy coat', '2026-12-01T00:00:00.000Z', {
      type: 'clothes',
      fields: { subtype: 'coat', owner: 'Sam', category: 'jacket', season: 'winter' },
    });
    const csv = serializeCsvExport([coat]);
    const [header, row] = csv.trim().split('\n');
    assert.match(header, /(?:^|,)subtype(?:,|$)/);
    assert.match(row, /coat/);
    assert.match(row, /jacket/);

    const json = serializeJsonExport([coat], { exportedAt: '2026-12-24T00:00:00.000Z' });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items[0].fields.subtype, 'coat');
    assert.equal(parsed.items[0].fields.category, 'jacket');

    const legacy = parseImportJson(JSON.stringify([{
      id: 'legacy-coat',
      type: 'clothes',
      name: 'Old coat',
      quantity: 1,
      fields: { category: 'jacket' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }]));
    assert.equal(legacy.ok, true);
    assert.equal(legacy.items[0].fields.subtype, '');
    assert.equal(legacy.items[0].fields.category, 'jacket');
  });

  it('exports documents subtype in JSON and CSV', () => {
    const passport = make('d1', 'Passport', '2026-12-01T00:00:00.000Z', {
      type: 'documents',
      fields: { subtype: 'id', docType: 'id', holder: 'Alex' },
    });
    const csv = serializeCsvExport([passport]);
    const [header, row] = csv.trim().split('\n');
    assert.match(header, /(?:^|,)subtype(?:,|$)/);
    assert.match(row, /(?:^|,)id(?:,|$)/);
    assert.match(row, /Alex/);

    const json = serializeJsonExport([passport], { exportedAt: '2026-12-24T00:00:00.000Z' });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items[0].fields.subtype, 'id');
    assert.equal(parsed.items[0].fields.docType, 'id');

    const legacy = parseImportJson(JSON.stringify([{
      id: 'legacy-doc',
      type: 'documents',
      name: 'Passport',
      quantity: 1,
      fields: { docType: 'id', holder: 'Alex' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }]));
    assert.equal(legacy.ok, true);
    assert.equal(legacy.items[0].fields.subtype, '');
    assert.equal(legacy.items[0].fields.docType, 'id');
  });

  it('exports household and tools items with their type-specific fields', () => {
    const umbrella = make('h1', 'Umbrella', '2026-12-01T00:00:00.000Z', {
      type: 'household',
      fields: { category: 'personal', brand: 'Muji', owner: 'Sam', unit: 'pcs' },
    });
    const drill = make('t1', 'Drill', '2026-12-01T00:00:00.000Z', {
      type: 'tools',
      fields: { category: 'power', brand: 'Makita', model: 'XFD131', serialNo: 'SN-22', unit: 'set' },
    });
    const csv = serializeCsvExport([umbrella, drill]);
    const [header, first, second] = csv.trim().split('\n');
    assert.match(header, /category/);
    assert.match(header, /warrantyUntil/);
    assert.match(header, /(?:^|,)unit(?:,|$)/);
    assert.match(first, /household/);
    assert.match(first, /Umbrella/);
    assert.match(first, /personal/);
    assert.match(first, /pcs/);
    assert.match(second, /tools/);
    assert.match(second, /Makita/);
    assert.match(second, /SN-22/);
    assert.match(second, /set/);

    const json = serializeJsonExport([umbrella, drill], { exportedAt: '2026-12-24T00:00:00.000Z' });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items.find((i) => i.id === 'h1').type, 'household');
    assert.equal(parsed.items.find((i) => i.id === 'h1').fields.unit, 'pcs');
    assert.equal(parsed.items.find((i) => i.id === 't1').fields.serialNo, 'SN-22');
    assert.equal(parsed.items.find((i) => i.id === 't1').fields.unit, 'set');
  });

  it('exports furniture items with their type-specific fields', () => {
    const sofa = make('f1', 'Living room sofa', '2026-12-01T00:00:00.000Z', {
      type: 'furniture',
      fields: { subtype: 'sofa', brand: 'IKEA', model: 'Kivik', dimensions: 'W 228 x D 95 x H 83 cm', seats: '3' },
    });
    const csv = serializeCsvExport([sofa]);
    const [header, first] = csv.trim().split('\n');
    assert.match(header, /(?:^|,)dimensions(?:,|$)/);
    assert.match(header, /(?:^|,)seats(?:,|$)/);
    assert.match(first, /furniture/);
    assert.match(first, /IKEA/);
    assert.match(first, /Kivik/);
    assert.match(first, /W 228 x D 95 x H 83 cm/);

    const json = serializeJsonExport([sofa], { exportedAt: '2026-12-24T00:00:00.000Z' });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items.find((i) => i.id === 'f1').type, 'furniture');
    assert.equal(parsed.items.find((i) => i.id === 'f1').fields.subtype, 'sofa');
    assert.equal(parsed.items.find((i) => i.id === 'f1').fields.dimensions, 'W 228 x D 95 x H 83 cm');
  });
});
