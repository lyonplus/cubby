import {
  BASE_FIELDS,
  ITEM_TYPES,
  TYPE_SCHEMAS,
  cardSpecBits,
  detailTypeFields,
  effectiveSubtype,
  formatQuantityLabel,
  itemDetailFieldRows,
  leftoverSpecEntries,
  optionLabel,
  recentSubtypeChoices,
  retiredFieldKeys,
  searchSubtypeChoices,
  selectedSubtypeLabel,
  storedSubtype,
  subtypesForType,
  typeFields,
  typePickerChoiceMatches,
  typePickerFallbackChoice,
  typePickerGroups,
  typeUsesSubtype,
  typeUsesUnit,
  unitFieldFor,
  unmappedLegacyLabel,
  validateItemInput,
} from './schema.js';
import {
  createItem,
  duplicateDraft,
  expiryStatus,
  isLive,
  isLowStock,
  liveItems,
  mostRecentLiveItem,
  softDeleteItem,
  uniqueFieldKeys,
  updateItem,
} from './items.js';
import {
  NO_LOCATION,
  emptyFilters,
  filterItems,
  filtersAreActive,
  hasBlankLocation,
  hasBlankSubtype,
  sortItems,
  uniqueLocations,
  uniqueSubtypes,
} from './query.js';
import { computeStats, statsSummaryText } from './stats.js';
import { openDb, wrapIndexedDb } from './db.js';
import { applyImport, parseImportJson, serializeCsvExport, serializeJsonExport } from './io.js';
import { bindOnlineStatus, isStandalone, registerServiceWorker } from './pwa.js';
import { createSyncController } from './sync.js';
import { currentUser, isAdmin, createUser, deleteUser, listUsers, resetUserPassword, updateUser } from './auth.js';
import {
  changeLines,
  createHistoryEntry,
  displayUserName,
  formatLocalDateTime,
  historyActorLabel,
  historyForItem,
} from './history.js';

const state = {
  store: null,
  items: [],
  history: [],
  directory: [],
  detailId: null,
  tab: 'items',
  filters: emptyFilters(),
  editingId: null,
  pendingDeleteId: null,
  pendingDeleteUserId: null,
  userDialogMode: 'add',
  editingUserId: null,
  lastSavedId: null,
  highlightId: null,
  sync: null,
  typePickerFallback: null,
  typePickerOpen: true,
  typePickerQuery: '',
  typePickerActiveIndex: 0,
  formRetiredFields: {},
  formFieldValues: {},
};

const els = {};

function $(id) {
  return document.getElementById(id);
}

function cacheElements() {
  [
    'status-pill',
    'sync-pill',
    'user-pill',
    'sync-dialog',
    'btn-sync-now',
    'btn-app-menu',
    'app-menu',
    'app-menu-backdrop',
    'desktop-nav',
    'update-banner',
    'search',
    'filter-type',
    'filter-location',
    'filter-status',
    'filter-summary',
    'btn-clear-filters',
    'item-list',
    'empty-state',
    'location-suggestions',
    'item-form',
    'form-title',
    'form-errors',
    'form-note',
    'type-fields',
    'edit-banner',
    'btn-dup-last',
    'btn-save',
    'btn-clear-form',
    'delete-dialog',
    'delete-name',
    'toast',
    'toast-text',
    'toast-view',
    'btn-add-empty',
    'view-new',
    'view-items',
    'view-stats',
    'view-users',
    'stat-grid',
    'stats-tables',
    'stats-msg',
    'stats-text-box',
    'stats-text',
    'stats-text-note',
    'tabbar',
  ].forEach((id) => {
    els[id] = $(id);
  });
}

function hideToast() {
  els.toast.hidden = true;
  clearTimeout(hideToast._timer);
}

function toast(message, { viewId = null } = {}) {
  els['toast-text'].textContent = message;
  els['toast-view'].hidden = !viewId;
  state.lastSavedId = viewId;
  els.toast.hidden = false;
  clearTimeout(hideToast._timer);
  hideToast._timer = setTimeout(hideToast, viewId ? 8000 : 2800);
}

function downloadFile(filename, contents, mime) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function fieldControl(field, value) {
  const id = `field-${field.key}`;
  const wrap = document.createElement('label');
  wrap.className = `field field-${field.kind}`;
  wrap.dataset.field = field.key;
  wrap.htmlFor = id;

  const caption = document.createElement('span');
  caption.className = 'field-label';
  caption.textContent = field.required ? `${field.label} *` : field.label;
  wrap.append(caption);

  let input;
  if (field.kind === 'textarea') {
    input = document.createElement('textarea');
    input.rows = 3;
    input.value = value ?? '';
  } else if (field.kind === 'select') {
    input = document.createElement('select');
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = '—';
    input.append(blank);
    const current = String(value ?? '').trim();
    for (const option of field.options || []) {
      const opt = document.createElement('option');
      opt.value = option.value;
      opt.textContent = option.label;
      input.append(opt);
    }
    if (current && ![...(field.options || [])].some((option) => option.value === current)) {
      const legacy = document.createElement('option');
      legacy.value = current;
      legacy.textContent = current;
      input.append(legacy);
    }
    input.value = current;
  } else if (field.kind === 'boolean') {
    wrap.classList.add('field-check');
    input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(value);
  } else {
    input = document.createElement('input');
    input.type = field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : 'text';
    if (field.min != null) input.min = String(field.min);
    if (field.step != null) input.step = String(field.step);
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.list) input.setAttribute('list', field.list);
    if (field.autocomplete) input.autocomplete = field.autocomplete;
    input.value = value ?? (field.kind === 'number' && field.default != null ? field.default : '');
  }

  input.id = id;
  input.name = field.key;
  if (field.required) input.required = true;
  wrap.append(input);
  return wrap;
}

