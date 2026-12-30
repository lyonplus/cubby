import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SPEC_FIELDS,
  SUBTYPE_FIELD_KEYS,
  cardSpecBits,
  detailTypeFields,
  fieldAppliesToSubtype,
  leftoverSpecEntries,
  normalizeTypeFields,
  sizePlaceholder,
  typeFields,
} from '../js/schema.js';
import { createItem, duplicateDraft, expiryStatus, updateItem } from '../js/items.js';
import { matchesSearch } from '../js/query.js';
import { csvColumns, parseImportJson, serializeCsvExport, serializeJsonExport } from '../js/io.js';
import { changeLines, diffItem } from '../js/history.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function keysOf(type, subtype) {
  return detailTypeFields(type, subtype).map((field) => field.key);
}

describe('subtype field selection', () => {
  it('defines shared spec fields once and reuses the same keys', () => {
    assert.equal(SPEC_FIELDS.cpu.key, 'cpu');
    assert.equal(SPEC_FIELDS.storageCapacity.key, 'storageCapacity');
    assert.equal(SPEC_FIELDS.storage, undefined);
    assert.deepEqual(SUBTYPE_FIELD_KEYS.electronics.computer.slice(0, 3), ['cpu', 'ram', 'storageCapacity']);
    assert.equal(SUBTYPE_FIELD_KEYS.electronics['tablet-watch'].includes('cpu'), true);
    assert.equal(SUBTYPE_FIELD_KEYS.electronics.phone.includes('cpu'), true);
    assert.equal(typeFields('electronics').filter((field) => field.key === 'cpu').length, 1);
    assert.equal(typeFields('groceries').some((field) => field.key === 'storage'), true);
    assert.equal(typeFields('electronics').some((field) => field.key === 'storage'), false);
    assert.equal(typeFields('electronics').some((field) => field.key === 'storageCapacity'), true);
  });

  it('shows computer, tablet, phone, and clothes fields in a practical order', () => {
    assert.deepEqual(keysOf('electronics', 'computer'), [
      'cpu', 'ram', 'storageCapacity', 'gpu', 'screenSize', 'os',
      'brand', 'model', 'serialNo', 'purchaseDate', 'warrantyUntil', 'accessories',
    ]);
    assert.deepEqual(keysOf('electronics', 'tablet-watch').slice(0, 5), ['cpu', 'ram', 'storageCapacity', 'screenSize', 'os']);
    assert.equal(keysOf('electronics', 'tablet-watch').includes('gpu'), false);
    assert.deepEqual(keysOf('electronics', 'phone').slice(0, 5), ['storageCapacity', 'ram', 'cpu', 'color', 'carrier']);
    assert.deepEqual(keysOf('clothes', 'pants').slice(0, 4), ['size', 'color', 'fit', 'material']);
    assert.deepEqual(keysOf('clothes', 'shirt').slice(0, 3), ['size', 'color', 'material']);
    assert.equal(keysOf('clothes', 'shirt').includes('fit'), false);
    assert.equal(keysOf('clothes', '').includes('fit'), false);
    assert.deepEqual(keysOf('clothes', '').slice(0, 3), ['size', 'color', 'material']);
  });

  it('keeps subtype extras within a small useful set and skips empty grocery extras', () => {
    for (const [type, subtypes] of Object.entries(SUBTYPE_FIELD_KEYS)) {
      for (const [subtype, keys] of Object.entries(subtypes)) {
        assert.ok(keys.length <= 6, `${type}/${subtype} has ${keys.length} extra fields`);
      }
    }
    assert.deepEqual(SUBTYPE_FIELD_KEYS.groceries.produce, []);
    assert.deepEqual(keysOf('groceries', 'produce'), ['expiryDate', 'storage', 'openedDate', 'restockAt']);
    assert.deepEqual(keysOf('electronics', ''), ['brand', 'model', 'serialNo', 'purchaseDate', 'warrantyUntil', 'accessories']);
    assert.deepEqual(keysOf('documents', 'tax').slice(0, 2), ['issuer', 'taxYear']);
    assert.deepEqual(keysOf('household', 'bedding-towels').slice(0, 3), ['size', 'color', 'material']);
    assert.deepEqual(keysOf('tools', 'power-tools').slice(0, 2), ['powerSource', 'voltage']);
    assert.deepEqual(keysOf('tools', 'safety').slice(0, 2), ['size', 'expiryDate']);
  });

  it('adapts the size placeholder to the subtype', () => {
    assert.equal(sizePlaceholder('clothes', 'pants'), '32x30');
    assert.equal(sizePlaceholder('clothes', 'shoes'), 'US 9');
    assert.equal(sizePlaceholder('clothes', 'shirt'), 'M');
    assert.equal(detailTypeFields('clothes', 'pants').find((field) => field.key === 'size').placeholder, '32x30');
    assert.equal(detailTypeFields('clothes', 'shoes').find((field) => field.key === 'size').placeholder, 'US 9');
  });
});

