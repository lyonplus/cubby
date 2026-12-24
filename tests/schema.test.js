import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEM_TYPES,
  TYPE_SCHEMAS,
  emptyFields,
  getTypeSchema,
  normalizeItemInput,
  normalizeTypeFields,
  optionLabel,
  validateItemInput,
} from '../js/schema.js';
import { createItem, updateItem } from '../js/items.js';

describe('type schema registry', () => {
  it('registers the four v1 types with labels and fields', () => {
    assert.deepEqual(ITEM_TYPES, ['clothes', 'documents', 'electronics', 'groceries']);
    for (const type of ITEM_TYPES) {
      const schema = getTypeSchema(type);
      assert.equal(schema.id, type);
      assert.ok(schema.label);
      assert.ok(schema.fields.length > 0);
    }
  });

  it('defines clothes fields', () => {
    const keys = TYPE_SCHEMAS.clothes.fields.map((f) => f.key);
    assert.deepEqual(keys, ['owner', 'category', 'season', 'size', 'color', 'brand']);
    const season = TYPE_SCHEMAS.clothes.fields.find((f) => f.key === 'season');
    assert.deepEqual(season.options.map((o) => o.value), ['all-season', 'summer', 'winter', 'spring-fall']);
  });

  it('defines documents fields', () => {
    const keys = TYPE_SCHEMAS.documents.fields.map((f) => f.key);
    assert.deepEqual(keys, ['docType', 'holder', 'issueDate', 'expiryDate', 'referenceNo', 'hasDigitalCopy']);
    const docType = TYPE_SCHEMAS.documents.fields.find((f) => f.key === 'docType');
    assert.deepEqual(docType.options.map((o) => o.value), ['id', 'tax', 'receipt', 'warranty', 'medical', 'manual', 'other']);
    assert.equal(optionLabel('documents', 'docType', 'id'), 'ID');
  });

  it('defines electronics fields', () => {
    const keys = TYPE_SCHEMAS.electronics.fields.map((f) => f.key);
    assert.deepEqual(keys, ['brand', 'model', 'serialNo', 'purchaseDate', 'warrantyUntil', 'accessories']);
  });

  it('defines groceries fields', () => {
    const keys = TYPE_SCHEMAS.groceries.fields.map((f) => f.key);
    assert.deepEqual(keys, ['expiryDate', 'storage', 'unit', 'openedDate', 'restockAt']);
    const storage = TYPE_SCHEMAS.groceries.fields.find((f) => f.key === 'storage');
    assert.deepEqual(storage.options.map((o) => o.value), ['pantry', 'fridge', 'freezer']);
  });
});

describe('field normalization and validation', () => {
  it('requires a name and valid type', () => {
    const missing = validateItemInput({ type: 'clothes', name: '  ' });
    assert.equal(missing.ok, false);
    assert.ok(missing.errors.some((e) => e.field === 'name'));

    const badType = validateItemInput({ type: 'toys', name: 'Blocks' });
    assert.equal(badType.ok, false);
    assert.ok(badType.errors.some((e) => e.field === 'type'));
  });

  it('defaults quantity to 1 and trims shared fields', () => {
    const result = validateItemInput({
      type: 'clothes',
      name: '  Wool coat  ',
      location: ' Hall closet ',
      notes: ' dry clean ',
    });
    assert.equal(result.ok, true);
    assert.equal(result.value.name, 'Wool coat');
    assert.equal(result.value.location, 'Hall closet');
    assert.equal(result.value.notes, 'dry clean');
    assert.equal(result.value.quantity, 1);
  });

  it('normalizes clothes fields and rejects invalid seasons', () => {
    const fields = normalizeTypeFields('clothes', {
      owner: '  Sam ',
      category: 'jacket',
      season: 'winter',
      size: 'M',
      color: 'navy',
      brand: 'Uniqlo',
      extra: 'drop-me',
    });
    assert.deepEqual(fields, {
      owner: 'Sam',
      category: 'jacket',
      season: 'winter',
      size: 'M',
      color: 'navy',
      brand: 'Uniqlo',
    });

    const bad = validateItemInput({
      type: 'clothes',
      name: 'Coat',
      fields: { season: 'monsoon' },
    });
    assert.equal(bad.ok, false);
  });

  it('normalizes documents, including booleans and dates', () => {
    const fields = normalizeTypeFields('documents', {
      docType: 'id',
      holder: 'Alex',
      issueDate: '2020-01-02',
      expiryDate: '2030-01-02',
      referenceNo: ' A123 ',
      hasDigitalCopy: 'true',
    });
    assert.equal(fields.hasDigitalCopy, true);
    assert.equal(fields.referenceNo, 'A123');

    const badDate = validateItemInput({
      type: 'documents',
      name: 'Passport',
      fields: { expiryDate: '02-01-2030' },
    });
    assert.equal(badDate.ok, false);
  });

  it('normalizes electronics and groceries fields', () => {
    const electronics = normalizeTypeFields('electronics', {
      brand: 'Sony',
      model: 'WH-1000XM5',
      serialNo: 'SN-1',
      purchaseDate: '2024-05-01',
      warrantyUntil: '2026-05-01',
      accessories: 'case, cable',
    });
    assert.equal(electronics.model, 'WH-1000XM5');

    const groceries = normalizeTypeFields('groceries', {
      expiryDate: '2026-12-31',
      storage: 'fridge',
      unit: 'pcs',
      openedDate: '2026-12-01',
      restockAt: '2',
    });
    assert.equal(groceries.restockAt, 2);
    assert.equal(emptyFields('groceries').restockAt, null);

    const badStorage = validateItemInput({
      type: 'groceries',
      name: 'Milk',
      fields: { storage: 'garage' },
    });
    assert.equal(badStorage.ok, false);
  });

  it('rejects negative quantity', () => {
    const result = validateItemInput({ type: 'groceries', name: 'Rice', quantity: -1 });
    assert.equal(result.ok, false);
  });

  it('creates items with sync-ready metadata', () => {
    const now = new Date('2026-12-24T10:00:00.000Z');
    const item = createItem(
      { type: 'electronics', name: 'Headphones', location: 'Office', fields: { brand: 'Sony' } },
      { now, id: 'item-1' },
    );
    assert.equal(item.id, 'item-1');
    assert.equal(item.createdAt, now.toISOString());
    assert.equal(item.updatedAt, now.toISOString());
    assert.equal(item.deletedAt, null);
    assert.equal(item.pendingSync, true);
    assert.equal(item.fields.brand, 'Sony');
    assert.equal(item.quantity, 1);

    const updated = updateItem(item, { name: 'Headphones v2' }, { now: new Date('2026-12-25T10:00:00.000Z') });
    assert.equal(updated.name, 'Headphones v2');
    assert.equal(updated.createdAt, item.createdAt);
    assert.equal(updated.updatedAt, '2026-12-25T10:00:00.000Z');
    assert.equal(updated.pendingSync, true);
  });

  it('strips unknown type field keys during normalizeItemInput', () => {
    const value = normalizeItemInput({
      type: 'clothes',
      name: 'Hat',
      fields: { color: 'red', serialNo: 'nope' },
    });
    assert.equal(value.fields.color, 'red');
    assert.equal(value.fields.serialNo, undefined);
  });
});