function quantityUnitRow() {
  const row = document.createElement('div');
  row.className = 'qty-unit-row';
  row.id = 'qty-unit-row';
  const quantityField = BASE_FIELDS.find((field) => field.key === 'quantity');
  row.append(fieldControl(quantityField, quantityField.default ?? 1));
  const unitField = { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, pack, bottle' };
  const unitWrap = fieldControl(unitField, '');
  unitWrap.id = 'unit-field-wrap';
  unitWrap.hidden = true;
  row.append(unitWrap);
  return row;
}

function syncUnitField(type, value = '') {
  const usesUnit = typeUsesUnit(type);
  const row = document.getElementById('qty-unit-row');
  const wrap = document.getElementById('unit-field-wrap');
  const input = document.getElementById('field-unit');
  const base = document.getElementById('base-fields');
  row?.classList.toggle('has-unit', usesUnit);
  base?.classList.toggle('has-unit', usesUnit);
  if (wrap) wrap.hidden = !usesUnit;
  if (input) {
    input.disabled = !usesUnit;
    input.value = usesUnit ? (value ?? '') : '';
    const placeholder = unitFieldFor(type)?.placeholder;
    if (placeholder) input.placeholder = placeholder;
    else input.removeAttribute('placeholder');
  }
}

function typeChoiceButton(choice, { showGroup = false } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chip-pick';
  button.dataset.type = choice.type;
  button.dataset.subtype = choice.subtype ?? '';
  button.dataset.fallback = choice.fallback ? 'true' : 'false';
  button.textContent = showGroup && choice.groupLabel
    ? `${choice.groupLabel} · ${choice.label}`
    : choice.label;
  if (choice.hint) button.title = choice.hint;
  button.setAttribute('aria-pressed', 'false');
  return button;
}

function currentPickerChoice() {
  const form = els['item-form'];
  return {
    type: String(form?.elements?.type?.value || ''),
    subtype: String(form?.elements?.subtype?.value || '').trim(),
  };
}

function syncTypePickerPressed() {
  const { type, subtype } = currentPickerChoice();
  const picker = document.getElementById('type-picker');
  if (!picker) return;
  for (const button of picker.querySelectorAll('.chip-pick')) {
    const choice = {
      type: button.dataset.type,
      subtype: button.dataset.subtype || '',
      fallback: button.dataset.fallback === 'true',
    };
    button.setAttribute('aria-pressed', typePickerChoiceMatches(choice, type, subtype) ? 'true' : 'false');
  }
}

function syncTypePickerFallbackChip() {
  const picker = document.getElementById('type-picker');
  if (!picker) return;
  for (const button of picker.querySelectorAll('.chip-pick[data-fallback="true"]')) {
    button.remove();
  }
  const fallback = state.typePickerFallback;
  if (!fallback) return;
  const group = picker.querySelector(`.chip-picker[data-type="${CSS.escape(fallback.type)}"]`);
  if (!group) return;
  group.append(typeChoiceButton(fallback));
}

function rememberTypePickerFallback(item) {
  if (!item?.type) {
    state.typePickerFallback = null;
    return;
  }
  const stored = storedSubtype(item);
  if (stored) {
    state.typePickerFallback = typePickerFallbackChoice(item.type, stored);
    return;
  }
  const derived = effectiveSubtype(item);
  state.typePickerFallback = derived ? null : typePickerFallbackChoice(item.type, '');
}

function rememberRetiredFields(item) {
  const type = item?.type;
  const next = {};
  if (type) {
    for (const key of retiredFieldKeys(type)) {
      const value = item?.fields?.[key];
      if (value != null && String(value).trim() !== '') next[key] = value;
    }
  }
  state.formRetiredFields = next;
}

function formPickerSubtype(item) {
  if (!item?.type) return '';
  const stored = storedSubtype(item);
  if (stored) return stored;
  return effectiveSubtype(item);
}

function syncLegacyNote() {
  const note = document.getElementById('legacy-field-note');
  if (!note) return;
  const form = els['item-form'];
  const type = String(form?.elements?.type?.value || '');
  const leftover = unmappedLegacyLabel({ type, fields: { ...(state.formRetiredFields || {}), subtype: form?.elements?.subtype?.value || '' } });
  if (!leftover) {
    note.hidden = true;
    note.textContent = '';
    return;
  }
  note.hidden = false;
  note.textContent = `Previous value kept: ${leftover}`;
}

function renderTypePickerRecents() {
  const host = document.getElementById('type-picker-recents');
  if (!host) return;
  const recents = recentSubtypeChoices(state.items, { limit: 6 });
  host.replaceChildren();
  host.hidden = recents.length === 0;
  if (!recents.length) return;
  const label = document.createElement('p');
  label.className = 'type-picker-kicker';
  label.textContent = 'Recent';
  const chips = document.createElement('div');
  chips.className = 'chip-picker';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Recently used subtypes');
  for (const choice of recents) chips.append(typeChoiceButton(choice, { showGroup: true }));
  host.append(label, chips);
}

function renderTypePickerResults() {
  const host = document.getElementById('type-picker-results');
  const groups = document.getElementById('type-picker-groups');
  const recents = document.getElementById('type-picker-recents');
  if (!host) return;
  const query = String(state.typePickerQuery || '').trim();
  const searching = query.length > 0;
  host.hidden = !searching;
  if (groups) groups.hidden = searching;
  if (recents && searching) recents.hidden = true;
  else if (recents && !searching) recents.hidden = recents.childElementCount === 0;
  if (!searching) {
    host.replaceChildren();
    return;
  }
  const matches = searchSubtypeChoices(query);
  host.replaceChildren();
  host.setAttribute('role', 'listbox');
  host.setAttribute('aria-label', 'Matching subtypes');
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'form-note';
    empty.textContent = 'No matching subtypes.';
    host.append(empty);
    return;
  }
  matches.forEach((choice, index) => {
    const button = typeChoiceButton(choice, { showGroup: true });
    button.id = `type-picker-option-${index}`;
    button.setAttribute('role', 'option');
    if (index === state.typePickerActiveIndex) button.classList.add('is-active');
    host.append(button);
  });
}

function syncTypePickerChrome() {
  const picker = document.getElementById('type-picker');
  const selected = document.getElementById('type-picker-selected');
  const browse = document.getElementById('type-picker-browse');
  if (!picker || !selected || !browse) return;
  const { type, subtype } = currentPickerChoice();
  const hasPick = Boolean(type);
  const collapsed = hasPick && !state.typePickerOpen;
  selected.hidden = !collapsed;
  browse.hidden = collapsed;
  const label = selected.querySelector('[data-selected-label]');
  if (label) label.textContent = hasPick ? selectedSubtypeLabel(type, subtype) : '';
  const leftover = document.getElementById('legacy-field-note');
  if (collapsed && leftover && !leftover.hidden) selected.append(leftover);
  else if (!collapsed && leftover) browse.append(leftover);
  syncTypePickerFallbackChip();
  syncTypePickerPressed();
  if (!collapsed) {
    renderTypePickerRecents();
    renderTypePickerResults();
    syncTypePickerPressed();
  }
}

function setTypePicker(type, subtype = '', { open = null } = {}) {
  const form = els['item-form'];
  if (!form) return;
  const nextType = ITEM_TYPES.includes(type) ? type : '';
  const nextSubtype = typeUsesSubtype(nextType) ? String(subtype || '').trim() : '';
  if (form.elements.type) form.elements.type.value = nextType;
  if (form.elements.subtype) form.elements.subtype.value = nextSubtype;
  if (open == null) state.typePickerOpen = !nextType;
  else state.typePickerOpen = open;
  if (!state.typePickerOpen) {
    state.typePickerQuery = '';
    const search = document.getElementById('type-picker-search');
    if (search) search.value = '';
  }
  syncLegacyNote();
  syncTypePickerChrome();
}

function captureVisibleTypeFields() {
  const form = els['item-form'];
  if (!form) return;
  const type = String(form.elements.type?.value || '');
  const subtype = String(form.elements.subtype?.value || '').trim();
  const next = { ...(state.formFieldValues || {}) };
  for (const field of detailTypeFields(type, subtype)) {
    const el = form.elements[field.key];
    if (!el) continue;
    next[field.key] = field.kind === 'boolean' ? Boolean(el.checked) : el.value;
  }
  if (form.elements.unit && !form.elements.unit.disabled) next.unit = form.elements.unit.value;
  state.formFieldValues = next;
}

function applyTypeChoice(type, subtype) {
  const form = els['item-form'];
  if (!form) return;
  const previousType = String(form.elements.type?.value || '');
  const previousSubtype = String(form.elements.subtype?.value || '').trim();
  const nextType = ITEM_TYPES.includes(type) ? type : previousType;
  const nextSubtype = typeUsesSubtype(nextType) ? String(subtype || '').trim() : '';
  const typeChanged = nextType !== previousType;
  const subtypeChanged = nextSubtype !== previousSubtype;
  if (!typeChanged) captureVisibleTypeFields();
  setTypePicker(nextType, nextSubtype, { open: false });
  if (typeChanged) {
    state.formFieldValues = {};
    rememberRetiredFields({ type: nextType, fields: {} });
    renderTypeFields(nextType, {}, nextSubtype);
    syncUnitField(nextType, '');
    syncLegacyNote();
    syncTypePickerChrome();
  } else if (subtypeChanged) {
    renderTypeFields(nextType, state.formFieldValues, nextSubtype);
  }
}

function moveTypePickerActive(delta) {
  const matches = searchSubtypeChoices(state.typePickerQuery);
  if (!matches.length) return;
  const next = (state.typePickerActiveIndex + delta + matches.length) % matches.length;
  state.typePickerActiveIndex = next;
  renderTypePickerResults();
  document.getElementById(`type-picker-option-${next}`)?.scrollIntoView({ block: 'nearest' });
}