describe('subtype field persistence', () => {
  it('stores applicable specs and omits empty keys that do not apply', () => {
    const computer = normalizeTypeFields('electronics', {
      subtype: 'computer',
      brand: 'Apple',
      cpu: ' M2 ',
      ram: '16 GB',
      storageCapacity: '512 GB',
      gpu: '',
      connection: '',
    });
    assert.equal(computer.cpu, 'M2');
    assert.equal(computer.ram, '16 GB');
    assert.equal(computer.storageCapacity, '512 GB');
    assert.equal(computer.gpu, undefined);
    assert.equal(computer.connection, undefined);
    assert.equal(computer.brand, 'Apple');
    assert.equal(computer.storage, undefined);

    const milk = normalizeTypeFields('groceries', { subtype: 'dairy-eggs', storage: 'fridge', cpu: 'nope' });
    assert.equal(milk.storage, 'fridge');
    assert.equal(milk.cpu, undefined);
  });

  it('keeps leftover specs that no longer apply to the current subtype', () => {
    const switched = normalizeTypeFields('electronics', {
      subtype: 'monitor-tv',
      brand: 'Dell',
      cpu: 'Intel i7',
      screenSize: '27 in',
    });
    assert.equal(switched.subtype, 'monitor-tv');
    assert.equal(switched.cpu, 'Intel i7');
    assert.equal(switched.screenSize, '27 in');
    assert.equal(fieldAppliesToSubtype('electronics', 'monitor-tv', 'cpu'), false);
    assert.deepEqual(
      leftoverSpecEntries('electronics', 'monitor-tv', switched).map((entry) => entry.key),
      ['cpu'],
    );

    const item = createItem(
      { type: 'electronics', name: 'Studio display', fields: switched },
      { id: 'e-mon' },
    );
    const renamed = updateItem(item, { name: 'Studio Display', fields: item.fields });
    assert.equal(renamed.fields.cpu, 'Intel i7');
    assert.equal(renamed.fields.screenSize, '27 in');
  });

  it('does not invent subtype fields for legacy items without a subtype', () => {
    const legacy = normalizeTypeFields('electronics', { brand: 'Sony', model: 'XM5' });
    assert.equal(legacy.subtype, '');
    assert.equal(legacy.brand, 'Sony');
    assert.equal(legacy.cpu, undefined);
    assert.equal(legacy.storageCapacity, undefined);

    const clothes = normalizeTypeFields('clothes', { size: 'M', color: 'navy' });
    assert.equal(clothes.size, 'M');
    assert.equal(clothes.color, 'navy');
    assert.equal(clothes.material, '');
    assert.equal(clothes.fit, undefined);
  });

  it('keeps specs when duplicating an item', () => {
    const laptop = createItem(
      {
        type: 'electronics',
        name: 'MacBook',
        fields: { subtype: 'computer', brand: 'Apple', cpu: 'M2', ram: '16 GB', storageCapacity: '512 GB', serialNo: 'SN-1' },
      },
      { id: 'e-laptop' },
    );
    const draft = duplicateDraft(laptop);
    assert.equal(draft.fields.cpu, 'M2');
    assert.equal(draft.fields.ram, '16 GB');
    assert.equal(draft.fields.storageCapacity, '512 GB');
    assert.equal(draft.fields.serialNo, '');
    assert.equal(draft.fields.subtype, 'computer');
  });
});

