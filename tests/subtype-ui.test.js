import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('clothes subtype form, filter, and stats UI', () => {
  const html = read('index.html');
  const css = read('css/app.css');
  const app = read('js/app.js');

  it('renders an optional chip picker for clothes subtype', () => {
    assert.match(app, /field\.picker === 'chips'/);
    assert.match(app, /className = 'chip-picker'/);
    assert.match(app, /textContent = 'None'/);
    assert.match(app, /aria-pressed/);
    assert.match(css, /\.chip-picker/);
    assert.match(css, /\.chip-pick\[aria-pressed="true"\]/);
    assert.match(css, /\.field-chips \{ grid-column: 1 \/ -1; \}/);
  });

  it('shows a clothes subtype filter when the clothes type filter is active', () => {
    assert.match(html, /id="filter-subtype-wrap"/);
    assert.match(html, /id="filter-subtype"/);
    assert.match(html, /All subtypes/);
    assert.match(app, /function refreshSubtypeFilter\(/);
    assert.match(app, /state\.filters\.type === 'clothes'/);
    assert.match(app, /filter-subtype'\]\.addEventListener\('change'/);
    assert.match(css, /#filter-subtype-wrap:not\(\[hidden\]\)/);
  });

  it('jumps from the clothes subtype stats breakdown to filtered items', () => {
    assert.match(app, /\{ type: group\.type, \[group\.filterKey\]: row\.key \}/);
  });
});
