import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createItem,
  duplicateDraft,
  duplicateItem,
  isLive,
  liveItems,
  mostRecentLiveItem,
  softDeleteItem,
  updateItem,
} from '../js/items.js';
import { createMemoryStore } from '../js/db.js';
import { filterItems } from '../js/query.js';

describe('duplicate items', () => {
  it('copies values into a new item with a fresh id and cleared unique fields', () => {
    const source = createItem(
      {
        type: 'electronics',
        name: 'Headphones',
        location: 'Office',
        quantity: 1,
        notes: 'travel pair',
        fields: { brand: 'Sony', model: 'XM5', serialNo: 'SN-99', warrantyUntil: '2027-06-01' },
      },
      { id: 'orig-1', now: new Date('2026-12-01T00:00:00.000Z') },
    );

    const draft = duplicateDraft(source);
    assert.equal(draft.sourceId, 'orig-1');
    assert.equal(draft.name, 'Headphones');
    assert.equal(draft.fields.brand, 'Sony');
    assert.equal(draft.fields.serialNo, '');
    assert.deepEqual(draft.clearedUniqueFields, ['serialNo']);

    const copy = duplicateItem(source, { id: 'copy-1', now: new Date('2026-12-24T00:00:00.000Z') });
    assert.equal(copy.id, 'copy-1');
    assert.notEqual(copy.id, source.id);
    assert.equal(copy.name, source.name);
    assert.equal(copy.fields.serialNo, '');
    assert.equal(copy.fields.model, 'XM5');
    assert.equal(copy.deletedAt, null);
    assert.equal(copy.pendingSync, true);
    assert.equal(source.fields.serialNo, 'SN-99');
  });

  it('clears document reference numbers on duplicate', () => {
    const source = createItem(
      {
        type: 'documents',
        name: 'Passport',
        fields: { docType: 'id', holder: 'Alex', referenceNo: 'P-123', hasDigitalCopy: true },
      },
      { id: 'doc-1' },
    );
    const draft = duplicateDraft(source);
    assert.equal(draft.fields.referenceNo, '');
    assert.equal(draft.fields.holder, 'Alex');
    assert.deepEqual(draft.clearedUniqueFields, ['referenceNo']);
  });

  it('clears tool serial numbers on duplicate', () => {
    const source = createItem(
      {
        type: 'tools',
        name: 'Drill',
        fields: { category: 'power', brand: 'Makita', serialNo: 'SN-22' },
      },
      { id: 'tool-1' },
    );
    const draft = duplicateDraft(source);
    assert.equal(draft.fields.serialNo, '');
    assert.equal(draft.fields.brand, 'Makita');
    assert.deepEqual(draft.clearedUniqueFields, ['serialNo']);
  });

  it('picks the most recently updated live item for duplicate last', () => {
    const older = createItem({ type: 'clothes', name: 'Coat' }, { id: 'a', now: new Date('2026-12-01T00:00:00.000Z') });
    const newer = createItem({ type: 'clothes', name: 'Hat' }, { id: 'b', now: new Date('2026-12-02T00:00:00.000Z') });
    const updated = updateItem(older, { name: 'Winter coat' }, { now: new Date('2026-12-20T00:00:00.000Z') });
    const deleted = softDeleteItem(
      createItem({ type: 'clothes', name: 'Scarf' }, { id: 'c', now: new Date('2026-12-21T00:00:00.000Z') }),
      { now: new Date('2026-12-22T00:00:00.000Z') },
    );
    const last = mostRecentLiveItem([updated, newer, deleted]);
    assert.equal(last.id, 'a');
    assert.equal(last.name, 'Winter coat');
  });
});

describe('edit and soft-delete', () => {
  it('updates fields, bumps updatedAt, and keeps the same id', () => {
    const item = createItem(
      { type: 'groceries', name: 'Milk', location: 'Kitchen', quantity: 1, fields: { storage: 'fridge', restockAt: 2 } },
      { id: 'g1', now: new Date('2026-12-01T00:00:00.000Z') },
    );
    const edited = updateItem(item, { name: 'Oat milk', quantity: 3, location: 'Fridge door' }, { now: new Date('2026-12-24T12:00:00.000Z') });
    assert.equal(edited.id, 'g1');
    assert.equal(edited.name, 'Oat milk');
    assert.equal(edited.quantity, 3);
    assert.equal(edited.location, 'Fridge door');
    assert.equal(edited.createdAt, item.createdAt);
    assert.equal(edited.updatedAt, '2026-12-24T12:00:00.000Z');
    assert.equal(edited.pendingSync, true);
    assert.equal(edited.deletedAt, null);
  });

  it('soft-deletes with deletedAt and hides the item from the live list', async () => {
    const item = createItem({ type: 'clothes', name: 'Boots' }, { id: 'c1', now: new Date('2026-12-01T00:00:00.000Z') });
    const store = createMemoryStore([item]);
    const deleted = softDeleteItem(item, { now: new Date('2026-12-24T08:00:00.000Z') });
    await store.putItem(deleted);

    const stored = await store.getItem('c1');
    assert.equal(stored.deletedAt, '2026-12-24T08:00:00.000Z');
    assert.equal(stored.updatedAt, '2026-12-24T08:00:00.000Z');
    assert.equal(stored.pendingSync, true);
    assert.equal(isLive(stored), false);
    assert.deepEqual(liveItems(await store.getAllItems()), []);
    assert.deepEqual(filterItems(await store.getAllItems(), {}), []);
  });
});