describe('subtype field search, cards, export, and history', () => {
  it('finds items by subtype spec values', () => {
    const laptop = createItem(
      { type: 'electronics', name: 'ThinkPad', fields: { subtype: 'computer', cpu: 'Ryzen 7', ram: '32 GB' } },
      { id: 'e-search' },
    );
    assert.equal(matchesSearch(laptop, 'ryzen'), true);
    assert.equal(matchesSearch(laptop, '32 GB'), true);
    assert.equal(matchesSearch(laptop, 'iphone'), false);

    const pants = createItem(
      { type: 'clothes', name: 'Jeans', fields: { subtype: 'pants', size: '32x30', fit: 'slim', color: 'indigo' } },
      { id: 'c-search' },
    );
    assert.equal(matchesSearch(pants, '32x30'), true);
    assert.equal(matchesSearch(pants, 'slim'), true);
  });

  it('shows a few key specs on cards and the full set in detail rows', () => {
    const laptop = {
      type: 'electronics',
      fields: { subtype: 'computer', cpu: 'M2', ram: '16 GB', storageCapacity: '512 GB', gpu: '10-core' },
    };
    assert.deepEqual(cardSpecBits(laptop), ['M2', '16 GB', '512 GB']);
    const phone = {
      type: 'electronics',
      fields: { subtype: 'phone', storageCapacity: '256 GB', color: 'black', carrier: 'Unlocked' },
    };
    assert.deepEqual(cardSpecBits(phone), ['256 GB', 'black']);
  });

  it('exports one CSV column per key and round-trips JSON specs', () => {
    const laptop = createItem(
      {
        type: 'electronics',
        name: 'MacBook',
        fields: { subtype: 'computer', cpu: 'M2', ram: '16 GB', storageCapacity: '512 GB' },
      },
      { id: 'e-csv', now: new Date('2026-12-01T00:00:00.000Z') },
    );
    const drive = createItem(
      {
        type: 'electronics',
        name: 'Backup SSD',
        fields: { subtype: 'storage', capacity: '2 TB', driveType: 'ssd' },
      },
      { id: 'e-ssd', now: new Date('2026-12-01T00:00:00.000Z') },
    );
    const columns = csvColumns();
    assert.equal(columns.filter((key) => key === 'cpu').length, 1);
    assert.equal(columns.filter((key) => key === 'storageCapacity').length, 1);
    assert.equal(columns.filter((key) => key === 'storage').length, 1);
    assert.equal(columns.includes('computerCpu'), false);

    const csv = serializeCsvExport([laptop, drive]);
    const [header, first, second] = csv.trim().split('\n');
    assert.match(header, /(?:^|,)cpu(?:,|$)/);
    assert.match(header, /(?:^|,)storageCapacity(?:,|$)/);
    assert.match(header, /(?:^|,)capacity(?:,|$)/);
    assert.match(first, /M2/);
    assert.match(first, /512 GB/);
    assert.match(second, /2 TB/);
    assert.match(second, /ssd/);

    const parsed = parseImportJson(serializeJsonExport([laptop, drive]));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items.find((item) => item.id === 'e-csv').fields.cpu, 'M2');
    assert.equal(parsed.items.find((item) => item.id === 'e-ssd').fields.capacity, '2 TB');
    assert.equal(parsed.items.find((item) => item.id === 'e-csv').fields.storage, undefined);
  });

  it('labels history changes with field names', () => {
    const before = createItem(
      { type: 'electronics', name: 'MacBook', fields: { subtype: 'computer', ram: '8 GB' } },
      { id: 'e-hist', now: new Date('2026-12-01T00:00:00.000Z') },
    );
    const after = updateItem(before, { fields: { ...before.fields, ram: '16 GB' } }, { now: new Date('2026-12-02T00:00:00.000Z') });
    const lines = changeLines(diffItem(before, after), { type: 'electronics' });
    assert.equal(lines.some((line) => line.text === 'RAM: 8 GB → 16 GB'), true);
  });
});

describe('safety expiry and subtype form wiring', () => {
  it('uses a safety item expiry date with the existing expiry status', () => {
    const helmet = createItem(
      { type: 'tools', name: 'Helmet', fields: { subtype: 'safety', size: 'M', expiryDate: '2026-12-01' } },
      { id: 't-safe' },
    );
    assert.equal(expiryStatus(helmet, new Date('2026-12-24T12:00:00')), 'expired');
    const drill = createItem(
      { type: 'tools', name: 'Drill', fields: { subtype: 'power-tools', warrantyUntil: '2028-01-01' } },
      { id: 't-drill' },
    );
    assert.equal(expiryStatus(drill, new Date('2026-12-24T12:00:00')), 'ok');
  });

  it('re-renders type fields when the subtype changes and keeps shared values', () => {
    const app = readFileSync(path.join(root, 'js/app.js'), 'utf8');
    assert.match(app, /function captureVisibleTypeFields\(/);
    assert.match(app, /subtypeChanged/);
    assert.match(app, /renderTypeFields\(nextType, state\.formFieldValues, nextSubtype\)/);
    assert.match(app, /detailTypeFields\(type, currentSubtype\)/);
    assert.match(app, /Previous specs kept:/);
    assert.match(app, /itemDetailFieldRows\(item\)/);
    const css = readFileSync(path.join(root, 'css/app.css'), 'utf8');
    assert.match(css, /\.type-fields \{\s*margin-top: 14px;\s*grid-template-columns: 1fr 1fr;/s);
  });
});
