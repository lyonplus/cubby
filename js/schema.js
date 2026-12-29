/** Data-driven item type registry for Cubby v1. */

export const ITEM_TYPES = ['clothes', 'documents', 'electronics', 'groceries', 'household', 'tools'];

/** Types where a unit of measure belongs next to quantity. */
export const UNIT_ITEM_TYPES = ['groceries', 'household', 'tools'];

/** Optional clothes subtypes, in picker order. Sweater covers hoodies; Accessories covers hats, gloves, scarves, belts, and ties. */
export const CLOTHES_SUBTYPES = [
  { value: 'coat', label: 'Coat' },
  { value: 'shirt', label: 'Shirt' },
  { value: 'undershirt', label: 'Undershirt' },
  { value: 'underwear', label: 'Underwear' },
  { value: 'pants', label: 'Pants' },
  { value: 'socks', label: 'Socks' },
  { value: 'shoes', label: 'Shoes' },
  { value: 'sweater', label: 'Sweater' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'sleepwear', label: 'Sleepwear' },
  { value: 'activewear', label: 'Activewear' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'other', label: 'Other' },
];

/** Optional documents subtypes, in picker order. Hints describe typical Canadian household papers. */
export const DOCUMENTS_SUBTYPES = [
  { value: 'id', label: 'ID', hint: 'passport, driver\'s licence, PR card, citizenship card, health card, birth certificate' },
  { value: 'tax', label: 'Tax', hint: 'T4s, NOAs, returns, receipts' },
  { value: 'financial', label: 'Financial', hint: 'bank and investment statements, RRSP/TFSA records' },
  { value: 'insurance', label: 'Insurance', hint: 'home, auto, life' },
  { value: 'property', label: 'Property', hint: 'deed, mortgage, lease, home warranty' },
  { value: 'vehicle', label: 'Vehicle', hint: 'ownership, registration, lease agreement' },
  { value: 'medical', label: 'Medical', hint: 'records, prescriptions, vaccination records' },
  { value: 'education', label: 'Education', hint: 'diplomas, transcripts, report cards' },
  { value: 'employment', label: 'Employment', hint: 'offer letters, pay stubs, contracts, records of employment' },
  { value: 'legal', label: 'Legal', hint: 'will, power of attorney, marriage certificate' },
  { value: 'receipts-warranties', label: 'Receipts / warranties' },
  { value: 'manuals', label: 'Manuals' },
  { value: 'utilities-bills', label: 'Utilities / bills' },
  { value: 'other', label: 'Other' },
];

/**
 * Per-type optional subtype lists. Add a type here and attach subtypeField(type)
 * to that type's schema so the form, filter, stats, and export pick it up.
 */
export const TYPE_SUBTYPES = {
  clothes: CLOTHES_SUBTYPES,
  documents: DOCUMENTS_SUBTYPES,
};

export function typeUsesSubtype(type) {
  return Array.isArray(TYPE_SUBTYPES[type]) && TYPE_SUBTYPES[type].length > 0;
}

export function subtypesForType(type) {
  return TYPE_SUBTYPES[type] || [];
}

export function subtypeField(type) {
  return {
    key: 'subtype',
    label: 'Subtype',
    kind: 'select',
    picker: 'chips',
    allowLegacy: true,
    options: subtypesForType(type),
  };
}

/** Temporary edit/duplicate fallback for clothes or documents with no subtype. */
export function unspecifiedSubtypeLabel(type) {
  const label = getTypeSchema(type)?.label || titleCase(type);
  return `${label} (unspecified)`;
}

export function isKnownSubtype(type, subtype) {
  const value = String(subtype || '').trim();
  if (!value) return false;
  return subtypesForType(type).some((option) => option.value === value);
}

/**
 * Combined type/subtype choices for the New/Edit picker and Items filter.
 * Types with subtypes list those subtypes only. Types without subtypes
 * appear as a single choice.
 */
export function typePickerGroups() {
  return ITEM_TYPES.map((type) => {
    const schema = TYPE_SCHEMAS[type];
    if (!typeUsesSubtype(type)) {
      return {
        type,
        label: schema.label,
        grouped: false,
        choices: [{ type, subtype: '', label: schema.label, fallback: false }],
      };
    }
    return {
      type,
      label: schema.label,
      grouped: true,
      choices: subtypesForType(type).map((option) => ({
        type,
        subtype: option.value,
        label: option.label,
        hint: option.hint,
        fallback: false,
      })),
    };
  });
}

export function typePickerFallbackChoice(type, subtype) {
  if (!typeUsesSubtype(type)) return null;
  const current = String(subtype || '').trim();
  if (!current) {
    return { type, subtype: '', label: unspecifiedSubtypeLabel(type), fallback: true };
  }
  if (isKnownSubtype(type, current)) return null;
  return { type, subtype: current, label: current, fallback: true };
}

export function typePickerChoiceMatches(choice, type, subtype) {
  if (!choice || choice.type !== type) return false;
  if (!typeUsesSubtype(type)) return true;
  return choice.subtype === String(subtype || '').trim();
}

