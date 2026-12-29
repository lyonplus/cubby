import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  genericSubtypeLabel,
  isKnownSubtype,
  typePickerChoiceMatches,
  typePickerGroups,
} from '../js/schema.js';
import { duplicateDraft } from '../js/items.js';
import { createItem } from '../js/items.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('direct subtype picker', () => {
  it('lists clothes and documents subtypes as first-class choices', () => {
    const groups = typePickerGroups();
    assert.deepEqual(groups.map((group) => group.type), [
      'clothes',
      'documents',
      'electronics',
      'groceries',
      'household',
      'tools',
    ]);

    const clothes = groups.find((group) => group.type === 'clothes');
    assert.equal(clothes.grouped, true);
    assert.deepEqual(clothes.choices.map((choice) => choice.label), [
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
      'Clothes (other)',
    ]);
    assert.equal(clothes.choices.find((choice) => choice.label === 'Socks').subtype, 'socks');
    assert.equal(clothes.choices.at(-1).generic, true);
    assert.equal(clothes.choices.at(-1).subtype, '');

    const documents = groups.find((group) => group.type === 'documents');
    assert.equal(documents.choices[0].label, 'ID');
    assert.equal(documents.choices.at(-1).label, 'Documents (other)');

    const electronics = groups.find((group) => group.type === 'electronics');
    assert.equal(electronics.grouped, false);
    assert.deepEqual(electronics.choices, [
      { type: 'electronics', subtype: '', label: 'Electronics', generic: false },
    ]);
  });

  it('matches generic and known subtype choices without treating legacy values as generic', () => {
    const clothesOther = typePickerGroups()
      .find((group) => group.type === 'clothes')
      .choices.find((choice) => choice.generic);
    const socks = typePickerGroups()
      .find((group) => group.type === 'clothes')
      .choices.find((choice) => choice.subtype === 'socks');

    assert.equal(genericSubtypeLabel('clothes'), 'Clothes (other)');
    assert.equal(genericSubtypeLabel('documents'), 'Documents (other)');
    assert.equal(typePickerChoiceMatches(clothesOther, 'clothes', ''), true);
    assert.equal(typePickerChoiceMatches(clothesOther, 'clothes', 'parka'), false);
    assert.equal(typePickerChoiceMatches(socks, 'clothes', 'socks'), true);
    assert.equal(typePickerChoiceMatches(socks, 'clothes', ''), false);
    assert.equal(isKnownSubtype('clothes', 'socks'), true);
    assert.equal(isKnownSubtype('clothes', 'parka'), false);
    assert.equal(isKnownSubtype('clothes', ''), false);
  });

  it('keeps subtype when duplicating a clothes or documents item', () => {
    const socks = createItem(
      { type: 'clothes', name: 'Wool socks', fields: { subtype: 'socks', size: 'M' } },
      { id: 'c-socks' },
    );
    const socksDraft = duplicateDraft(socks);
    assert.equal(socksDraft.type, 'clothes');
    assert.equal(socksDraft.fields.subtype, 'socks');
    assert.equal(socksDraft.fields.size, 'M');

    const passport = createItem(
      { type: 'documents', name: 'Passport', fields: { subtype: 'id', docType: 'id', referenceNo: 'P-1' } },
      { id: 'd-pass' },
    );
    const passportDraft = duplicateDraft(passport);
    assert.equal(passportDraft.fields.subtype, 'id');
    assert.equal(passportDraft.fields.referenceNo, '');
  });
});

describe('subtype form, filter, and stats UI', () => {
  const html = read('index.html');
  const css = read('css/app.css');
  const app = read('js/app.js');
  const schema = read('js/schema.js');

  it('uses one grouped type picker instead of a base type plus subtype step', () => {
    assert.match(schema, /export const TYPE_SUBTYPES/);
    assert.match(schema, /export function typePickerGroups\(/);
    assert.match(app, /function typePickerControl\(/);
    assert.match(app, /id = 'type-picker'/);
    assert.match(app, /Clothes \(other\)|genericSubtypeLabel/);
    assert.match(app, /dataset\.subtype/);
    assert.match(app, /applyTypeChoice/);
    assert.match(app, /ensureLegacySubtypeChoice/);
    assert.match(css, /\.type-group\[open\] > summary\.type-group-title::after \{ content: none; \}/);
    assert.equal(app.includes("textContent = 'None'"), false);
    assert.equal(app.includes('id="filter-subtype"'), false);
    assert.match(css, /\.type-picker/);
    assert.match(css, /\.type-group/);
    assert.match(css, /\.chip-picker/);
    assert.match(css, /\.chip-pick\[aria-pressed="true"\]/);
    assert.match(css, /\.field-type-picker \{ grid-column: 1 \/ -1; \}/);
  });

  it('uses the same grouped subtype list in the Items type filter', () => {
    assert.match(html, /id="filter-type"/);
    assert.equal(html.includes('id="filter-subtype"'), false);
    assert.equal(html.includes('All subtypes'), false);
    assert.match(app, /function refreshTypeFilter\(/);
    assert.match(app, /function encodeTypeFilter\(/);
    assert.match(app, /optgroup/);
    assert.match(app, /All \$\{group\.label\.toLowerCase\(\)\}/);
    assert.match(app, /genericSubtypeLabel\(group\.type\)/);
  });

  it('jumps from a subtype stats breakdown to filtered items', () => {
    assert.match(app, /\{ type: group\.type, \[group\.filterKey\]: row\.key \}/);
  });
});
