import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createItem, updateItem } from '../js/items.js';
import { createMemoryStore } from '../js/db.js';
import {
  applyHistoryPushResults,
  changeLines,
  createHistoryEntry,
  diffItem,
  displayUserName,
  historyActorLabel,
  historyForItem,
  mergeHistory,
  pendingHistoryPayload,
} from '../js/history.js';
import { parseImportJson, serializeCsvExport, serializeJsonExport } from '../js/io.js';

const NOW = '2026-12-24T03:00:00.000Z';
const LATER = '2026-12-24T04:00:00.000Z';

describe('local history recording', () => {
  it('diffs shared fields and type-specific fields keys', () => {
    const before = createItem(
      { type: 'clothes', name: 'Coat', location: 'Attic', quantity: 1, notes: '', fields: { color: 'navy', size: 'M' } },
      { id: 'a', now: new Date(NOW) },
    );
    const after = updateItem(before, { name: 'Winter coat', quantity: 2, fields: { color: 'black', size: 'M' } }, { now: new Date(LATER) });
    const changes = diffItem(before, after);
    assert.deepEqual(changes.name, { old: 'Coat', new: 'Winter coat' });
    assert.deepEqual(changes.quantity, { old: 1, new: 2 });
    assert.deepEqual(changes['fields.color'], { old: 'navy', new: 'black' });
    assert.equal(changes['fields.size'], undefined);
    assert.equal(changes.location, undefined);
    const created = createHistoryEntry({ after: before, action: 'create', now: new Date(NOW), id: 'h-create' });
    assert.equal(created.changes['fields.brand'], undefined);
    assert.equal(created.changes.name.new, 'Coat');
  });

  it('records create, update, and signed-out attribution locally', async () => {
    const store = createMemoryStore();
    const user = { id: 'u1', displayName: 'Joe', username: 'joe' };
    const item = createItem({ type: 'groceries', name: 'Milk', fields: { storage: 'fridge' } }, { id: 'g1', now: new Date(NOW), user });
    const created = createHistoryEntry({ after: item, user, action: 'create', now: new Date(NOW), id: 'h1' });
    assert.equal(created.action, 'create');
    assert.equal(created.userId, 'u1');
    assert.equal(created.attributedOnSync, false);
    assert.equal(created.pendingSync, true);
    assert.equal(created.changes.name.new, 'Milk');
    await store.putHistory(created);

    const offline = createHistoryEntry({
      before: item,
      after: updateItem(item, { quantity: 3 }, { now: new Date(LATER) }),
      user: null,
      now: new Date(LATER),
      id: 'h2',
    });
    assert.equal(offline.action, 'update');
    assert.equal(offline.userId, null);
    assert.equal(offline.attributedOnSync, true);
    assert.deepEqual(offline.changes.quantity, { old: 1, new: 3 });
    await store.putHistory(offline);

    const stored = await store.getAllHistory();
    assert.equal(stored.length, 2);
    assert.deepEqual(historyForItem(stored, 'g1').map((entry) => entry.id), ['h2', 'h1']);
  });
});

describe('history sync helpers', () => {
  it('pushes pending history without trusting a client user id on the wire payload', () => {
    const payload = pendingHistoryPayload([
      { id: 'h1', itemId: 'a', action: 'create', at: NOW, changes: { name: { old: null, new: 'Coat' } }, userId: 'claimed', pendingSync: true, attributedOnSync: true },
      { id: 'h2', itemId: 'a', action: 'update', at: LATER, changes: {}, pendingSync: false },
    ]);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].id, 'h1');
    assert.equal(payload[0].userId, undefined);
    assert.equal(payload[0].attributedOnSync, true);
  });

  it('dedupes pulled history by entry id and keeps a pending local copy', () => {
    const local = [
      { id: 'h1', itemId: 'a', action: 'update', at: LATER, changes: { name: { old: 'A', new: 'B' } }, pendingSync: true },
    ];
    const remote = [
      { id: 'h1', itemId: 'a', action: 'update', at: LATER, changes: { name: { old: 'A', new: 'B' } }, userId: 'u1', userDisplayName: 'Joe' },
      { id: 'h2', itemId: 'a', action: 'create', at: NOW, changes: {}, userId: 'u1', userDisplayName: 'Joe' },
    ];
    const merged = mergeHistory(local, remote);
    assert.equal(merged.find((entry) => entry.id === 'h1').pendingSync, true);
    assert.equal(merged.find((entry) => entry.id === 'h2').userDisplayName, 'Joe');
    const cleared = applyHistoryPushResults(merged, [{ id: 'h1', status: 'accepted' }]);
    assert.equal(cleared.find((entry) => entry.id === 'h1').pendingSync, false);
  });
});

describe('attribution display', () => {
  it('shows Unknown for missing users and marks signed-out edits', () => {
    assert.equal(displayUserName(null, []), 'Unknown');
    assert.equal(displayUserName('u1', [{ id: 'u1', displayName: 'Joe' }]), 'Joe');
    assert.equal(historyActorLabel({ userDisplayName: 'Sam', attributedOnSync: true }, []), 'Sam (signed in later)');
    assert.equal(historyActorLabel({ userId: null }, []), 'Unknown');
    const lines = changeLines({ 'fields.color': { old: 'navy', new: 'black' } }, { type: 'clothes' });
    assert.equal(lines[0].text, 'Color: navy → black');
  });

  it('includes history in JSON and createdBy names in CSV', () => {
    const item = {
      ...createItem({ type: 'clothes', name: 'Coat' }, { id: 'a', now: new Date(NOW) }),
      createdBy: 'u1',
      updatedBy: 'u2',
      createdByName: 'Joe',
      updatedByName: 'Sam',
      pendingSync: false,
    };
    const history = [{ id: 'h1', itemId: 'a', action: 'create', at: NOW, changes: { name: { old: null, new: 'Coat' } }, userId: 'u1' }];
    const json = serializeJsonExport([item], { history, exportedAt: NOW });
    const parsed = parseImportJson(json);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.history.length, 1);
    assert.equal(parsed.history[0].id, 'h1');
    const csv = serializeCsvExport([item]);
    assert.match(csv, /createdBy,updatedBy/);
    assert.match(csv, /Joe/);
    assert.match(csv, /Sam/);
  });
});
