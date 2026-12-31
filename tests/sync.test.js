import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createItem } from '../js/items.js';
import {
  adoptRemote,
  advanceCursor,
  apiBase,
  applyPushResults,
  chunk,
  mergePull,
  pendingPayload,
} from '../js/sync-logic.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = '2026-12-24T03:00:00.000Z';
const LATER = '2026-12-24T04:00:00.000Z';
const EARLIER = '2026-12-24T02:00:00.000Z';

function live(id, updatedAt, extra = {}) {
  const item = createItem(
    { type: extra.type || 'clothes', name: extra.name || 'Coat', location: extra.location || 'Attic', fields: extra.fields || { color: 'navy' } },
    { id, now: new Date(updatedAt) },
  );
  return {
    ...item,
    createdAt: extra.createdAt || EARLIER,
    updatedAt,
    deletedAt: extra.deletedAt ?? null,
    pendingSync: extra.pendingSync ?? false,
    notes: extra.notes ?? item.notes,
  };
}

describe('sync merge last-write-wins and tombstones', () => {
  it('keeps a newer pending local write and adopts a remote insert', () => {
    const local = live('a', LATER, { pendingSync: true, notes: 'typed offline' });
    const other = live('b', NOW, { notes: 'untouched' });
    const remote = [
      live('a', NOW, { notes: 'server older' }),
      live('c', LATER, { notes: 'from another device' }),
    ];
    const merged = mergePull([local, other], remote);
    const a = merged.find((item) => item.id === 'a');
    const b = merged.find((item) => item.id === 'b');
    const c = merged.find((item) => item.id === 'c');
    assert.equal(a.notes, 'typed offline');
    assert.equal(a.pendingSync, true);
    assert.equal(b.notes, 'untouched');
    assert.equal(c.notes, 'from another device');
    assert.equal(c.pendingSync, false);
  });

  it('applies a newer remote tombstone and restores a later live copy', () => {
    const removed = mergePull(
      [live('a', NOW)],
      [live('a', LATER, { deletedAt: LATER, notes: 'gone' })],
    );
    assert.equal(removed[0].deletedAt, LATER);
    assert.equal(removed[0].pendingSync, false);

    const kept = mergePull(
      [live('a', LATER, { pendingSync: true, notes: 'still editing' })],
      [live('a', NOW, { deletedAt: NOW })],
    );
    assert.equal(kept[0].notes, 'still editing');
    assert.equal(kept[0].deletedAt, null);

    const back = mergePull(removed, [live('a', '2026-12-24T05:00:00.000Z', { deletedAt: null, notes: 'restored' })]);
    assert.equal(back[0].notes, 'restored');
    assert.equal(back[0].deletedAt, null);
    assert.equal(back[0].pendingSync, false);
  });

  it('remembers an unknown tombstone so a later stale copy cannot recreate it', () => {
    const merged = mergePull([], [live('ghost', NOW, { deletedAt: NOW })]);
    assert.equal(merged[0].id, 'ghost');
    assert.equal(merged[0].deletedAt, NOW);
    assert.equal(merged[0].pendingSync, false);
  });

  it('clears pendingSync only for the write that was sent', () => {
    const items = [
      live('a', NOW, { pendingSync: true }),
      live('b', LATER, { pendingSync: true, notes: 'edited during sync' }),
      live('c', NOW, { pendingSync: true, deletedAt: NOW }),
    ];
    const sent = { a: NOW, b: NOW, c: NOW };
    const next = applyPushResults(items, [
      { id: 'a', status: 'accepted' },
      { id: 'b', status: 'accepted' },
      { id: 'c', status: 'unchanged' },
    ], sent);
    assert.equal(next.find((item) => item.id === 'a').pendingSync, false);
    assert.equal(next.find((item) => item.id === 'b').pendingSync, true);
    assert.equal(next.find((item) => item.id === 'b').notes, 'edited during sync');
    assert.equal(next.find((item) => item.id === 'c').pendingSync, false);
    assert.deepEqual(pendingPayload(next).map((item) => item.id), ['b']);
  });

  it('adopts a conflict unless a newer local edit happened after the push', () => {
    const items = [
      live('a', NOW, { pendingSync: true, notes: 'local' }),
      live('b', LATER, { pendingSync: true, notes: 'newer local' }),
    ];
    const sent = { a: NOW, b: NOW };
    const next = applyPushResults(items, [
      { id: 'a', status: 'conflict', item: live('a', NOW, { notes: 'server won the tie' }) },
      { id: 'b', status: 'conflict', item: live('b', NOW, { notes: 'older server' }) },
    ], sent);
    assert.equal(next.find((item) => item.id === 'a').notes, 'server won the tie');
    assert.equal(next.find((item) => item.id === 'a').pendingSync, false);
    assert.equal(next.find((item) => item.id === 'b').notes, 'newer local');
    assert.equal(next.find((item) => item.id === 'b').pendingSync, true);
  });

  it('moves a conflict into or out of a tombstone', () => {
    const deleted = applyPushResults(
      [live('a', NOW, { pendingSync: true })],
      [{ id: 'a', status: 'conflict', item: live('a', LATER, { deletedAt: LATER }) }],
      { a: NOW },
    );
    assert.equal(deleted[0].deletedAt, LATER);
    assert.equal(deleted[0].pendingSync, false);

    const restored = applyPushResults(
      deleted,
      [{ id: 'a', status: 'conflict', item: live('a', '2026-12-24T06:00:00.000Z', { notes: 'alive', deletedAt: null }) }],
      { a: LATER },
    );
    assert.equal(restored[0].deletedAt, null);
    assert.equal(restored[0].notes, 'alive');
  });
});