function typePickerControl() {
  const wrap = document.createElement('div');
  wrap.className = 'field field-type-picker';
  wrap.dataset.field = 'type';

  const caption = document.createElement('span');
  caption.className = 'field-label';
  caption.id = 'type-picker-label';
  caption.textContent = 'Type *';
  wrap.append(caption);

  const picker = document.createElement('div');
  picker.id = 'type-picker';
  picker.className = 'type-picker';
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-labelledby', 'type-picker-label');

  const selected = document.createElement('div');
  selected.id = 'type-picker-selected';
  selected.className = 'type-picker-selected';
  selected.hidden = true;
  const selectedLabel = document.createElement('span');
  selectedLabel.dataset.selectedLabel = 'true';
  selectedLabel.className = 'type-picker-selected-label';
  const change = document.createElement('button');
  change.type = 'button';
  change.className = 'btn btn-ghost';
  change.id = 'btn-change-type';
  change.textContent = 'Change';
  selected.append(selectedLabel, change);

  const browse = document.createElement('div');
  browse.id = 'type-picker-browse';
  browse.className = 'type-picker-browse';

  const searchWrap = document.createElement('label');
  searchWrap.className = 'type-picker-search-wrap';
  const searchCaption = document.createElement('span');
  searchCaption.className = 'sr-only';
  searchCaption.textContent = 'Search subtypes';
  const search = document.createElement('input');
  search.id = 'type-picker-search';
  search.type = 'search';
  search.placeholder = 'Search subtypes, e.g. socks, passport, charger';
  search.autocomplete = 'off';
  search.autocapitalize = 'off';
  search.spellcheck = false;
  search.setAttribute('aria-autocomplete', 'list');
  search.setAttribute('aria-controls', 'type-picker-results');
  searchWrap.append(searchCaption, search);

  const recents = document.createElement('div');
  recents.id = 'type-picker-recents';
  recents.className = 'type-picker-recents';
  recents.hidden = true;

  const results = document.createElement('div');
  results.id = 'type-picker-results';
  results.className = 'type-picker-results';
  results.hidden = true;

  const groupsHost = document.createElement('div');
  groupsHost.id = 'type-picker-groups';
  groupsHost.className = 'type-picker-groups';

  for (const group of typePickerGroups()) {
    const details = document.createElement('details');
    details.className = 'type-group';
    details.dataset.type = group.type;
    details.open = false;
    const summary = document.createElement('summary');
    summary.className = 'type-group-title';
    summary.textContent = group.label;
    const chips = document.createElement('div');
    chips.className = 'chip-picker';
    chips.dataset.type = group.type;
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', group.label);
    for (const choice of group.choices) chips.append(typeChoiceButton(choice));
    details.append(summary, chips);
    groupsHost.append(details);
  }

  const leftover = document.createElement('p');
  leftover.id = 'legacy-field-note';
  leftover.className = 'form-note';
  leftover.hidden = true;

  browse.append(searchWrap, recents, results, groupsHost, leftover);
  picker.append(selected, browse);

  picker.addEventListener('click', (event) => {
    const changeBtn = event.target.closest('#btn-change-type');
    if (changeBtn) {
      state.typePickerOpen = true;
      syncTypePickerChrome();
      document.getElementById('type-picker-search')?.focus();
      return;
    }
    const button = event.target.closest('.chip-pick');
    if (!button) return;
    applyTypeChoice(button.dataset.type, button.dataset.subtype || '');
  });

  search.addEventListener('input', () => {
    state.typePickerQuery = search.value;
    state.typePickerActiveIndex = 0;
    renderTypePickerResults();
    syncTypePickerPressed();
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveTypePickerActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveTypePickerActive(-1);
    } else if (event.key === 'Enter') {
      const matches = searchSubtypeChoices(state.typePickerQuery);
      const choice = matches[state.typePickerActiveIndex] || matches[0];
      if (!choice) return;
      event.preventDefault();
      applyTypeChoice(choice.type, choice.subtype);
    } else if (event.key === 'Escape') {
      if (!search.value) return;
      event.preventDefault();
      search.value = '';
      state.typePickerQuery = '';
      renderTypePickerResults();
      renderTypePickerRecents();
    }
  });

  const typeInput = document.createElement('input');
  typeInput.type = 'hidden';
  typeInput.id = 'field-type';
  typeInput.name = 'type';
  typeInput.value = '';
  typeInput.required = true;

  const subtypeInput = document.createElement('input');
  subtypeInput.type = 'hidden';
  subtypeInput.id = 'field-subtype';
  subtypeInput.name = 'subtype';
  subtypeInput.value = '';

  wrap.append(picker, typeInput, subtypeInput);
  return wrap;
}

function renderTypeFields(type, values = {}, subtype = '') {
  els['type-fields'].replaceChildren();
  const schema = TYPE_SCHEMAS[type];
  if (!schema) return;
  const heading = document.createElement('h3');
  heading.className = 'type-fields-title';
  heading.textContent = `${schema.label} details`;
  els['type-fields'].append(heading);
  const currentSubtype = String(subtype || els['item-form']?.elements?.subtype?.value || '').trim();
  const merged = { ...(state.formFieldValues || {}), ...(values || {}) };
  for (const field of detailTypeFields(type, currentSubtype)) {
    const control = fieldControl(field, merged[field.key]);
    control.classList.add(field.compact ? 'field-compact' : 'field-span');
    els['type-fields'].append(control);
  }
  const leftovers = leftoverSpecEntries(type, currentSubtype, merged);
  if (leftovers.length) {
    const note = document.createElement('p');
    note.className = 'form-note leftover-spec-note';
    note.textContent = `Previous specs kept: ${leftovers.map((entry) => `${entry.label} ${entry.value}`).join(', ')}`;
    els['type-fields'].append(note);
  }
}

function readForm() {
  const form = els['item-form'];
  const data = new FormData(form);
  const type = String(data.get('type') || '');
  captureVisibleTypeFields();
  const fields = { ...(state.formFieldValues || {}) };
  for (const field of typeFields(type)) {
    if (field.retired) {
      fields[field.key] = state.formRetiredFields?.[field.key] ?? '';
      continue;
    }
    if (field.key === 'subtype') {
      fields[field.key] = form.elements.subtype?.value ?? data.get('subtype') ?? '';
      continue;
    }
    if (field.key === 'unit') {
      fields[field.key] = data.get('unit');
      continue;
    }
    if (field.kind === 'boolean' && form.elements[field.key]) {
      fields[field.key] = form.elements[field.key].checked || false;
    } else if (form.elements[field.key] && fields[field.key] == null) {
      fields[field.key] = data.get(field.key);
    }
  }
  return {
    name: data.get('name'),
    type,
    location: data.get('location'),
    quantity: data.get('quantity'),
    notes: data.get('notes'),
    fields,
  };
}

function fillForm(item) {
  const form = els['item-form'];
  form.reset();
  els['form-errors'].hidden = true;
  els['form-errors'].textContent = '';
  form.elements.name.value = item?.name || '';
  form.elements.location.value = item?.location || '';
  form.elements.quantity.value = item?.quantity ?? 1;
  form.elements.notes.value = item?.notes || '';
  rememberRetiredFields(item);
  rememberTypePickerFallback(item);
  state.formFieldValues = { ...(item?.fields || {}) };
  const pickerSubtype = formPickerSubtype(item);
  setTypePicker(item?.type || '', pickerSubtype, { open: !item?.type });
  renderTypeFields(form.elements.type.value, item?.fields || {}, pickerSubtype);
  syncUnitField(form.elements.type.value, item?.fields?.unit || '');
}

