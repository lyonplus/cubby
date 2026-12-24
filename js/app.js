import {
  BASE_FIELDS,
  ITEM_TYPES,
  TYPE_SCHEMAS,
  optionLabel,
  typeFields,
  validateItemInput,
} from './schema.js';
import {
  createItem,
  expiryStatus,
  isLive,
  isLowStock,
  liveItems,
  softDeleteItem,
  updateItem,
} from './items.js';
import { filterItems, sortItems, summarizeItems, uniqueLocations } from './query.js';
import { openDb, wrapIndexedDb } from './db.js';
import { applyImport, parseImportJson, serializeCsvExport, serializeJsonExport } from './io.js';
import { bindOnlineStatus, isStandalone, registerServiceWorker } from './pwa.js';

const state = {
  store: null,
  items: [],
  filters: { query: '', type: '', location: '', status: '' },
  editingId: null,
  pendingDeleteId: null,
};

const els = {};

function $(id) {
  return document.getElementById(id);
}

function cacheElements() {
  [
    'status-pill',
    'update-banner',
    'summary',
    'search',
    'filter-type',
    'filter-location',
    'filter-status',
    'item-list',
    'empty-state',
    'location-suggestions',
    'item-dialog',
    'item-form',
    'form-title',
    'form-errors',
    'type-fields',
    'delete-dialog',
    'delete-name',
    'io-dialog',
    'import-file',
    'toast',
    'btn-add',
    'btn-io',
  ].forEach((id) => {
    els[id] = $(id);
  });
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2800);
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
    for (const option of field.options || []) {
      const opt = document.createElement('option');
      opt.value = option.value;
      opt.textContent = option.label;
      input.append(opt);
    }
    input.value = value ?? '';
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

function renderTypeFields(type, values = {}) {
  els['type-fields'].replaceChildren();
  const schema = TYPE_SCHEMAS[type];
  if (!schema) return;
  const heading = document.createElement('h3');
  heading.className = 'type-fields-title';
  heading.textContent = `${schema.label} details`;
  els['type-fields'].append(heading);
  for (const field of schema.fields) {
    els['type-fields'].append(fieldControl(field, values[field.key]));
  }
}

function readForm() {
  const form = els['item-form'];
  const data = new FormData(form);
  const type = String(data.get('type') || '');
  const fields = {};
  for (const field of typeFields(type)) {
    if (field.kind === 'boolean') fields[field.key] = form.elements[field.key]?.checked || false;
    else fields[field.key] = data.get(field.key);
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
  form.elements.type.value = item?.type || 'clothes';
  form.elements.location.value = item?.location || '';
  form.elements.quantity.value = item?.quantity ?? 1;
  form.elements.notes.value = item?.notes || '';
  renderTypeFields(form.elements.type.value, item?.fields || {});
}

function showFormErrors(errors) {
  els['form-errors'].hidden = false;
  els['form-errors'].textContent = errors.map((e) => e.message).join(' ');
}

function openItemDialog(item = null) {
  state.editingId = item?.id || null;
  els['form-title'].textContent = item ? 'Edit item' : 'Add item';
  fillForm(item);
  refreshLocationSuggestions();
  els['item-dialog'].showModal();
  els['item-form'].elements.name.focus();
}

function closeItemDialog() {
  els['item-dialog'].close();
  state.editingId = null;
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
  select.value = locations.includes(current) ? current : '';
  state.filters.location = select.value;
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
  const qty = item.quantity ?? 1;
  const unit = item.type === 'groceries' && item.fields?.unit ? ` ${item.fields.unit}` : '';
  bits.push(`Qty ${qty}${unit}`);
  if (item.type === 'clothes') {
    if (item.fields?.category) bits.push(item.fields.category);
    if (item.fields?.size) bits.push(`Size ${item.fields.size}`);
    if (item.fields?.owner) bits.push(item.fields.owner);
  } else if (item.type === 'documents') {
    if (item.fields?.docType) bits.push(optionLabel(item.type, 'docType', item.fields.docType));
    if (item.fields?.holder) bits.push(item.fields.holder);
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
  } else if (item.type === 'electronics') {
    if (item.fields?.brand) bits.push(item.fields.brand);
    if (item.fields?.model) bits.push(item.fields.model);
    if (item.fields?.warrantyUntil) bits.push(`Warranty ${item.fields.warrantyUntil}`);
  } else if (item.type === 'groceries') {
    if (item.fields?.storage) bits.push(optionLabel(item.type, 'storage', item.fields.storage));
    if (item.fields?.expiryDate) bits.push(`Expires ${item.fields.expiryDate}`);
  }
  return bits.join(' · ');
}

function renderSummary() {
  const summary = summarizeItems(state.items);
  const typeBits = ITEM_TYPES.map((type) => `${summary.byType[type]} ${TYPE_SCHEMAS[type].label.toLowerCase()}`);
  els.summary.innerHTML = '';

  const total = document.createElement('div');
  total.className = 'summary-total';
  total.innerHTML = `<strong>${summary.total}</strong> item${summary.total === 1 ? '' : 's'}`;
  els.summary.append(total);

  const types = document.createElement('div');
  types.className = 'summary-types';
  types.textContent = typeBits.join(' · ');
  els.summary.append(types);

  const flags = document.createElement('div');
  flags.className = 'summary-flags';
  if (summary.expiringSoon) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flag flag-warn';
    btn.dataset.status = 'expiring';
    btn.textContent = `${summary.expiringSoon} expiring / expired`;
    flags.append(btn);
  }
  if (summary.lowStock) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flag flag-warn';
    btn.dataset.status = 'low-stock';
    btn.textContent = `${summary.lowStock} low stock`;
    flags.append(btn);
  }
  els.summary.append(flags);
}