describe('sync helpers', () => {
  it('advances the cursor only forward and chunks pushes', () => {
    assert.equal(advanceCursor(0, 4), 4);
    assert.equal(advanceCursor(8, 4), 8);
    assert.equal(advanceCursor('3', '3'), 3);
    assert.equal(advanceCursor('nope', 2), 2);
    assert.equal(advanceCursor(1, null), 1);
    const parts = chunk([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 2);
    assert.equal(parts.length, 2);
    assert.deepEqual(parts[0].map((item) => item.id), ['a', 'b']);
    assert.deepEqual(parts[1].map((item) => item.id), ['c']);
  });

  it('accepts a server origin and strips an API suffix', () => {
    assert.equal(apiBase(''), '');
    assert.equal(apiBase('example.com'), '');
    assert.equal(apiBase('ftp://example.com'), '');
    assert.equal(apiBase('https://cubby.home.arpa'), 'https://cubby.home.arpa');
    assert.equal(apiBase('https://cubby.home.arpa/'), 'https://cubby.home.arpa');
    assert.equal(apiBase('https://cubby.home.arpa/api/v1/sync'), 'https://cubby.home.arpa');
    assert.equal(apiBase('https://cubby.home.arpa/healthz'), 'https://cubby.home.arpa');
    assert.equal(apiBase('http://127.0.0.1:8080/'), 'http://127.0.0.1:8080');
  });

  it('adopts a remote row with pendingSync false', () => {
    const row = adoptRemote({
      id: 'a',
      type: 'clothes',
      name: 'Coat',
      notes: 'n',
      updatedAt: NOW,
      createdAt: EARLIER,
      fields: { color: 'navy' },
      deletedAt: null,
    });
    assert.equal(row.pendingSync, false);
    assert.equal(row.notes, 'n');
    assert.equal(row.fields.color, 'navy');
    assert.equal(row.deletedAt, null);
    assert.equal(adoptRemote({ notes: 'no id' }), null);
  });

  it('strips pendingSync from the push payload', () => {
    const payload = pendingPayload([live('a', NOW, { pendingSync: true }), live('b', NOW)]);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].id, 'a');
    assert.equal(payload[0].pendingSync, undefined);
  });
});

describe('service worker sync bypass', () => {
  it('never caches /api or /healthz', () => {
    const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');
    assert.match(sw, /cubby-shell-v16/);
    assert.match(sw, /function isUncachedAPI/);
    const fetchAt = sw.indexOf("addEventListener('fetch'");
    assert.ok(fetchAt > 0);
    const handler = sw.slice(fetchAt);
    const bypassAt = handler.indexOf('if (isUncachedAPI(url))');
    const cacheAt = handler.indexOf('caches.match(request');
    assert.ok(bypassAt > 0 && cacheAt > bypassAt);
  });
});
