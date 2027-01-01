import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveSubtype,
  mapLegacySubtype,
  recentSubtypeChoices,
  searchSubtypeChoices,
  selectedSubtypeLabel,
  unmappedLegacyLabel,
} from '../js/schema.js';
import { coerceStoredItem, createItem, duplicateDraft } from '../js/items.js';
import { matchesSearch } from '../js/query.js';

describe('legacy subtype mapping', () => {
  it('maps clear retired values and leaves documents other unspecified', () => {
    assert.equal(mapLegacySubtype('clothes', 'Jacket'), 'coat');
    assert.equal(mapLegacySubtype('clothes', 'shirt'), 'shirt');
    assert.equal(mapLegacySubtype('clothes', 'hoodie'), 'sweater');
    assert.equal(mapLegacySubtype('household', 'cleaning'), 'cleaning');
    assert.equal(mapLegacySubtype('household', 'personal'), 'personal-care');
    assert.equal(mapLegacySubtype('tools', 'hand'), 'hand-tools');
    assert.equal(mapLegacySubtype('tools', 'power'), 'power-tools');
    assert.equal(mapLegacySubtype('tools', 'measuring'), 'measuring');
    assert.equal(mapLegacySubtype('tools', 'hardware'), 'fasteners-hardware');
    assert.equal(mapLegacySubtype('documents', 'receipt'), 'receipts-warranties');
    assert.equal(mapLegacySubtype('documents', 'warranty'), 'receipts-warranties');
    assert.equal(mapLegacySubtype('documents', 'manual'), 'manuals');
    assert.equal(mapLegacySubtype('documents', 'id'), 'id');
    assert.equal(mapLegacySubtype('documents', 'tax'), 'tax');
    assert.equal(mapLegacySubtype('documents', 'medical'), 'medical');
    assert.equal(mapLegacySubtype('documents', 'other'), '');
    assert.equal(mapLegacySubtype('clothes', 'cape'), '');
  });

  it('lets a stored subtype win over a retired field', () => {
    const item = {
      type: 'clothes',
      fields: { subtype: 'shirt', category: 'jacket' },
    };
    assert.equal(effectiveSubtype(item), 'shirt');
    assert.equal(unmappedLegacyLabel(item), '');
  });

  it('derives subtype on read without rewriting stored JSON', () => {
    const stored = coerceStoredItem({
      id: 'legacy-jacket',
      type: 'clothes',
      name: 'Navy jacket',
      fields: { category: 'Jacket', season: 'winter' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    assert.equal(stored.fields.subtype, '');
    assert.equal(stored.fields.category, 'Jacket');
    assert.equal(effectiveSubtype(stored), 'coat');

    const receipt = coerceStoredItem({
      id: 'legacy-receipt',
      type: 'documents',
      name: 'Store receipt',
      fields: { docType: 'receipt' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    assert.equal(receipt.fields.subtype, '');
    assert.equal(receipt.fields.docType, 'receipt');
    assert.equal(effectiveSubtype(receipt), 'receipts-warranties');

    const placeholder = coerceStoredItem({
      id: 'legacy-other-doc',
      type: 'documents',
      name: 'Insurance folder',
      fields: { docType: 'other' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    assert.equal(effectiveSubtype(placeholder), '');
    assert.equal(unmappedLegacyLabel(placeholder), '');
  });

  it('keeps unmapped leftovers visible', () => {
    const item = { type: 'household', fields: { category: 'garage' } };
    assert.equal(effectiveSubtype(item), '');
    assert.equal(unmappedLegacyLabel(item), 'garage');
    assert.equal(matchesSearch({ ...item, name: 'Spare', location: '', notes: '', fields: item.fields }, 'garage'), true);
  });

  it('writes the derived subtype onto a duplicate draft', () => {
    const source = createItem(
      { type: 'household', name: 'Soap', fields: { category: 'cleaning' } },
      { id: 'h-soap' },
    );
    assert.equal(source.fields.subtype, '');
    const draft = duplicateDraft(source);
    assert.equal(draft.fields.subtype, 'cleaning');
    assert.equal(draft.fields.category, 'cleaning');
  });
});

describe('subtype search and recents', () => {
  it('matches labels, groups, and keywords such as passport, hoodie, and charger', () => {
    const passport = searchSubtypeChoices('passport');
    assert.equal(passport.some((choice) => choice.type === 'documents' && choice.subtype === 'id'), true);

    const hoodie = searchSubtypeChoices('hoodie');
    assert.equal(hoodie.some((choice) => choice.type === 'clothes' && choice.subtype === 'sweater'), true);

    const charger = searchSubtypeChoices('charger');
    assert.equal(charger.some((choice) => choice.type === 'electronics' && choice.subtype === 'cables-chargers'), true);

    const grouped = searchSubtypeChoices('clothes socks');
    assert.deepEqual(grouped.map((choice) => `${choice.type}:${choice.subtype}`), ['clothes:socks']);

    const couch = searchSubtypeChoices('couch');
    assert.equal(couch.some((choice) => choice.type === 'furniture' && choice.subtype === 'sofa'), true);
    assert.equal(couch.find((choice) => choice.type === 'furniture' && choice.subtype === 'sofa').label, 'Sofa / couch');
  });

  it('lists recently used known subtypes from existing items', () => {
    const items = [
      createItem({ type: 'clothes', name: 'Old socks', fields: { subtype: 'socks' } }, { id: 'a', now: new Date('2026-12-01T00:00:00.000Z') }),
      createItem({ type: 'electronics', name: 'Cable', fields: { subtype: 'cables-chargers' } }, { id: 'b', now: new Date('2026-12-03T00:00:00.000Z') }),
      createItem({ type: 'clothes', name: 'Newer socks', fields: { subtype: 'socks' } }, { id: 'c', now: new Date('2026-12-04T00:00:00.000Z') }),
      createItem({ type: 'household', name: 'Soap', fields: { category: 'cleaning' } }, { id: 'd', now: new Date('2026-12-05T00:00:00.000Z') }),
      createItem({ type: 'documents', name: 'Folder', fields: { docType: 'other' } }, { id: 'e', now: new Date('2026-12-06T00:00:00.000Z') }),
    ];
    const recents = recentSubtypeChoices(items, { limit: 6 });
    assert.deepEqual(recents.map((choice) => `${choice.groupLabel} · ${choice.label}`), [
      'Household · Cleaning',
      'Clothes · Socks',
      'Electronics · Cables / chargers',
    ]);
  });

  it('always includes the parent group in the collapsed selection label', () => {
    assert.equal(selectedSubtypeLabel('clothes', 'socks'), 'Clothes · Socks');
    assert.equal(selectedSubtypeLabel('household', 'other'), 'Household · Other');
    assert.equal(selectedSubtypeLabel('tools', ''), 'Tools (unspecified)');
    assert.equal(selectedSubtypeLabel('furniture', 'sofa'), 'Furniture · Sofa / couch');
    assert.equal(selectedSubtypeLabel('furniture', ''), 'Furniture (unspecified)');
  });
});