function showFormErrors(errors) {
  els['form-errors'].hidden = false;
  els['form-errors'].textContent = errors.map((e) => e.message).join(' ');
  els['form-errors'].scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function setFormNote(message) {
  els['form-note'].hidden = !message;
  els['form-note'].textContent = message || '';
}

function formHasContent() {
  const data = readForm();
  if (String(data.name || '').trim()) return true;
  if (String(data.location || '').trim()) return true;
  if (String(data.notes || '').trim()) return true;
  if (String(data.quantity ?? '') !== '' && Number(data.quantity) !== 1) return true;
  if (String(data.type || '').trim()) return true;
  return Object.values(data.fields || {}).some((value) => value === true || (value != null && String(value).trim() !== ''));
}

function updateFormChrome() {
  const editing = Boolean(state.editingId);
  els['form-title'].textContent = editing ? 'Edit item' : 'New item';
  els['edit-banner'].hidden = !editing;
  els['btn-dup-last'].hidden = editing;
  els['btn-save'].textContent = 'Save item';
}

function startNewForm({ keepTab = false } = {}) {
  state.editingId = null;
  fillForm(null);
  setFormNote('');
  updateFormChrome();
  refreshLocationSuggestions();
  if (!keepTab) showTab('new');
  els['item-form'].elements.name.focus();
}

function openEditForm(item) {
  state.editingId = item.id;
  fillForm(item);
  setFormNote('');
  updateFormChrome();
  refreshLocationSuggestions();
  showTab('new');
  els['item-form'].elements.name.focus();
}

function uniqueFieldNote(draft) {
  const keys = draft?.clearedUniqueFields || [];
  if (!keys.length) return 'Copied as a new item. Saving creates a fresh record.';
  const labels = keys.map((key) => {
    if (key === 'serialNo') return 'serial number';
    if (key === 'referenceNo') return 'reference number';
    return key;
  });
  return `Copied as a new item. Cleared ${labels.join(' and ')} so the duplicate does not reuse a unique id.`;
}

function openDuplicateForm(item) {
  const draft = duplicateDraft(item);
  if (!draft) return;
  state.editingId = null;
  fillForm(draft);
  setFormNote(uniqueFieldNote(draft));
  updateFormChrome();
  refreshLocationSuggestions();
  showTab('new');
  const uniqueKey = uniqueFieldKeys(draft.type)[0];
  const focusEl = uniqueKey ? els['item-form'].elements[uniqueKey] : els['item-form'].elements.name;
  focusEl?.focus();
}

function duplicateLast() {
  const last = mostRecentLiveItem(state.items);
  if (!last) {
    setFormNote('No saved items to duplicate yet.');
    return;
  }
  openDuplicateForm(last);
}

function refreshLocationSuggestions() {
  const locations = uniqueLocations(state.items);
  els['location-suggestions'].replaceChildren(
    ...locations.map((location) => {
      const option = document.createElement('option');
      option.value = location;
      return option;
    }),
  );

  const select = els['filter-location'];
  const current = state.filters.location;
  select.replaceChildren();
  const all = document.createElement('option');
  all.value = '';
  all.textContent = 'All locations';
  select.append(all);
  for (const location of locations) {
    const option = document.createElement('option');
    option.value = location;
    option.textContent = location;
    select.append(option);
  }
  if (hasBlankLocation(state.items) || current === NO_LOCATION) {
    const blank = document.createElement('option');
    blank.value = NO_LOCATION;
    blank.textContent = '(No location)';
    select.append(blank);
  }
  const allowed = [...select.options].map((option) => option.value);
  select.value = allowed.includes(current) ? current : '';
  state.filters.location = select.value;
}

function extraFilterBits() {
  const bits = [];
  if (state.filters.owner) bits.push(`owner ${state.filters.owner === NO_LOCATION ? '(none)' : state.filters.owner}`);
  if (state.filters.season) bits.push(`season ${state.filters.season === NO_LOCATION ? '(none)' : optionLabel('clothes', 'season', state.filters.season) || state.filters.season}`);
  if (state.filters.storage) bits.push(`storage ${state.filters.storage === NO_LOCATION ? '(none)' : optionLabel('groceries', 'storage', state.filters.storage) || state.filters.storage}`);
  if (state.filters.brand) bits.push(`brand ${state.filters.brand === NO_LOCATION ? '(none)' : state.filters.brand}`);
  if (state.filters.digitalCopy === 'yes') bits.push('has digital copy');
  if (state.filters.digitalCopy === 'no') bits.push('no digital copy');
  return bits;
}

function encodeTypeFilter(type, subtype = '') {
  if (!type) return '';
  if (!subtype) return type;
  return `${type}::${subtype}`;
}

function decodeTypeFilter(value) {
  const raw = String(value || '');
  if (!raw) return { type: '', subtype: '' };
  const splitAt = raw.indexOf('::');
  if (splitAt === -1) return { type: raw, subtype: '' };
  return { type: raw.slice(0, splitAt), subtype: raw.slice(splitAt + 2) };
}

function refreshTypeFilter() {
  const select = els['filter-type'];
  const current = encodeTypeFilter(state.filters.type, state.filters.subtype);
  select.replaceChildren();

  const all = document.createElement('option');
  all.value = '';
  all.textContent = 'All types';
  select.append(all);

  for (const group of typePickerGroups()) {
    if (!group.grouped) {
      const option = document.createElement('option');
      option.value = group.type;
      option.textContent = group.label;
      select.append(option);
      continue;
    }

    const optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    const allOfType = document.createElement('option');
    allOfType.value = group.type;
    allOfType.textContent = `All ${group.label.toLowerCase()}`;
    optgroup.append(allOfType);

    for (const choice of group.choices) {
      if (choice.generic) continue;
      const option = document.createElement('option');
      option.value = encodeTypeFilter(choice.type, choice.subtype);
      option.textContent = choice.label;
      if (choice.hint) option.title = choice.hint;
      optgroup.append(option);
    }

    const known = new Set(subtypesForType(group.type).map((option) => option.value));
    const extras = uniqueSubtypes(state.items, group.type).filter((value) => !known.has(value));
    extras.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    for (const value of extras) {
      const option = document.createElement('option');
      option.value = encodeTypeFilter(group.type, value);
      option.textContent = value;
      optgroup.append(option);
    }

    if (hasBlankSubtype(state.items, group.type) || (state.filters.type === group.type && state.filters.subtype === NO_LOCATION)) {
      const blank = document.createElement('option');
      blank.value = encodeTypeFilter(group.type, NO_LOCATION);
      blank.textContent = 'Unspecified';
      optgroup.append(blank);
    }

    select.append(optgroup);
  }

  const allowed = [...select.querySelectorAll('option')].map((option) => option.value);
  select.value = allowed.includes(current) ? current : (allowed.includes(state.filters.type) ? state.filters.type : '');
  const decoded = decodeTypeFilter(select.value);
  state.filters.type = decoded.type;
  state.filters.subtype = decoded.subtype;
}

function syncFilterControls() {
  els.search.value = state.filters.query;
  els['filter-status'].value = state.filters.status;
  refreshLocationSuggestions();
  refreshTypeFilter();
  const active = filtersAreActive(state.filters);
  els['btn-clear-filters'].hidden = !active;
  const extras = extraFilterBits();
  els['filter-summary'].hidden = extras.length === 0;
  els['filter-summary'].textContent = extras.length ? `Also filtered by ${extras.join(', ')}.` : '';
}

function clearFilters() {
  state.filters = emptyFilters();
  syncFilterControls();
  renderList();
}

function statusChips(item) {
  const chips = [];
  const expiry = expiryStatus(item);
  if (expiry === 'expired') chips.push({ kind: 'danger', label: 'Expired' });
  if (expiry === 'expiring') chips.push({ kind: 'warn', label: 'Expiring soon' });
  if (isLowStock(item)) chips.push({ kind: 'warn', label: 'Low stock' });
  return chips;
}

function itemMeta(item) {
  const bits = [];
  if (item.location) bits.push(item.location);
  bits.push(formatQuantityLabel(item));
  if (typeUsesSubtype(item.type)) {
    const subtype = effectiveSubtype(item);
    if (subtype) bits.push(optionLabel(item.type, 'subtype', subtype) || subtype);
    const leftover = unmappedLegacyLabel(item);
    if (leftover) bits.push(leftover);
  }
  if (item.type === 'clothes') {
    bits.push(...cardSpecBits(item));
    if (item.fields?.owner) bits.push(item.fields.owner);
  } else if (item.type === 'documents') {
    if (item.fields?.holder) bits.push(item.fields.holder);
    bits.push(...cardSpecBits(item));
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
  } else if (item.type === 'electronics') {
    if (item.fields?.brand) bits.push(item.fields.brand);
    if (item.fields?.model) bits.push(item.fields.model);
    bits.push(...cardSpecBits(item));
    if (item.fields?.warrantyUntil) bits.push(`Warranty ${item.fields.warrantyUntil}`);
  } else if (item.type === 'groceries') {
    if (item.fields?.storage) bits.push(optionLabel(item.type, 'storage', item.fields.storage));
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
  } else if (item.type === 'household') {
    if (item.fields?.brand) bits.push(item.fields.brand);
    if (item.fields?.owner) bits.push(item.fields.owner);
    bits.push(...cardSpecBits(item));
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
  } else if (item.type === 'tools') {
    if (item.fields?.brand) bits.push(item.fields.brand);
    if (item.fields?.model) bits.push(item.fields.model);
    bits.push(...cardSpecBits(item));
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
    if (item.fields?.warrantyUntil) bits.push(`Warranty ${item.fields.warrantyUntil}`);
  } else if (item.type === 'furniture') {
    bits.push(...cardSpecBits(item));
    if (item.fields?.warrantyUntil) bits.push(`Warranty ${item.fields.warrantyUntil}`);
  }
  return bits.join(' · ');
}

function renderList() {
  const visible = sortItems(filterItems(state.items, state.filters));
  els['item-list'].replaceChildren();
  els['empty-state'].hidden = visible.length > 0;

  if (liveItems(state.items).length === 0) {
    els['empty-state'].querySelector('h2').textContent = 'Nothing stored yet';
    els['empty-state'].querySelector('p').textContent = 'Add an item and pick a subtype such as Socks, ID, Phone, or Produce to start your home inventory.';
    els['btn-add-empty'].hidden = false;
  } else if (visible.length === 0) {
    els['empty-state'].querySelector('h2').textContent = 'No matching items';
    els['empty-state'].querySelector('p').textContent = 'Try a different search or clear the filters.';
    els['btn-add-empty'].hidden = true;
  }

  for (const item of visible) {
    const card = document.createElement('article');
    card.className = 'item-card';
    if (state.highlightId === item.id) card.classList.add('highlight');
    card.dataset.id = item.id;
    card.tabIndex = 0;

    const top = document.createElement('div');
    top.className = 'item-top';
    const title = document.createElement('h2');
    title.textContent = item.name;
    const badge = document.createElement('span');
    badge.className = `type-badge type-${item.type}`;
    badge.textContent = TYPE_SCHEMAS[item.type]?.label || item.type;
    top.append(title, badge);

    const meta = document.createElement('p');
    meta.className = 'item-meta';
    meta.textContent = itemMeta(item);

    const people = document.createElement('p');
    people.className = 'item-people';
    people.textContent = peopleLine(item);

    const chips = document.createElement('div');
    chips.className = 'item-chips';
    for (const chip of statusChips(item)) {
      const span = document.createElement('span');
      span.className = `chip chip-${chip.kind}`;
      span.textContent = chip.label;
      chips.append(span);
    }

    if (item.notes) {
      const notes = document.createElement('p');
      notes.className = 'item-notes';
      notes.textContent = item.notes;
      card.append(top, meta, people, chips, notes);
    } else {
      card.append(top, meta, people, chips);
    }

    const actions = document.createElement('div');
    actions.className = 'item-actions';
    for (const [action, label, extraClass] of [
      ['edit', 'Edit', 'btn btn-ghost'],
      ['duplicate', 'Duplicate', 'btn btn-ghost'],
      ['delete', 'Delete', 'btn btn-ghost btn-danger'],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = extraClass;
      button.dataset.action = action;
      button.textContent = label;
      actions.append(button);
    }
    card.append(actions);
    els['item-list'].append(card);
  }

  if (state.highlightId) {
    const card = els['item-list'].querySelector(`[data-id="${CSS.escape(state.highlightId)}"]`);
    card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function statButton(label, value, jump) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'stat';
  button.dataset.jump = JSON.stringify(jump);
  const n = document.createElement('span');
  n.className = 'n';
  n.textContent = String(value);
  const l = document.createElement('span');
  l.className = 'l';
  l.textContent = label;
  button.append(n, l);
  return button;
}

function statsTable(title, rows, jumpForRow, { spanAll = false, quantity = true, collapse = false } = {}) {
  const wrap = document.createElement(collapse ? 'details' : 'div');
  if (spanAll) wrap.className = 'span-all';
  if (collapse) wrap.className = `${wrap.className} stats-collapse`.trim();
  const heading = document.createElement(collapse ? 'summary' : 'h3');
  heading.textContent = collapse ? `${title} (${rows.length})` : title;
  wrap.append(heading);

  const table = document.createElement('table');
  table.className = 'stats';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const label of quantity ? ['', 'Items', 'Units'] : ['', 'Count']) {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);

  const tbody = document.createElement('tbody');
  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = quantity ? 3 : 2;
    td.textContent = 'No data yet';
    tr.append(td);
    tbody.append(tr);
  } else {
    for (const row of rows) {
      const tr = document.createElement('tr');
      tr.className = 'tap';
      tr.dataset.jump = JSON.stringify(jumpForRow(row));
      const name = document.createElement('td');
      name.textContent = row.label;
      tr.append(name);
      const count = document.createElement('td');
      count.textContent = String(row.count);
      tr.append(count);
      if (quantity) {
        const qty = document.createElement('td');
        qty.textContent = String(row.quantity);
        tr.append(qty);
      }
      tbody.append(tr);
    }
  }
  table.append(tbody);
  wrap.append(table);
  return wrap;
}

function renderStats() {
  const stats = computeStats(state.items);
  els['stat-grid'].replaceChildren(
    statButton('Total items', stats.totalItems, {}),
    statButton('Total units', stats.totalUnits, {}),
    statButton('Expiring soon / Expired', stats.expiringOrExpired, { status: 'expiring' }),
    statButton('Low stock', stats.lowStock, { status: 'low-stock' }),
  );

  els['stats-tables'].replaceChildren(
    statsTable('By type', stats.byType, (row) => ({ type: row.key }), { spanAll: true }),
    statsTable('By location', stats.byLocation, (row) => ({ location: row.key }), { spanAll: true }),
    statsTable('By status', stats.byStatus, (row) => ({ status: row.key }), { spanAll: true }),
  );

  for (const group of stats.typeSpecific) {
    els['stats-tables'].append(
      statsTable(
        group.title,
        group.rows,
        (row) => ({ type: group.type, [group.filterKey]: row.key }),
        { quantity: group.filterKey !== 'digitalCopy', collapse: group.filterKey === 'subtype' },
      ),
    );
  }
}

function render() {
  syncFilterControls();
  renderList();
  renderStats();
}

function peopleLine(item) {
  const created = item.createdByName || displayUserName(item.createdBy, state.directory);
  const updated = item.updatedByName || displayUserName(item.updatedBy, state.directory);
  return `Added by ${created} · Last edited by ${updated}`;
}

async function reloadItems() {
  state.items = await state.store.getAllItems();
  state.history = state.store.getAllHistory ? await state.store.getAllHistory() : [];
  state.directory = (await state.store.getMeta('userDirectory', [])) || [];
  render();
  renderUserChrome();
  if (state.typePickerOpen) {
    renderTypePickerRecents();
    syncTypePickerPressed();
  }
}

function renderUserChrome() {
  const user = currentUser();
  const signedIn = Boolean(user);
  if (els['user-pill']) {
    els['user-pill'].hidden = !signedIn;
    els['user-pill'].textContent = signedIn ? (user.displayName || user.username) : '';
  }
  const summary = document.getElementById('menu-account-summary');
  if (summary) {
    summary.textContent = signedIn
      ? `${user.displayName || user.username} · ${user.role || 'member'}`
      : 'Not signed in';
  }
  const signIn = document.getElementById('btn-menu-sign-in');
  const signOut = document.getElementById('btn-menu-sign-out');
  const password = document.getElementById('btn-menu-password');
  const usersBtn = document.getElementById('btn-menu-users');
  if (signIn) signIn.hidden = signedIn;
  if (signOut) signOut.hidden = !signedIn;
  if (password) password.hidden = !signedIn;
  const admin = isAdmin(user);
  if (usersBtn) usersBtn.hidden = !admin;
  if (!admin && state.tab === 'users') showTab('stats');
}

function menuIsOpen() {
  return Boolean(els['app-menu'] && !els['app-menu'].hidden);
}

function menuFocusable() {
  if (!els['app-menu']) return [];
  return [...els['app-menu'].querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.hidden && !el.disabled && el.offsetParent !== null);
}

function openAppMenu() {
  if (!els['app-menu'] || !els['btn-app-menu']) return;
  els['app-menu'].hidden = false;
  if (els['app-menu-backdrop']) els['app-menu-backdrop'].hidden = false;
  els['btn-app-menu'].setAttribute('aria-expanded', 'true');
  document.body.classList.add('menu-open');
  const first = menuFocusable()[0] || els['app-menu'];
  first.focus?.();
}

function closeAppMenu({ restoreFocus = true } = {}) {
  if (!els['app-menu'] || !els['btn-app-menu']) return;
  const wasOpen = menuIsOpen();
  els['app-menu'].hidden = true;
  if (els['app-menu-backdrop']) els['app-menu-backdrop'].hidden = true;
  els['btn-app-menu'].setAttribute('aria-expanded', 'false');
  document.body.classList.remove('menu-open');
  if (restoreFocus && wasOpen) els['btn-app-menu'].focus();
}

function toggleAppMenu() {
  if (menuIsOpen()) closeAppMenu();
  else openAppMenu();
}

function setNavActive(name) {
  document.querySelectorAll('[data-tab]').forEach((button) => {
    const on = button.dataset.tab === name;
    button.classList.toggle('active', on);
    if (on) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function openItemDetail(item) {
  state.detailId = item.id;
  const dialog = document.getElementById('item-dialog');
  document.getElementById('item-detail-title').textContent = item.name;
  document.getElementById('item-detail-meta').textContent = itemMeta(item);
  document.getElementById('item-detail-people').textContent = peopleLine(item);
  const notes = document.getElementById('item-detail-notes');
  notes.hidden = !item.notes;
  notes.textContent = item.notes || '';
  const detailFields = document.getElementById('item-detail-fields');
  if (detailFields) {
    const rows = itemDetailFieldRows(item);
    detailFields.replaceChildren();
    detailFields.hidden = rows.length === 0;
    for (const row of rows) {
      const dt = document.createElement('dt');
      dt.textContent = row.label;
      const dd = document.createElement('dd');
      dd.textContent = row.value;
      detailFields.append(dt, dd);
    }
  }
  const host = document.getElementById('item-history');
  const entries = historyForItem(state.history, item.id);
  host.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'form-note';
    empty.textContent = 'No history recorded yet.';
    host.append(empty);
  } else {
    for (const entry of entries) {
      const row = document.createElement('article');
      row.className = 'history-entry';
      const head = document.createElement('strong');
      head.textContent = `${formatLocalDateTime(entry.at)} · ${historyActorLabel(entry, state.directory)} · ${entry.action}`;
      row.append(head);
      for (const line of changeLines(entry.changes, { type: item.type })) {
        const p = document.createElement('p');
        p.textContent = line.text;
        row.append(p);
      }
      host.append(row);
    }
  }
  dialog.showModal();
}

function showTab(name) {
  state.tab = name;
  hideToast();
  closeAppMenu({ restoreFocus: false });
  els['view-new'].hidden = name !== 'new';
  els['view-items'].hidden = name !== 'items';
  els['view-stats'].hidden = name !== 'stats';
  if (els['view-users']) els['view-users'].hidden = name !== 'users';
  setNavActive(name);
  if (name === 'stats') renderStats();
  if (name === 'items') renderList();
  if (name === 'users') renderUsers().catch((error) => toast(error.message || 'Could not load users.'));
  try {
    window.scrollTo(0, 0);
  } catch {
    /* ignore */
  }
}

function jumpToItems(partial = {}) {
  state.filters = { ...emptyFilters(), ...partial };
  state.highlightId = null;
  syncFilterControls();
  showTab('items');
  renderList();
}

function viewSavedItem(id) {
  hideToast();
  state.filters = emptyFilters();
  state.highlightId = id;
  syncFilterControls();
  showTab('items');
  renderList();
}

async function saveForm(event) {
  event.preventDefault();
  const input = readForm();
  const check = validateItemInput(input);
  if (!check.ok) {
    showFormErrors(check.errors);
    return;
  }
  try {
    let saved;
    const user = currentUser();
    if (state.editingId) {
      const existing = state.items.find((item) => item.id === state.editingId);
      saved = updateItem(existing, check.value, { user });
      await state.store.putItem(saved);
      await recordHistory({ before: existing, after: saved, user });
      toast('Item updated', { viewId: saved.id });
    } else {
      saved = createItem(check.value, { user });
      await state.store.putItem(saved);
      await recordHistory({ before: null, after: saved, user, action: 'create' });
      toast('Item saved', { viewId: saved.id });
    }
    state.editingId = null;
    fillForm(null);
    setFormNote('');
    updateFormChrome();
    await reloadItems();
    state.sync?.scheduleSync();
  } catch (error) {
    showFormErrors(error.errors || [{ message: error.message }]);
  }
}

function askDelete(item) {
  state.pendingDeleteId = item.id;
  els['delete-name'].textContent = item.name;
  els['delete-dialog'].showModal();
}

async function confirmDelete() {
  const item = state.items.find((entry) => entry.id === state.pendingDeleteId);
  els['delete-dialog'].close();
  if (!item) return;
  const deleted = softDeleteItem(item, { user: currentUser() });
  await state.store.putItem(deleted);
  await recordHistory({ before: item, after: deleted, user: currentUser(), action: 'delete' });
  state.pendingDeleteId = null;
  toast('Item deleted');
  await reloadItems();
  state.sync?.scheduleSync();
}

async function onImportFile(file) {
  const text = await file.text();
  const parsed = parseImportJson(text);
  if (!parsed.ok) {
    toast(parsed.error);
    return;
  }
  const result = await applyImport(state.store, parsed.items, parsed.history || []);
  const extra = parsed.rejected?.length ? ` ${parsed.rejected.length} invalid skipped.` : '';
  toast(`Imported: ${result.stats.inserted} new, ${result.stats.updated} updated, ${result.stats.kept} kept.${extra}`);
  closeAppMenu({ restoreFocus: false });
  await reloadItems();
  state.sync?.scheduleSync();
}

function exportJson() {
  downloadFile(
    `cubby-backup-${new Date().toISOString().slice(0, 10)}.json`,
    serializeJsonExport(state.items, { history: state.history }),
    'application/json',
  );
  toast('JSON backup downloaded');
}

function exportCsv() {
  downloadFile(
    `cubby-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
    serializeCsvExport(state.items, state.directory),
    'text/csv',
  );
  toast('CSV export downloaded');
}

async function recordHistory({ before, after, user, action }) {
  if (!state.store?.putHistory) return;
  const entry = createHistoryEntry({ before, after, user, action, now: new Date(after.updatedAt) });
  await state.store.putHistory(entry);
}

async function renderUsers() {
  const host = document.getElementById('user-list');
  const msg = document.getElementById('users-msg');
  if (!host) return;
  if (!isAdmin()) {
    host.replaceChildren();
    return;
  }
  const base = await state.sync?.resolveBase();
  if (!base) {
    if (msg) {
      msg.hidden = false;
      msg.textContent = 'Sign in to manage users.';
    }
    return;
  }
  try {
    const users = await listUsers(base);
    if (msg) msg.hidden = true;
    host.replaceChildren();
    const me = currentUser();
    for (const user of users) {
      const card = document.createElement('article');
      card.className = 'user-card';
      card.dataset.id = user.id;
      card.dataset.username = user.username;
      card.dataset.displayName = user.displayName || user.username;
      card.dataset.role = user.role;
      const title = document.createElement('h3');
      title.textContent = user.displayName || user.username;
      const meta = document.createElement('p');
      meta.textContent = `${user.username} · ${user.role}${me?.id === user.id ? ' · you' : ''}`;
      const actions = document.createElement('div');
      actions.className = 'user-actions';
      const buttons = [
        ['edit', 'Edit'],
        ['reset', 'Reset password'],
      ];
      if (me?.id !== user.id) buttons.push(['delete', 'Delete']);
      for (const [action, label] of buttons) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = action === 'delete' ? 'btn btn-ghost btn-danger' : 'btn btn-ghost';
        button.dataset.action = action;
        button.textContent = label;
        actions.append(button);
      }
      card.append(title, meta, actions);
      host.append(card);
    }
  } catch (error) {
    if (msg) {
      msg.hidden = false;
      msg.textContent = error.message || 'Could not load users.';
    }
  }
}

function showStatsTextBox(text, note) {
  els['stats-text'].value = text;
  els['stats-text-note'].textContent = note;
  els['stats-text-box'].hidden = false;
}

async function shareStats() {
  const stats = computeStats(state.items);
  if (!stats.totalItems) {
    els['stats-msg'].hidden = false;
    els['stats-msg'].textContent = 'Nothing to share yet.';
    return;
  }
  const text = statsSummaryText(stats);
  els['stats-msg'].hidden = true;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Cubby stats', text });
      els['stats-msg'].hidden = false;
      els['stats-msg'].textContent = 'Stats shared.';
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      els['stats-text-box'].hidden = true;
      els['stats-msg'].hidden = false;
      els['stats-msg'].textContent = 'Sharing is not available here, so the stats were copied.';
      return;
    }
  } catch {
    /* fall through to the textarea */
  }
  showStatsTextBox(text, "Couldn't copy automatically. Long-press or select the text below and copy it.");
}

function onPrimaryNavClick(event) {
  const button = event.target.closest('button[data-tab]');
  if (!button) return;
  if (button.dataset.tab === 'new' && !state.editingId && !formHasContent()) {
    fillForm(null);
    updateFormChrome();
  }
  showTab(button.dataset.tab);
}

function bindEvents() {
  els['btn-add-empty']?.addEventListener('click', () => startNewForm());
  els['btn-dup-last']?.addEventListener('click', duplicateLast);
  els['btn-clear-form']?.addEventListener('click', () => {
    if (state.editingId) {
      const existing = state.items.find((item) => item.id === state.editingId);
      fillForm(existing || null);
      setFormNote('');
      return;
    }
    fillForm(null);
    setFormNote('');
  });
  $('btn-cancel-edit')?.addEventListener('click', () => {
    startNewForm({ keepTab: true });
    showTab('items');
  });

  els.tabbar?.addEventListener('click', onPrimaryNavClick);
  els['desktop-nav']?.addEventListener('click', onPrimaryNavClick);

  els['btn-app-menu']?.addEventListener('click', toggleAppMenu);
  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeAppMenu());
  els['app-menu-backdrop']?.addEventListener('click', () => closeAppMenu());
  document.addEventListener('keydown', (event) => {
    if (!menuIsOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeAppMenu();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = menuFocusable();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  document.getElementById('btn-menu-sign-in')?.addEventListener('click', () => {
    closeAppMenu({ restoreFocus: false });
    state.sync?.openSettings();
  });
  document.getElementById('btn-menu-sign-out')?.addEventListener('click', () => {
    closeAppMenu({ restoreFocus: false });
    state.sync?.signOut();
  });
  document.getElementById('btn-menu-password')?.addEventListener('click', () => {
    closeAppMenu({ restoreFocus: false });
    document.getElementById('password-dialog')?.showModal();
  });
  document.getElementById('btn-menu-users')?.addEventListener('click', () => {
    showTab('users');
  });
  document.getElementById('btn-sync-settings')?.addEventListener('click', () => {
    closeAppMenu({ restoreFocus: false });
  });

  els.search?.addEventListener('input', () => {
    state.filters.query = els.search.value;
    syncFilterControls();
    renderList();
  });
  els['filter-type']?.addEventListener('change', () => {
    const decoded = decodeTypeFilter(els['filter-type'].value);
    state.filters.type = decoded.type;
    state.filters.subtype = decoded.subtype;
    syncFilterControls();
    renderList();
  });
  els['filter-location']?.addEventListener('change', () => {
    state.filters.location = els['filter-location'].value;
    syncFilterControls();
    renderList();
  });
  els['filter-status']?.addEventListener('change', () => {
    state.filters.status = els['filter-status'].value;
    syncFilterControls();
    renderList();
  });
  els['btn-clear-filters']?.addEventListener('click', clearFilters);

  els['item-list']?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    const card = event.target.closest('.item-card');
    if (!card) return;
    const item = state.items.find((entry) => entry.id === card.dataset.id && isLive(entry));
    if (!item) return;
    if (!button) {
      openItemDetail(item);
      return;
    }
    if (button.dataset.action === 'edit') openEditForm(item);
    if (button.dataset.action === 'duplicate') openDuplicateForm(item);
    if (button.dataset.action === 'delete') askDelete(item);
  });

  els['stat-grid']?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-jump]');
    if (!button) return;
    jumpToItems(JSON.parse(button.dataset.jump));
  });
  els['stats-tables']?.addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-jump]');
    if (!row) return;
    jumpToItems(JSON.parse(row.dataset.jump));
  });
  $('btn-share-stats')?.addEventListener('click', () => {
    shareStats().catch((error) => {
      els['stats-msg'].hidden = false;
      els['stats-msg'].textContent = error.message || 'Could not share stats.';
    });
  });
  $('btn-close-stats-text')?.addEventListener('click', () => {
    els['stats-text-box'].hidden = true;
  });

  els['item-form']?.addEventListener('submit', saveForm);
  $('btn-cancel-delete')?.addEventListener('click', () => {
    state.pendingDeleteId = null;
    els['delete-dialog']?.close();
  });
  $('btn-confirm-delete')?.addEventListener('click', confirmDelete);
  els['toast-view']?.addEventListener('click', () => {
    if (state.lastSavedId) viewSavedItem(state.lastSavedId);
  });
  $('toast-close')?.addEventListener('click', hideToast);

  document.querySelectorAll('[data-io="export-json"]').forEach((button) => {
    button.addEventListener('click', () => {
      exportJson();
      closeAppMenu({ restoreFocus: false });
    });
  });
  document.querySelectorAll('[data-io="export-csv"]').forEach((button) => {
    button.addEventListener('click', () => {
      exportCsv();
      closeAppMenu({ restoreFocus: false });
    });
  });
  document.querySelectorAll('.import-file').forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) await onImportFile(file);
    });
  });

  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  els['btn-sync-now']?.addEventListener('click', () => {
    closeAppMenu({ restoreFocus: false });
    state.sync?.onSyncNowClick();
  });
  document.getElementById('btn-close-item')?.addEventListener('click', () => document.getElementById('item-dialog')?.close());
  document.getElementById('btn-detail-edit')?.addEventListener('click', () => {
    const item = state.items.find((entry) => entry.id === state.detailId && isLive(entry));
    document.getElementById('item-dialog')?.close();
    if (item) openEditForm(item);
  });
  document.getElementById('btn-add-user')?.addEventListener('click', () => openUserDialog('add'));
  document.getElementById('btn-close-user')?.addEventListener('click', () => document.getElementById('user-dialog')?.close());
  document.getElementById('btn-save-user')?.addEventListener('click', saveUserDialog);
  document.getElementById('btn-cancel-delete-user')?.addEventListener('click', () => {
    state.pendingDeleteUserId = null;
    document.getElementById('delete-user-dialog')?.close();
  });
  document.getElementById('btn-confirm-delete-user')?.addEventListener('click', confirmDeleteUser);
  document.getElementById('user-list')?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    const card = event.target.closest('.user-card');
    if (!button || !card) return;
    if (button.dataset.action === 'edit') {
      openUserDialog('edit', card);
      return;
    }
    if (button.dataset.action === 'reset') {
      openUserDialog('reset', card);
      return;
    }
    if (button.dataset.action === 'delete') {
      askDeleteUser(card);
    }
  });
}

function setFieldHidden(id, hidden) {
  const field = document.getElementById(id);
  if (field) field.hidden = hidden;
}

function openUserDialog(mode, card) {
  state.userDialogMode = mode;
  state.editingUserId = card?.dataset.id || null;
  const title = document.getElementById('user-dialog-title');
  const username = document.getElementById('user-username');
  const display = document.getElementById('user-display');
  const password = document.getElementById('user-password');
  const confirm = document.getElementById('user-password-confirm');
  const role = document.getElementById('user-role');
  const save = document.getElementById('btn-save-user');
  const me = currentUser();
  const selfEdit = Boolean(card && me?.id === card.dataset.id);
  if (title) title.textContent = mode === 'edit' ? 'Edit user' : mode === 'reset' ? 'Reset password' : 'Add user';
  if (username) {
    username.value = card?.dataset.username || '';
    username.disabled = mode !== 'add';
  }
  if (display) display.value = card?.dataset.displayName || '';
  if (password) password.value = '';
  if (confirm) confirm.value = '';
  if (role) {
    role.value = card?.dataset.role || 'member';
    role.disabled = mode === 'edit' && selfEdit;
  }
  setFieldHidden('user-username-field', false);
  setFieldHidden('user-display-field', mode === 'reset');
  setFieldHidden('user-password-field', mode === 'edit');
  setFieldHidden('user-password-confirm-field', mode === 'edit');
  setFieldHidden('user-role-field', mode === 'reset');
  const usernameNote = document.getElementById('user-username-note');
  if (usernameNote) usernameNote.hidden = mode === 'add';
  const roleNote = document.getElementById('user-role-note');
  if (roleNote) roleNote.hidden = !(mode === 'edit' && selfEdit);
  if (save) save.textContent = mode === 'reset' ? 'Reset password' : 'Save user';
  const msg = document.getElementById('user-dialog-msg');
  if (msg) msg.hidden = true;
  document.getElementById('user-dialog')?.showModal();
}

async function saveUserDialog() {
  const msg = document.getElementById('user-dialog-msg');
  const base = await state.sync?.resolveBase();
  const mode = state.userDialogMode || 'add';
  const password = document.getElementById('user-password')?.value || '';
  const confirm = document.getElementById('user-password-confirm')?.value || '';
  try {
    if (mode !== 'edit' && password !== confirm) {
      throw new Error('Passwords do not match.');
    }
    if (mode === 'add') {
      await createUser(base, {
        username: document.getElementById('user-username').value,
        displayName: document.getElementById('user-display').value,
        password,
        role: document.getElementById('user-role').value,
      });
      toast('User added');
    } else if (mode === 'edit') {
      const payload = { displayName: document.getElementById('user-display').value };
      const role = document.getElementById('user-role');
      if (role && !role.disabled) payload.role = role.value;
      await updateUser(base, state.editingUserId, payload);
      toast('User updated');
    } else {
      await resetUserPassword(base, state.editingUserId, password);
      toast('Password reset. That user must sign in again.');
    }
    document.getElementById('user-dialog')?.close();
    await renderUsers();
  } catch (error) {
    if (msg) {
      msg.hidden = false;
      msg.textContent = error.message || 'Could not save user.';
    }
  }
}

function askDeleteUser(card) {
  state.pendingDeleteUserId = card.dataset.id;
  const name = document.getElementById('delete-user-name');
  if (name) name.textContent = card.dataset.displayName || card.dataset.username || 'This user';
  document.getElementById('delete-user-dialog')?.showModal();
}

async function confirmDeleteUser() {
  const id = state.pendingDeleteUserId;
  state.pendingDeleteUserId = null;
  document.getElementById('delete-user-dialog')?.close();
  if (!id) return;
  const base = await state.sync?.resolveBase();
  try {
    await deleteUser(base, id);
    toast('User deleted');
    await renderUsers();
  } catch (error) {
    toast(error.message || 'Could not delete user.');
  }
}

function buildBaseForm() {
  const host = $('base-fields');
  if (!host) return;
  host.replaceChildren();
  for (const field of BASE_FIELDS) {
    if (field.key === 'quantity') {
      host.append(quantityUnitRow());
      continue;
    }
    if (field.key === 'type') {
      host.append(typePickerControl());
      continue;
    }
    host.append(fieldControl(field, ''));
  }
}

async function boot() {
  cacheElements();
  document.documentElement.classList.toggle('standalone', isStandalone());
  bindOnlineStatus(els['status-pill']);
  buildBaseForm();
  bindEvents();
  if (els['item-form']) {
    fillForm(null);
    updateFormChrome();
  }
  showTab('items');

  try {
    const db = await openDb();
    state.store = wrapIndexedDb(db);
    await reloadItems();
    showTab(liveItems(state.items).length ? 'items' : 'new');
    state.sync = createSyncController({
      store: state.store,
      statusEl: els['sync-pill'],
      onItemsChanged: async () => {
        const hadLive = liveItems(state.items).length;
        await reloadItems();
        if (!hadLive && liveItems(state.items).length && state.tab === 'new' && !state.editingId && !formHasContent()) {
          showTab('items');
        }
      },
      onSessionChanged: () => {
        renderUserChrome();
        if (state.tab === 'users') renderUsers().catch(() => {});
      },
      toast,
    });
    state.sync.bindSettingsDialog(els['sync-dialog']);
    state.sync.bindPasswordDialog(document.getElementById('password-dialog'));
    state.sync.start();
    renderUserChrome();
  } catch (error) {
    toast('Could not open local storage.');
    console.error(error);
  }

  try {
    await registerServiceWorker({ banner: els['update-banner'] });
  } catch (error) {
    console.warn('Service worker registration failed', error);
  }
}

boot();