function renderList() {
  const visible = sortItems(filterItems(state.items, state.filters));
  els['item-list'].replaceChildren();
  els['empty-state'].hidden = visible.length > 0;

  if (liveItems(state.items).length === 0) {
    els['empty-state'].querySelector('h2').textContent = 'Nothing stored yet';
    els['empty-state'].querySelector('p').textContent = 'Add clothes, documents, electronics, or groceries to start your home inventory.';
  } else if (visible.length === 0) {
    els['empty-state'].querySelector('h2').textContent = 'No matching items';
    els['empty-state'].querySelector('p').textContent = 'Try a different search or clear the filters.';
  }

  for (const item of visible) {
    const card = document.createElement('article');
    card.className = 'item-card';
    card.dataset.id = item.id;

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
      card.append(top, meta, chips, notes);
    } else {
      card.append(top, meta, chips);
    }

    const actions = document.createElement('div');
    actions.className = 'item-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn btn-ghost';
    edit.dataset.action = 'edit';
    edit.textContent = 'Edit';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-ghost btn-danger';
    del.dataset.action = 'delete';
    del.textContent = 'Delete';
    actions.append(edit, del);
    card.append(actions);
    els['item-list'].append(card);
  }
}

function render() {
  refreshLocationSuggestions();
  renderSummary();
  renderList();
}

async function reloadItems() {
  state.items = await state.store.getAllItems();
  render();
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
    if (state.editingId) {
      const existing = state.items.find((item) => item.id === state.editingId);
      const updated = updateItem(existing, check.value);
      await state.store.putItem(updated);
      toast('Item updated');
    } else {
      const created = createItem(check.value);
      await state.store.putItem(created);
      toast('Item added');
    }
    closeItemDialog();
    await reloadItems();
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
  await state.store.putItem(softDeleteItem(item));
  state.pendingDeleteId = null;
  toast('Item deleted');
  await reloadItems();
}

async function onImportFile(file) {
  const text = await file.text();
  const parsed = parseImportJson(text);
  if (!parsed.ok) {
    toast(parsed.error);
    return;
  }
  const result = await applyImport(state.store, parsed.items);
  const extra = parsed.rejected?.length ? ` ${parsed.rejected.length} invalid skipped.` : '';
  toast(`Imported: ${result.stats.inserted} new, ${result.stats.updated} updated, ${result.stats.kept} kept.${extra}`);
  els['io-dialog'].close();
  await reloadItems();
}

function bindEvents() {
  els['btn-add'].addEventListener('click', () => openItemDialog());
  els['btn-io'].addEventListener('click', () => els['io-dialog'].showModal());

  els.search.addEventListener('input', () => {
    state.filters.query = els.search.value;
    renderList();
  });
  els['filter-type'].addEventListener('change', () => {
    state.filters.type = els['filter-type'].value;
    renderList();
  });
  els['filter-location'].addEventListener('change', () => {
    state.filters.location = els['filter-location'].value;
    renderList();
  });
  els['filter-status'].addEventListener('change', () => {
    state.filters.status = els['filter-status'].value;
    renderList();
  });

  els.summary.addEventListener('click', (event) => {
    const button = event.target.closest('[data-status]');
    if (!button) return;
    state.filters.status = button.dataset.status;
    els['filter-status'].value = button.dataset.status;
    renderList();
  });

  els['item-list'].addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    const card = event.target.closest('.item-card');
    if (!button || !card) return;
    const item = state.items.find((entry) => entry.id === card.dataset.id && isLive(entry));
    if (!item) return;
    if (button.dataset.action === 'edit') openItemDialog(item);
    if (button.dataset.action === 'delete') askDelete(item);
  });

  els['item-form'].elements.type.addEventListener('change', () => {
    renderTypeFields(els['item-form'].elements.type.value, {});
  });
  els['item-form'].addEventListener('submit', saveForm);
  $('btn-cancel-form').addEventListener('click', closeItemDialog);
  $('btn-cancel-delete').addEventListener('click', () => {
    state.pendingDeleteId = null;
    els['delete-dialog'].close();
  });
  $('btn-confirm-delete').addEventListener('click', confirmDelete);
  $('btn-close-io').addEventListener('click', () => els['io-dialog'].close());

  $('btn-export-json').addEventListener('click', () => {
    downloadFile(`cubby-backup-${new Date().toISOString().slice(0, 10)}.json`, serializeJsonExport(state.items), 'application/json');
    toast('JSON backup downloaded');
  });
  $('btn-export-csv').addEventListener('click', () => {
    downloadFile(`cubby-inventory-${new Date().toISOString().slice(0, 10)}.csv`, serializeCsvExport(state.items), 'text/csv');
    toast('CSV export downloaded');
  });
  els['import-file'].addEventListener('change', async () => {
    const file = els['import-file'].files?.[0];
    els['import-file'].value = '';
    if (file) await onImportFile(file);
  });

  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
}

function buildBaseForm() {
  const host = $('base-fields');
  host.replaceChildren();
  for (const field of BASE_FIELDS) {
    host.append(fieldControl(field, field.key === 'quantity' ? 1 : field.key === 'type' ? 'clothes' : ''));
  }
}

async function boot() {
  cacheElements();
  document.documentElement.classList.toggle('standalone', isStandalone());
  bindOnlineStatus(els['status-pill']);
  buildBaseForm();
  bindEvents();
  renderTypeFields('clothes', {});

  try {
    const db = await openDb();
    state.store = wrapIndexedDb(db);
    await reloadItems();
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
