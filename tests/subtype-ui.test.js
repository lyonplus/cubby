import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('subtype form, filter, and stats UI', () => {
  const html = read('index.html');
  const css = read('css/app.css');
  const app = read('js/app.js');
  const schema = read('js/schema.js');

  it('renders an optional chip picker for types that define subtypes', () => {
    assert.match(schema, /export const TYPE_SUBTYPES/);
    assert.match(schema, /picker: 'chips'/);
    assert.match(app, /field\.picker === 'chips'/);
    assert.match(app, /className = 'chip-picker'/);
    assert.match(app, /textContent = 'None'/);
    assert.match(app, /aria-pressed/);
    assert.match(app, /if \(option\.hint\) button\.title = option\.hint/);
    assert.match(css, /\.chip-picker/);
    assert.match(css, /\.chip-pick\[aria-pressed="true"\]/);
    assert.match(css, /\.field-chips \{ grid-column: 1 \/ -1; \}/);
  });

  it('shows a subtype filter when the type filter is a type with subtypes', () => {
    assert.match(html, /id="filter-subtype-wrap"/);
    assert.match(html, /id="filter-subtype"/);
    assert.match(html, /All subtypes/);
    assert.match(html, /sr-only">Subtype</);
    assert.match(app, /function refreshSubtypeFilter\(/);
    assert.match(app, /typeUsesSubtype\(type\)/);
    assert.match(app, /subtypesForType\(type\)/);
    assert.match(app, /filter-subtype'\]\.addEventListener\('change'/);
    assert.match(css, /#filter-subtype-wrap:not\(\[hidden\]\)/);
  });

  it('jumps from a subtype stats breakdown to filtered items', () => {
    assert.match(app, /\{ type: group\.type, \[group\.filterKey\]: row\.key \}/);
  });
});
