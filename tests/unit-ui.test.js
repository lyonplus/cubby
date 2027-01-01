import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detailTypeFields, formatQuantityLabel, typeUsesUnit } from '../js/schema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('quantity and unit form placement', () => {
  const app = read('js/app.js');
  const css = read('css/app.css');

  it('renders the unit input in the quantity row and skips it in type details', () => {
    assert.match(app, /function quantityUnitRow\(/);
    assert.match(app, /function syncUnitField\(/);
    assert.match(app, /row\.id = 'qty-unit-row'/);
    assert.match(app, /unitWrap\.id = 'unit-field-wrap'/);
    assert.match(app, /if \(field\.key === 'quantity'\) \{\s*host\.append\(quantityUnitRow\(\)\);/s);
    assert.match(app, /for \(const field of detailTypeFields\(type, currentSubtype\)\)/);
    assert.equal(app.includes("els['type-fields'].append(fieldControl(field, values[field.key]))") && app.includes('schema.fields'), false);
    assert.match(app, /syncUnitField\(form\.elements\.type\.value, item\?\.fields\?\.unit \|\| ''\)/);
    assert.match(app, /syncUnitField\(nextType, ''\)/);
  });

  it('shows the inline unit input only for types that use units', () => {
    for (const type of ['groceries', 'household', 'tools']) {
      assert.equal(typeUsesUnit(type), true);
      assert.equal(detailTypeFields(type).some((field) => field.key === 'unit'), false);
    }
    for (const type of ['clothes', 'documents', 'electronics', 'furniture']) {
      assert.equal(typeUsesUnit(type), false);
    }
    assert.match(app, /wrap\.hidden = !usesUnit/);
    assert.match(app, /input\.disabled = !usesUnit/);
    assert.match(app, /row\?\.classList\.toggle\('has-unit', usesUnit\)/);
  });

  it('keeps quantity and unit side by side on mobile and desktop', () => {
    assert.match(css, /\.qty-unit-row\.has-unit\s*\{[^}]*grid-template-columns:\s*minmax\(5\.75rem,\s*0\.38fr\)\s+minmax\(0,\s*1fr\)/s);
    assert.match(css, /#base-fields\.has-unit \.qty-unit-row/);
    assert.match(css, /@media \(min-width: 720px\)/);
  });
});

describe('item card quantity and unit rendering', () => {
  const app = read('js/app.js');

  it('shows unit next to quantity on cards and the detail view', () => {
    assert.match(app, /bits\.push\(formatQuantityLabel\(item\)\)/);
    assert.match(app, /meta\.textContent = itemMeta\(item\)/);
    assert.match(app, /item-detail-meta'\)\.textContent = itemMeta\(item\)/);
    assert.equal(app.includes("item.fields?.unit ? ` ${item.fields.unit}`"), false);
  });

  it('does not repeat unit in the secondary type-specific card fields', () => {
    const metaFn = app.slice(app.indexOf('function itemMeta'), app.indexOf('function renderList'));
    assert.equal(metaFn.includes('fields?.unit'), false);
    assert.equal(metaFn.includes('fields.unit'), false);
    assert.match(metaFn, /formatQuantityLabel\(item\)/);
  });

  it('shows subtype on cards and the detail view for types that use subtypes', () => {
    const metaFn = app.slice(app.indexOf('function itemMeta'), app.indexOf('function renderList'));
    assert.match(metaFn, /typeUsesSubtype\(item\.type\)/);
    assert.match(metaFn, /effectiveSubtype\(item\)/);
    assert.match(metaFn, /optionLabel\(item\.type, 'subtype'/);
    assert.equal(metaFn.includes('fields?.category'), false);
    assert.equal(metaFn.includes('fields?.docType'), false);
    assert.match(app, /item-detail-meta'\)\.textContent = itemMeta\(item\)/);
  });

  it('formats card labels with quantity and unit together', () => {
    assert.equal(formatQuantityLabel({ type: 'household', quantity: 2, fields: { unit: 'rolls' } }), 'Qty 2 rolls');
    assert.equal(formatQuantityLabel({ type: 'household', quantity: 3, fields: { unit: 'tubes' } }), 'Qty 3 tubes');
    assert.equal(formatQuantityLabel({ type: 'tools', quantity: 1, fields: { unit: 'set' } }), 'Qty 1 set');
  });
});