export const BASE_FIELDS = [
  { key: 'name', label: 'Name', kind: 'text', required: true, autocomplete: 'off' },
  { key: 'type', label: 'Type', kind: 'select', required: true, options: ITEM_TYPES.map((value) => ({ value, label: titleCase(value) })) },
  { key: 'location', label: 'Location', kind: 'text', list: 'location-suggestions', autocomplete: 'off' },
  { key: 'quantity', label: 'Quantity', kind: 'number', default: 1, min: 0, step: 'any' },
  { key: 'notes', label: 'Notes', kind: 'textarea' },
];

export const TYPE_SCHEMAS = {
  clothes: {
    id: 'clothes',
    label: 'Clothes',
    fields: [
      subtypeField('clothes'),
      { key: 'owner', label: 'Owner', kind: 'text' },
      { key: 'category', label: 'Category', kind: 'text', placeholder: 'jacket, shirt, pants, shoes' },
      {
        key: 'season',
        label: 'Season',
        kind: 'select',
        options: [
          { value: 'all-season', label: 'All season' },
          { value: 'summer', label: 'Summer' },
          { value: 'winter', label: 'Winter' },
          { value: 'spring-fall', label: 'Spring / fall' },
        ],
      },
      { key: 'size', label: 'Size', kind: 'text' },
      { key: 'color', label: 'Color', kind: 'text' },
      { key: 'brand', label: 'Brand', kind: 'text' },
    ],
  },
  documents: {
    id: 'documents',
    label: 'Documents',
    fields: [
      subtypeField('documents'),
      {
        key: 'docType',
        label: 'Document type',
        kind: 'select',
        options: [
          { value: 'id', label: 'ID' },
          { value: 'tax', label: 'Tax' },
          { value: 'receipt', label: 'Receipt' },
          { value: 'warranty', label: 'Warranty' },
          { value: 'medical', label: 'Medical' },
          { value: 'manual', label: 'Manual' },
          { value: 'other', label: 'Other' },
        ],
      },
      { key: 'holder', label: 'Holder', kind: 'text' },
      { key: 'issueDate', label: 'Issue date', kind: 'date' },
      { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
      { key: 'referenceNo', label: 'Reference no.', kind: 'text' },
      { key: 'hasDigitalCopy', label: 'Has digital copy', kind: 'boolean', default: false },
    ],
  },
  electronics: {
    id: 'electronics',
    label: 'Electronics',
    fields: [
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'model', label: 'Model', kind: 'text' },
      { key: 'serialNo', label: 'Serial no.', kind: 'text' },
      { key: 'purchaseDate', label: 'Purchase date', kind: 'date' },
      { key: 'warrantyUntil', label: 'Warranty until', kind: 'date' },
      { key: 'accessories', label: 'Accessories', kind: 'text' },
    ],
  },
  groceries: {
    id: 'groceries',
    label: 'Groceries',
    fields: [
      { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
      {
        key: 'storage',
        label: 'Storage',
        kind: 'select',
        options: [
          { value: 'pantry', label: 'Pantry' },
          { value: 'fridge', label: 'Fridge' },
          { value: 'freezer', label: 'Freezer' },
        ],
      },
      { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, pack, bottle' },
      { key: 'openedDate', label: 'Opened date', kind: 'date' },
      { key: 'restockAt', label: 'Restock at', kind: 'number', min: 0, step: 'any', optional: true },
    ],
  },
  household: {
    id: 'household',
    label: 'Household',
    fields: [
      {
        key: 'category',
        label: 'Category',
        kind: 'select',
        options: [
          { value: 'kitchen', label: 'Kitchen' },
          { value: 'bath', label: 'Bath' },
          { value: 'cleaning', label: 'Cleaning' },
          { value: 'stationery', label: 'Stationery' },
          { value: 'personal', label: 'Personal' },
          { value: 'other', label: 'Other' },
        ],
      },
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'owner', label: 'Owner', kind: 'text' },
      { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
      { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, pack, box' },
    ],
  },
  tools: {
    id: 'tools',
    label: 'Tools',
    fields: [
      {
        key: 'category',
        label: 'Category',
        kind: 'select',
        options: [
          { value: 'hand', label: 'Hand' },
          { value: 'power', label: 'Power' },
          { value: 'measuring', label: 'Measuring' },
          { value: 'hardware', label: 'Hardware' },
          { value: 'other', label: 'Other' },
        ],
      },
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'model', label: 'Model', kind: 'text' },
      { key: 'serialNo', label: 'Serial no.', kind: 'text' },
      { key: 'warrantyUntil', label: 'Warranty until', kind: 'date' },
      { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, set, pack' },
    ],
  },
};

export function titleCase(value) {
  if (!value) return '';
  return String(value)
    .split(/[-_\s]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getTypeSchema(type) {
  return TYPE_SCHEMAS[type] || null;
}

export function listTypeSchemas() {
  return ITEM_TYPES.map((id) => TYPE_SCHEMAS[id]);
}

export function typeFields(type) {
  return getTypeSchema(type)?.fields ?? [];
}

export function typeUsesUnit(type) {
  return UNIT_ITEM_TYPES.includes(type);
}

export function unitFieldFor(type) {
  if (!typeUsesUnit(type)) return null;
  return typeFields(type).find((field) => field.key === 'unit') || null;
}

/** Type-specific fields shown in the details section (unit is edited next to quantity; subtype is chosen in the type picker). */
export function detailTypeFields(type) {
  return typeFields(type).filter((field) => field.key !== 'unit' && field.key !== 'subtype');
}

export function formatQuantityLabel(item) {
  const qty = item?.quantity ?? 1;
  const unit = typeUsesUnit(item?.type) ? String(item?.fields?.unit || '').trim() : '';
  return unit ? `Qty ${qty} ${unit}` : `Qty ${qty}`;
}

export function isItemType(type) {
  return ITEM_TYPES.includes(type);
}

function trimString(value) {
  if (value == null) return '';
  return String(value).trim();
}

function parseNumber(value, fallback = null) {
  if (value === '' || value == null) return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(n) ? n : NaN;
}

function parseBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 'on' || value === '1' || value === 1) return true;
  if (value === 'false' || value === 'off' || value === '0' || value === 0 || value === '' || value == null) return false;
  return Boolean(value);
}

function isIsoDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function optionValues(field) {
  return (field.options || []).map((opt) => opt.value);
}

export function emptyFields(type) {
  const fields = {};
  for (const field of typeFields(type)) {
    if (field.kind === 'boolean') fields[field.key] = field.default ?? false;
    else if (field.kind === 'number') fields[field.key] = field.optional ? null : (field.default ?? null);
    else fields[field.key] = field.default ?? '';
  }
  return fields;
}

export function normalizeTypeFields(type, rawFields = {}) {
  const source = rawFields && typeof rawFields === 'object' ? rawFields : {};
  const fields = emptyFields(type);
  for (const field of typeFields(type)) {
    const raw = source[field.key];
    if (field.kind === 'boolean') {
      fields[field.key] = raw === undefined ? (field.default ?? false) : parseBoolean(raw);
    } else if (field.kind === 'number') {
      const parsed = parseNumber(raw, field.optional ? null : (field.default ?? null));
      fields[field.key] = parsed;
    } else if (field.kind === 'select') {
      const value = trimString(raw);
      fields[field.key] = value;
    } else {
      fields[field.key] = trimString(raw);
    }
  }
  return fields;
}

export function normalizeItemInput(input = {}) {
  const type = isItemType(input.type) ? input.type : trimString(input.type);
  const quantity = parseNumber(input.quantity, 1);
  return {
    type,
    name: trimString(input.name),
    location: trimString(input.location),
    quantity,
    notes: trimString(input.notes),
    fields: isItemType(type) ? normalizeTypeFields(type, input.fields) : {},
  };
}

export function validateItemInput(input = {}) {
  const errors = [];
  const normalized = normalizeItemInput(input);

  if (!normalized.name) errors.push({ field: 'name', message: 'Name is required.' });
  if (!isItemType(normalized.type)) errors.push({ field: 'type', message: 'Choose a valid item type.' });
  if (!Number.isFinite(normalized.quantity) || normalized.quantity < 0) {
    errors.push({ field: 'quantity', message: 'Quantity must be a number 0 or greater.' });
  }

  if (isItemType(normalized.type)) {
    for (const field of typeFields(normalized.type)) {
      const value = normalized.fields[field.key];
      if (field.kind === 'select' && value && !optionValues(field).includes(value) && !field.allowLegacy) {
        errors.push({ field: field.key, message: `${field.label} is not a valid option.` });
      }
      if (field.kind === 'date' && value && !isIsoDate(value)) {
        errors.push({ field: field.key, message: `${field.label} must be a valid date.` });
      }
      if (field.kind === 'number' && value != null && (!Number.isFinite(value) || (field.min != null && value < field.min))) {
        errors.push({ field: field.key, message: `${field.label} must be a number${field.min != null ? ` ${field.min} or greater` : ''}.` });
      }
    }
  }

  return { ok: errors.length === 0, errors, value: normalized };
}

export function optionLabel(type, key, value) {
  if (value == null || value === '') return '';
  const field = typeFields(type).find((entry) => entry.key === key);
  const option = field?.options?.find((entry) => entry.value === value);
  return option?.label || titleCase(value);
}

export function fieldValuesForSearch(item) {
  const values = [];
  const fields = item?.fields && typeof item.fields === 'object' ? item.fields : {};
  for (const field of typeFields(item?.type)) {
    const value = fields[field.key];
    if (value == null || value === '') continue;
    if (typeof value === 'boolean') {
      if (value) values.push(field.label, field.key, 'yes', 'true');
      continue;
    }
    values.push(String(value));
    if (field.kind === 'select') {
      const option = (field.options || []).find((opt) => opt.value === value);
      if (option) values.push(option.label);
    }
  }
  return values;
}
