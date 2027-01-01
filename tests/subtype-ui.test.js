import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isKnownSubtype,
  typePickerChoiceMatches,
  typePickerFallbackChoice,
  typePickerGroups,
  unspecifiedSubtypeLabel,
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
      'furniture',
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
    ]);
    assert.equal(clothes.choices.find((choice) => choice.label === 'Socks').subtype, 'socks');
    assert.equal(clothes.choices.some((choice) => choice.fallback), false);

    const documents = groups.find((group) => group.type === 'documents');
    assert.equal(documents.choices[0].label, 'ID');
    assert.equal(documents.choices.at(-1).label, 'Other');
    assert.equal(documents.choices.some((choice) => /unspecified|\(other\)/i.test(choice.label)), false);

    const electronics = groups.find((group) => group.type === 'electronics');
    assert.equal(electronics.grouped, true);
    assert.equal(electronics.choices.find((choice) => choice.label === 'Cables / chargers').subtype, 'cables-chargers');
    assert.equal(electronics.choices.at(-1).label, 'Other');

    const groceries = groups.find((group) => group.type === 'groceries');
    assert.equal(groceries.choices[0].label, 'Produce');
    const household = groups.find((group) => group.type === 'household');
    assert.equal(household.choices.find((choice) => choice.label === 'Personal care').subtype, 'personal-care');
    const tools = groups.find((group) => group.type === 'tools');
    assert.equal(tools.choices.find((choice) => choice.label === 'Hand tools').subtype, 'hand-tools');
    const furniture = groups.find((group) => group.type === 'furniture');
    assert.equal(furniture.grouped, true);
    assert.equal(furniture.choices.find((choice) => choice.label === 'Sofa / couch').subtype, 'sofa');
    assert.equal(furniture.choices.at(-1).label, 'Other');
  });

  it('offers a temporary fallback only for blank or unknown legacy subtypes', () => {
    const socks = typePickerGroups()
      .find((group) => group.type === 'clothes')
      .choices.find((choice) => choice.subtype === 'socks');

    assert.equal(unspecifiedSubtypeLabel('clothes'), 'Clothes (unspecified)');
    assert.equal(unspecifiedSubtypeLabel('documents'), 'Documents (unspecified)');
    assert.deepEqual(typePickerFallbackChoice('clothes', ''), {
      type: 'clothes',
      subtype: '',
      label: 'Clothes (unspecified)',
      fallback: true,
    });
    assert.equal(typePickerFallbackChoice('clothes', 'parka').label, 'parka');
    assert.equal(typePickerFallbackChoice('clothes', 'socks'), null);
    assert.equal(typePickerFallbackChoice('electronics', '').label, 'Electronics (unspecified)');
    assert.equal(typePickerChoiceMatches(typePickerFallbackChoice('clothes', ''), 'clothes', ''), true);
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

    const blank = createItem({ type: 'clothes', name: 'Old jacket' }, { id: 'c-blank' });
    const blankDraft = duplicateDraft(blank);
    assert.equal(blankDraft.fields.subtype, '');
    assert.equal(typePickerFallbackChoice(blankDraft.type, blankDraft.fields.subtype).label, 'Clothes (unspecified)');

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
    assert.match(app, /rememberTypePickerFallback/);
    assert.match(app, /typePickerFallbackChoice/);
    assert.match(app, /dataset\.subtype/);
    assert.match(app, /applyTypeChoice/);
    assert.match(app, /setTypePicker\(item\?\.type \|\| '', pickerSubtype/);
    assert.equal(app.includes('Clothes (other)'), false);
    assert.equal(app.includes('genericSubtypeLabel'), false);
    assert.match(app, /type-picker-search/);
    assert.match(app, /searchSubtypeChoices/);
    assert.match(app, /recentSubtypeChoices/);
    assert.match(app, /btn-change-type/);
    assert.match(app, /selectedSubtypeLabel/);
    assert.match(css, /\.type-picker-selected/);
    assert.match(css, /\.stats-collapse/);
    assert.equal(css.includes('pointer-events: none'), false);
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
    assert.match(app, /textContent = 'Unspecified'/);
    assert.match(app, /hasBlankSubtype\(state\.items, group\.type\)/);
    assert.equal(app.includes('genericSubtypeLabel'), false);
  });

  it('jumps from a subtype stats breakdown to filtered items', () => {
    assert.match(app, /\{ type: group\.type, \[group\.filterKey\]: row\.key \}/);
  });
});
