import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLOTHES_SUBTYPES,
  DOCUMENTS_SUBTYPES,
  FURNITURE_SUBTYPES,
  ITEM_TYPES,
  TYPE_SCHEMAS,
  TYPE_SUBTYPES,
  UNIT_ITEM_TYPES,
  detailTypeFields,
  emptyFields,
  formatQuantityLabel,
  getTypeSchema,
  normalizeItemInput,
  normalizeTypeFields,
  optionLabel,
  subtypeField,
  subtypesForType,
  typePickerFallbackChoice,
  typePickerGroups,
  unspecifiedSubtypeLabel,
  typeUsesSubtype,
  typeUsesUnit,
  unitFieldFor,
  validateItemInput,
} from '../js/schema.js';
import { coerceStoredItem } from '../js/items.js';
import { createItem, updateItem } from '../js/items.js';

describe('type schema registry', () => {
  it('registers the item types with labels and fields', () => {
    assert.deepEqual(ITEM_TYPES, ['clothes', 'documents', 'electronics', 'groceries', 'household', 'tools', 'furniture']);
    for (const type of ITEM_TYPES) {
      const schema = getTypeSchema(type);
      assert.equal(schema.id, type);
      assert.ok(schema.label);
      assert.ok(schema.fields.length > 0);
    }
  });

  it('defines clothes fields', () => {
    const keys = TYPE_SCHEMAS.clothes.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'size', 'color', 'material', 'owner', 'season', 'brand', 'category']);
    assert.equal(TYPE_SCHEMAS.clothes.fields.find((f) => f.key === 'category').retired, true);
    assert.equal(detailTypeFields('clothes').some((field) => field.key === 'category'), false);
    const season = TYPE_SCHEMAS.clothes.fields.find((f) => f.key === 'season');
    assert.deepEqual(season.options.map((o) => o.value), ['all-season', 'summer', 'winter', 'spring-fall']);
    const subtype = TYPE_SCHEMAS.clothes.fields.find((f) => f.key === 'subtype');
    assert.equal(subtype.kind, 'select');
    assert.equal(subtype.picker, 'chips');
    assert.equal(subtype.allowLegacy, true);
    assert.deepEqual(subtype.options.map((o) => o.label), [
      'Coat',
      'Shirt',
      'Undershirt',
      'Underwear',
      'Pants',
      'Socks',
      'Shoes',
      'Sweater',
      'Shorts',
      'Sleepwear',
      'Activewear',
      'Accessories',
      'Other',
    ]);
    assert.deepEqual(CLOTHES_SUBTYPES.map((o) => o.value), subtype.options.map((o) => o.value));
    assert.equal(optionLabel('clothes', 'subtype', 'coat'), 'Coat');
    assert.equal(optionLabel('clothes', 'subtype', 'sweater'), 'Sweater');
    assert.equal(optionLabel('clothes', 'subtype', 'accessories'), 'Accessories');
  });

  it('defines documents fields', () => {
    const keys = TYPE_SCHEMAS.documents.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'holder', 'issueDate', 'expiryDate', 'referenceNo', 'hasDigitalCopy', 'docType']);
    assert.equal(TYPE_SCHEMAS.documents.fields.find((f) => f.key === 'docType').retired, true);
    assert.equal(detailTypeFields('documents').some((field) => field.key === 'docType'), false);
    const docType = TYPE_SCHEMAS.documents.fields.find((f) => f.key === 'docType');
    assert.deepEqual(docType.options.map((o) => o.value), ['id', 'tax', 'receipt', 'warranty', 'medical', 'manual', 'other']);
    assert.equal(optionLabel('documents', 'docType', 'id'), 'ID');
    const subtype = TYPE_SCHEMAS.documents.fields.find((f) => f.key === 'subtype');
    assert.equal(subtype.kind, 'select');
    assert.equal(subtype.picker, 'chips');
    assert.equal(subtype.allowLegacy, true);
    assert.deepEqual(subtype.options.map((o) => o.label), [
      'ID',
      'Tax',
      'Financial',
      'Insurance',
      'Property',
      'Vehicle',
      'Medical',
      'Education',
      'Employment',
      'Legal',
      'Receipts / warranties',
      'Manuals',
      'Utilities / bills',
      'Other',
    ]);
    assert.deepEqual(DOCUMENTS_SUBTYPES.map((o) => o.value), subtype.options.map((o) => o.value));
    assert.equal(optionLabel('documents', 'subtype', 'id'), 'ID');
    assert.equal(optionLabel('documents', 'subtype', 'receipts-warranties'), 'Receipts / warranties');
    assert.equal(optionLabel('documents', 'subtype', 'utilities-bills'), 'Utilities / bills');
  });

  it('registers subtypes as a per-type config', () => {
    assert.deepEqual(Object.keys(TYPE_SUBTYPES), ['clothes', 'documents', 'electronics', 'groceries', 'household', 'tools', 'furniture']);
    assert.equal(typeUsesSubtype('clothes'), true);
    assert.equal(typeUsesSubtype('documents'), true);
    assert.equal(typeUsesSubtype('electronics'), true);
    assert.deepEqual(subtypesForType('clothes'), CLOTHES_SUBTYPES);
    assert.deepEqual(subtypesForType('documents'), DOCUMENTS_SUBTYPES);
    assert.deepEqual(subtypeField('documents').options, DOCUMENTS_SUBTYPES);
    assert.equal(TYPE_SCHEMAS.clothes.fields[0].key, 'subtype');
    assert.equal(TYPE_SCHEMAS.documents.fields[0].key, 'subtype');
    assert.equal(detailTypeFields('clothes').some((field) => field.key === 'subtype'), false);
    assert.equal(detailTypeFields('documents').some((field) => field.key === 'subtype'), false);
    assert.equal(unspecifiedSubtypeLabel('clothes'), 'Clothes (unspecified)');
    assert.equal(typePickerGroups().find((group) => group.type === 'clothes').choices.some((choice) => choice.label === 'Socks'), true);
    assert.equal(typePickerGroups().find((group) => group.type === 'clothes').choices.some((choice) => /other|unspecified/i.test(choice.label) && choice.label !== 'Other'), false);
    assert.equal(typePickerFallbackChoice('clothes', '').label, 'Clothes (unspecified)');
    assert.equal(typePickerFallbackChoice('clothes', 'parka').label, 'parka');
    assert.equal(typePickerFallbackChoice('clothes', 'socks'), null);
  });

  it('defines electronics fields', () => {
    const keys = TYPE_SCHEMAS.electronics.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'brand', 'model', 'serialNo', 'purchaseDate', 'warrantyUntil', 'accessories']);
    assert.deepEqual(TYPE_SCHEMAS.electronics.fields[0].options.map((o) => o.label), [
      'Phone',
      'Tablet / watch',
      'Computer',
      'Monitor / TV',
      'Peripherals',
      'Audio',
      'Camera',
      'Networking',
      'Cables / chargers',
      'Storage',
      'Appliance',
      'Other',
    ]);
  });

  it('defines groceries fields', () => {
    const keys = TYPE_SCHEMAS.groceries.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'expiryDate', 'storage', 'unit', 'openedDate', 'restockAt']);
    assert.deepEqual(TYPE_SCHEMAS.groceries.fields[0].options.map((o) => o.label), [
      'Produce',
      'Meat / seafood',
      'Dairy / eggs',
      'Grains / noodles',
      'Canned / dry goods',
      'Snacks',
      'Drinks',
      'Condiments / spices',
      'Frozen',
      'Other',
    ]);
    const storage = TYPE_SCHEMAS.groceries.fields.find((f) => f.key === 'storage');
    assert.deepEqual(storage.options.map((o) => o.value), ['pantry', 'fridge', 'freezer']);
  });

  it('defines household fields', () => {
    const keys = TYPE_SCHEMAS.household.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'brand', 'owner', 'expiryDate', 'unit', 'category']);
    assert.equal(TYPE_SCHEMAS.household.fields.find((f) => f.key === 'category').retired, true);
    assert.equal(detailTypeFields('household').some((field) => field.key === 'category'), false);
    assert.deepEqual(TYPE_SCHEMAS.household.fields[0].options.map((o) => o.label), [
      'Kitchen',
      'Bath',
      'Cleaning',
      'Personal care',
      'Paper goods',
      'Bedding / towels',
      'Medicine / first aid',
      'Stationery',
      'Other',
    ]);
    assert.equal(optionLabel('household', 'subtype', 'personal-care'), 'Personal care');
  });

  it('defines tools fields', () => {
    const keys = TYPE_SCHEMAS.tools.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'brand', 'model', 'serialNo', 'warrantyUntil', 'unit', 'category']);
    assert.equal(TYPE_SCHEMAS.tools.fields.find((f) => f.key === 'category').retired, true);
    assert.equal(detailTypeFields('tools').some((field) => field.key === 'category'), false);
    assert.deepEqual(TYPE_SCHEMAS.tools.fields[0].options.map((o) => o.label), [
      'Hand tools',
      'Power tools',
      'Measuring',
      'Electrical',
      'Plumbing',
      'Fasteners / hardware',
      'Garden / outdoor',
      'Safety',
      'Other',
    ]);
    assert.equal(optionLabel('tools', 'subtype', 'power-tools'), 'Power tools');
  });

  it('defines furniture fields', () => {
    const keys = TYPE_SCHEMAS.furniture.fields.map((f) => f.key);
    assert.deepEqual(keys, ['subtype', 'brand', 'model', 'color', 'material', 'dimensions', 'purchaseDate', 'warrantyUntil']);
    assert.deepEqual(TYPE_SCHEMAS.furniture.fields[0].options.map((o) => o.label), [
      'Sofa / couch',
      'Chair',
      'Table',
      'Desk',
      'Bed frame',
      'Mattress',
      'Dresser / drawers',
      'Nightstand',
      'Wardrobe / closet',
      'Bookcase / shelf',
      'Cabinet / storage',
      'TV stand / media',
      'Outdoor / patio',
      'Lamp / lighting',
      'Rug',
      'Other',
    ]);
    assert.deepEqual(FURNITURE_SUBTYPES.map((o) => o.value), TYPE_SCHEMAS.furniture.fields[0].options.map((o) => o.value));
    assert.equal(optionLabel('furniture', 'subtype', 'sofa'), 'Sofa / couch');
    assert.equal(optionLabel('furniture', 'subtype', 'tv-stand'), 'TV stand / media');
    assert.equal(TYPE_SCHEMAS.furniture.fields.find((f) => f.key === 'dimensions').placeholder, 'W 80 x D 35 x H 180 cm');
  });

  it('supports unit on groceries, household, and tools only', () => {
    assert.deepEqual(UNIT_ITEM_TYPES, ['groceries', 'household', 'tools']);
    for (const type of ['groceries', 'household', 'tools']) {
      assert.equal(typeUsesUnit(type), true);
      assert.equal(unitFieldFor(type)?.key, 'unit');
      assert.equal(TYPE_SCHEMAS[type].fields.some((field) => field.key === 'unit'), true);
      assert.equal(detailTypeFields(type).some((field) => field.key === 'unit'), false);
    }
    for (const type of ['clothes', 'documents', 'electronics', 'furniture']) {
      assert.equal(typeUsesUnit(type), false);
      assert.equal(unitFieldFor(type), null);
      assert.equal(TYPE_SCHEMAS[type].fields.some((field) => field.key === 'unit'), false);
    }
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
      subtype: '',
      size: 'M',
      color: 'navy',
      material: '',
      owner: 'Sam',
      season: 'winter',
      brand: 'Uniqlo',
      category: 'jacket',
    });

    const withSubtype = normalizeTypeFields('clothes', { subtype: '  coat  ', category: 'jacket' });
    assert.equal(withSubtype.subtype, 'coat');
    assert.equal(withSubtype.category, 'jacket');

    const optional = validateItemInput({ type: 'clothes', name: 'Coat' });
    assert.equal(optional.ok, true);
    assert.equal(optional.value.fields.subtype, '');

    const validSubtype = validateItemInput({
      type: 'clothes',
      name: 'Coat',
      fields: { subtype: 'coat' },
    });
    assert.equal(validSubtype.ok, true);

    const legacy = validateItemInput({
      type: 'clothes',
      name: 'Jacket',
      fields: { subtype: 'jacket', category: 'jacket' },
    });
    assert.equal(legacy.ok, true);
    assert.equal(legacy.value.fields.subtype, 'jacket');

    const stored = coerceStoredItem({
      id: 'legacy-1',
      type: 'clothes',
      name: 'Navy jacket',
      fields: { category: 'jacket', season: 'winter' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    assert.equal(stored.fields.subtype, '');
    assert.equal(stored.fields.category, 'jacket');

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
    assert.equal(fields.subtype, '');
    assert.equal(fields.docType, 'id');

    const withSubtype = normalizeTypeFields('documents', { subtype: '  tax  ', docType: 'tax' });
    assert.equal(withSubtype.subtype, 'tax');
    assert.equal(withSubtype.docType, 'tax');

    const optional = validateItemInput({ type: 'documents', name: 'Passport' });
    assert.equal(optional.ok, true);
    assert.equal(optional.value.fields.subtype, '');

    const validSubtype = validateItemInput({
      type: 'documents',
      name: 'Passport',
      fields: { subtype: 'id', docType: 'id' },
    });
    assert.equal(validSubtype.ok, true);

    const legacy = validateItemInput({
      type: 'documents',
      name: 'Old folder',
      fields: { subtype: 'binder', docType: 'other' },
    });
    assert.equal(legacy.ok, true);
    assert.equal(legacy.value.fields.subtype, 'binder');
    assert.equal(legacy.value.fields.docType, 'other');

    const stored = coerceStoredItem({
      id: 'legacy-doc',
      type: 'documents',
      name: 'Passport',
      fields: { docType: 'id', holder: 'Alex' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    assert.equal(stored.fields.subtype, '');
    assert.equal(stored.fields.docType, 'id');
    assert.equal(stored.fields.holder, 'Alex');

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

  it('normalizes household and tools fields', () => {
    const household = normalizeTypeFields('household', {
      category: 'bath',
      brand: '  Muji ',
      owner: 'Sam',
      expiryDate: '2027-03-01',
      unit: 'bottle',
      extra: 'drop-me',
    });
    assert.deepEqual(household, {
      subtype: '',
      brand: 'Muji',
      owner: 'Sam',
      expiryDate: '2027-03-01',
      unit: 'bottle',
      category: 'bath',
    });

    const tools = normalizeTypeFields('tools', {
      category: 'power',
      brand: 'Makita',
      model: 'XFD131',
      serialNo: ' SN-22 ',
      warrantyUntil: '2028-01-15',
      unit: ' set ',
      extra: 'drop-me',
    });
    assert.equal(tools.serialNo, 'SN-22');
    assert.equal(tools.model, 'XFD131');
    assert.equal(tools.unit, 'set');
    assert.equal(tools.extra, undefined);

    const householdItem = validateItemInput({
      type: 'household',
      name: 'Umbrella',
      fields: { category: 'personal' },
    });
    assert.equal(householdItem.ok, true);

    const toolsItem = validateItemInput({
      type: 'tools',
      name: 'Tape measure',
      fields: { category: 'measuring' },
    });
    assert.equal(toolsItem.ok, true);

    const leftoverHousehold = validateItemInput({
      type: 'household',
      name: 'Soap',
      fields: { category: 'garage' },
    });
    assert.equal(leftoverHousehold.ok, true);
    assert.equal(leftoverHousehold.value.fields.category, 'garage');

    const leftoverTools = validateItemInput({
      type: 'tools',
      name: 'Drill',
      fields: { category: 'garden' },
    });
    assert.equal(leftoverTools.ok, true);
    assert.equal(leftoverTools.value.fields.category, 'garden');
  });

  it('normalizes furniture fields', () => {
    const furniture = normalizeTypeFields('furniture', {
      subtype: 'sofa',
      brand: '  IKEA ',
      model: 'Kivik',
      color: 'gray',
      material: 'fabric',
      dimensions: 'W 228 x D 95 x H 83 cm',
      purchaseDate: '2024-03-01',
      warrantyUntil: '2029-03-01',
      seats: '3',
      extra: 'drop-me',
    });
    assert.equal(furniture.brand, 'IKEA');
    assert.equal(furniture.model, 'Kivik');
    assert.equal(furniture.dimensions, 'W 228 x D 95 x H 83 cm');
    assert.equal(furniture.seats, '3');
    assert.equal(furniture.unit, undefined);
    assert.equal(furniture.extra, undefined);

    const item = validateItemInput({
      type: 'furniture',
      name: 'Living room sofa',
      fields: { subtype: 'sofa', brand: 'IKEA' },
    });
    assert.equal(item.ok, true);
    assert.equal(item.value.fields.subtype, 'sofa');

    const badBed = validateItemInput({
      type: 'furniture',
      name: 'Guest bed',
      fields: { subtype: 'bed-frame', bedSize: 'california' },
    });
    assert.equal(badBed.ok, false);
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

  it('keeps unit in fields.unit for types that use it', () => {
    const groceries = normalizeItemInput({
      type: 'groceries',
      name: 'Milk',
      quantity: 2,
      fields: { unit: 'bottle' },
    });
    assert.equal(groceries.fields.unit, 'bottle');

    const tools = normalizeItemInput({
      type: 'tools',
      name: 'Screwdriver',
      quantity: 1,
      fields: { unit: 'set', category: 'hand' },
    });
    assert.equal(tools.fields.unit, 'set');
    assert.equal(tools.quantity, 1);

    const clothes = normalizeItemInput({
      type: 'clothes',
      name: 'Coat',
      fields: { unit: 'pcs', color: 'navy' },
    });
    assert.equal(clothes.fields.unit, undefined);
    assert.equal(clothes.fields.color, 'navy');
  });
});

describe('quantity and unit display labels', () => {
  it('places unit next to quantity, including when quantity is 1', () => {
    assert.equal(formatQuantityLabel({ type: 'groceries', quantity: 2, fields: { unit: 'rolls' } }), 'Qty 2 rolls');
    assert.equal(formatQuantityLabel({ type: 'household', quantity: 3, fields: { unit: 'tubes' } }), 'Qty 3 tubes');
    assert.equal(formatQuantityLabel({ type: 'tools', quantity: 1, fields: { unit: 'set' } }), 'Qty 1 set');
    assert.equal(formatQuantityLabel({ type: 'groceries', quantity: 1, fields: { unit: 'roll' } }), 'Qty 1 roll');
    assert.equal(formatQuantityLabel({ type: 'household', quantity: 1, fields: { unit: '' } }), 'Qty 1');
    assert.equal(formatQuantityLabel({ type: 'clothes', quantity: 2, fields: { unit: 'pcs' } }), 'Qty 2');
    assert.equal(formatQuantityLabel({ type: 'furniture', quantity: 1, fields: { unit: 'pcs' } }), 'Qty 1');
  });
});
