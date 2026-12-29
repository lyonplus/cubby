/** Data-driven item type registry for Cubby v1. */

export const ITEM_TYPES = ['clothes', 'documents', 'electronics', 'groceries', 'household', 'tools'];

/** Types where a unit of measure belongs next to quantity. */
export const UNIT_ITEM_TYPES = ['groceries', 'household', 'tools'];

/** Optional clothes subtypes, in picker order. Sweater covers hoodies; Accessories covers hats, gloves, scarves, belts, and ties. */
export const CLOTHES_SUBTYPES = [
  { value: 'coat', label: 'Coat', keywords: ['jacket', 'parka', 'overcoat', 'raincoat', 'windbreaker'] },
  { value: 'shirt', label: 'Shirt', keywords: ['tee', 't-shirt', 'tshirt', 'blouse', 'polo', 'top'] },
  { value: 'undershirt', label: 'Undershirt', keywords: ['undershirt', 'tank'] },
  { value: 'underwear', label: 'Underwear', keywords: ['briefs', 'boxers'] },
  { value: 'pants', label: 'Pants', keywords: ['jeans', 'trousers', 'leggings'] },
  { value: 'socks', label: 'Socks', keywords: ['sock'] },
  { value: 'shoes', label: 'Shoes', keywords: ['boots', 'sneakers', 'sandals'] },
  { value: 'sweater', label: 'Sweater', keywords: ['hoodie', 'jumper', 'cardigan', 'pullover'] },
  { value: 'shorts', label: 'Shorts' },
  { value: 'sleepwear', label: 'Sleepwear', keywords: ['pajamas', 'pyjamas', 'robe'] },
  { value: 'activewear', label: 'Activewear', keywords: ['gym', 'workout', 'athletic'] },
  { value: 'accessories', label: 'Accessories', keywords: ['hat', 'gloves', 'scarf', 'belt', 'tie', 'cap'] },
  { value: 'other', label: 'Other' },
];

/** Optional documents subtypes, in picker order. Hints describe typical Canadian household papers. */
export const DOCUMENTS_SUBTYPES = [
  { value: 'id', label: 'ID', hint: 'passport, driver\'s licence, PR card, citizenship card, health card, birth certificate', keywords: ['passport', 'licence', 'license', 'health card', 'birth certificate', 'citizenship'] },
  { value: 'tax', label: 'Tax', hint: 'T4s, NOAs, returns, receipts', keywords: ['t4', 'noa', 'return'] },
  { value: 'financial', label: 'Financial', hint: 'bank and investment statements, RRSP/TFSA records', keywords: ['bank', 'rrsp', 'tfsa', 'statement'] },
  { value: 'insurance', label: 'Insurance', hint: 'home, auto, life', keywords: ['policy'] },
  { value: 'property', label: 'Property', hint: 'deed, mortgage, lease, home warranty', keywords: ['deed', 'mortgage', 'lease'] },
  { value: 'vehicle', label: 'Vehicle', hint: 'ownership, registration, lease agreement', keywords: ['registration', 'ownership'] },
  { value: 'medical', label: 'Medical', hint: 'records, prescriptions, vaccination records', keywords: ['prescription', 'vaccine'] },
  { value: 'education', label: 'Education', hint: 'diplomas, transcripts, report cards', keywords: ['diploma', 'transcript'] },
  { value: 'employment', label: 'Employment', hint: 'offer letters, pay stubs, contracts, records of employment', keywords: ['pay stub', 'offer'] },
  { value: 'legal', label: 'Legal', hint: 'will, power of attorney, marriage certificate', keywords: ['will', 'poa'] },
  { value: 'receipts-warranties', label: 'Receipts / warranties', keywords: ['receipt', 'warranty'] },
  { value: 'manuals', label: 'Manuals', keywords: ['manual', 'guide'] },
  { value: 'utilities-bills', label: 'Utilities / bills', keywords: ['bill', 'hydro', 'utility'] },
  { value: 'other', label: 'Other' },
];

export const ELECTRONICS_SUBTYPES = [
  { value: 'phone', label: 'Phone', keywords: ['iphone', 'android', 'smartphone', 'mobile'] },
  { value: 'tablet-watch', label: 'Tablet / watch', keywords: ['tablet', 'ipad', 'watch', 'smartwatch'] },
  { value: 'computer', label: 'Computer', keywords: ['laptop', 'pc', 'desktop', 'notebook'] },
  { value: 'monitor-tv', label: 'Monitor / TV', keywords: ['monitor', 'tv', 'television', 'display'] },
  { value: 'peripherals', label: 'Peripherals', keywords: ['keyboard', 'mouse', 'webcam', 'printer'] },
  { value: 'audio', label: 'Audio', keywords: ['headphones', 'earbuds', 'speaker', 'headset'] },
  { value: 'camera', label: 'Camera', keywords: ['lens', 'gopro'] },
  { value: 'networking', label: 'Networking', keywords: ['router', 'modem', 'wifi', 'mesh'] },
  { value: 'cables-chargers', label: 'Cables / chargers', keywords: ['charger', 'cable', 'usb', 'adapter', 'power bank'] },
  { value: 'storage', label: 'Storage', keywords: ['ssd', 'hdd', 'usb drive', 'sd card', 'hard drive'] },
  { value: 'appliance', label: 'Appliance', keywords: ['vacuum', 'microwave', 'toaster'] },
  { value: 'other', label: 'Other' },
];

export const HOUSEHOLD_SUBTYPES = [
  { value: 'kitchen', label: 'Kitchen', keywords: ['cookware', 'utensil', 'dish'] },
  { value: 'bath', label: 'Bath', keywords: ['soap', 'shampoo', 'toothbrush'] },
  { value: 'cleaning', label: 'Cleaning', keywords: ['detergent', 'bleach', 'cleaner'] },
  { value: 'personal-care', label: 'Personal care', keywords: ['razor', 'lotion', 'deodorant'] },
  { value: 'paper-goods', label: 'Paper goods', keywords: ['toilet paper', 'tissue', 'paper towel'] },
  { value: 'bedding-towels', label: 'Bedding / towels', keywords: ['sheets', 'towel', 'blanket', 'pillow'] },
  { value: 'medicine-first-aid', label: 'Medicine / first aid', keywords: ['bandage', 'medicine', 'first aid'] },
  { value: 'stationery', label: 'Stationery', keywords: ['pen', 'pencil', 'notebook'] },
  { value: 'other', label: 'Other' },
];

export const GROCERIES_SUBTYPES = [
  { value: 'produce', label: 'Produce', keywords: ['fruit', 'vegetable', 'veg'] },
  { value: 'meat-seafood', label: 'Meat / seafood', keywords: ['meat', 'fish', 'chicken', 'beef'] },
  { value: 'dairy-eggs', label: 'Dairy / eggs', keywords: ['milk', 'cheese', 'yogurt', 'eggs', 'butter'] },
  { value: 'grains-noodles', label: 'Grains / noodles', keywords: ['rice', 'pasta', 'bread', 'oats', 'noodles'] },
  { value: 'canned-dry', label: 'Canned / dry goods', keywords: ['canned', 'beans', 'flour', 'dry'] },
  { value: 'snacks', label: 'Snacks', keywords: ['chips', 'cookies', 'crackers'] },
  { value: 'drinks', label: 'Drinks', keywords: ['juice', 'soda', 'coffee', 'tea', 'water'] },
  { value: 'condiments-spices', label: 'Condiments / spices', keywords: ['salt', 'spice', 'sauce', 'oil'] },
  { value: 'frozen', label: 'Frozen', keywords: ['ice cream', 'freezer'] },
  { value: 'other', label: 'Other' },
];

export const TOOLS_SUBTYPES = [
  { value: 'hand-tools', label: 'Hand tools', keywords: ['hammer', 'screwdriver', 'wrench', 'pliers'] },
  { value: 'power-tools', label: 'Power tools', keywords: ['drill', 'saw', 'sander'] },
  { value: 'measuring', label: 'Measuring', keywords: ['tape', 'level', 'square'] },
  { value: 'electrical', label: 'Electrical', keywords: ['wire', 'outlet', 'multimeter'] },
  { value: 'plumbing', label: 'Plumbing', keywords: ['pipe', 'faucet', 'plunger'] },
  { value: 'fasteners-hardware', label: 'Fasteners / hardware', keywords: ['screws', 'nails', 'bolts', 'hardware'] },
  { value: 'garden-outdoor', label: 'Garden / outdoor', keywords: ['shovel', 'hose', 'rake', 'garden'] },
  { value: 'safety', label: 'Safety', keywords: ['goggles', 'gloves', 'helmet'] },
  { value: 'other', label: 'Other' },
];

/**
 * Per-type optional subtype lists. Add a type here and attach subtypeField(type)
 * to that type's schema so the form, filter, stats, and export pick it up.
 */
export const TYPE_SUBTYPES = {
  clothes: CLOTHES_SUBTYPES,
  documents: DOCUMENTS_SUBTYPES,
  electronics: ELECTRONICS_SUBTYPES,
  groceries: GROCERIES_SUBTYPES,
  household: HOUSEHOLD_SUBTYPES,
  tools: TOOLS_SUBTYPES,
};

/** Retired overlapping fields kept in stored JSON so old backups and older clients still round-trip. */
export const RETIRED_FIELDS = {
  clothes: [{ key: 'category', label: 'Category', kind: 'text', retired: true }],
  documents: [{
    key: 'docType',
    label: 'Document type',
    kind: 'select',
    retired: true,
    allowLegacy: true,
    options: [
      { value: 'id', label: 'ID' },
      { value: 'tax', label: 'Tax' },
      { value: 'receipt', label: 'Receipt' },
      { value: 'warranty', label: 'Warranty' },
      { value: 'medical', label: 'Medical' },
      { value: 'manual', label: 'Manual' },
      { value: 'other', label: 'Other' },
    ],
  }],
  household: [{
    key: 'category',
    label: 'Category',
    kind: 'select',
    retired: true,
    allowLegacy: true,
    options: [
      { value: 'kitchen', label: 'Kitchen' },
      { value: 'bath', label: 'Bath' },
      { value: 'cleaning', label: 'Cleaning' },
      { value: 'stationery', label: 'Stationery' },
      { value: 'personal', label: 'Personal' },
      { value: 'other', label: 'Other' },
    ],
  }],
  tools: [{
    key: 'category',
    label: 'Category',
    kind: 'select',
    retired: true,
    allowLegacy: true,
    options: [
      { value: 'hand', label: 'Hand' },
      { value: 'power', label: 'Power' },
      { value: 'measuring', label: 'Measuring' },
      { value: 'hardware', label: 'Hardware' },
      { value: 'other', label: 'Other' },
    ],
  }],
};

const CLOTHES_LEGACY_MAP = {
  coat: 'coat',
  jacket: 'coat',
  parka: 'coat',
  overcoat: 'coat',
  raincoat: 'coat',
  windbreaker: 'coat',
  shirt: 'shirt',
  tee: 'shirt',
  't-shirt': 'shirt',
  tshirt: 'shirt',
  blouse: 'shirt',
  polo: 'shirt',
  undershirt: 'undershirt',
  underwear: 'underwear',
  pants: 'pants',
  jeans: 'pants',
  trousers: 'pants',
  socks: 'socks',
  sock: 'socks',
  shoes: 'shoes',
  shoe: 'shoes',
  boots: 'shoes',
  boot: 'shoes',
  sneakers: 'shoes',
  sweater: 'sweater',
  hoodie: 'sweater',
  jumper: 'sweater',
  cardigan: 'sweater',
  shorts: 'shorts',
  sleepwear: 'sleepwear',
  pajamas: 'sleepwear',
  pyjamas: 'sleepwear',
  activewear: 'activewear',
  accessories: 'accessories',
  hat: 'accessories',
  cap: 'accessories',
  gloves: 'accessories',
  scarf: 'accessories',
  belt: 'accessories',
  tie: 'accessories',
  other: 'other',
};

const DOCUMENTS_LEGACY_MAP = {
  id: 'id',
  tax: 'tax',
  receipt: 'receipts-warranties',
  warranty: 'receipts-warranties',
  medical: 'medical',
  manual: 'manuals',
};

const HOUSEHOLD_LEGACY_MAP = {
  kitchen: 'kitchen',
  bath: 'bath',
  cleaning: 'cleaning',
  stationery: 'stationery',
  personal: 'personal-care',
  other: 'other',
};

const TOOLS_LEGACY_MAP = {
  hand: 'hand-tools',
  power: 'power-tools',
  measuring: 'measuring',
  hardware: 'fasteners-hardware',
  other: 'other',
};

export function typeUsesSubtype(type) {
  return Array.isArray(TYPE_SUBTYPES[type]) && TYPE_SUBTYPES[type].length > 0;
}

export function subtypesForType(type) {
  return TYPE_SUBTYPES[type] || [];
}

export function retiredFieldsFor(type) {
  return RETIRED_FIELDS[type] || [];
}

export function retiredFieldKeys(type) {
  return retiredFieldsFor(type).map((field) => field.key);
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

/** Temporary edit/duplicate fallback for items with no subtype. */
export function unspecifiedSubtypeLabel(type) {
  const label = getTypeSchema(type)?.label || titleCase(type);
  return `${label} (unspecified)`;
}

export function isKnownSubtype(type, subtype) {
  const value = String(subtype || '').trim();
  if (!value) return false;
  return subtypesForType(type).some((option) => option.value === value);
}

function normalizeLegacyKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function storedSubtype(item) {
  return String(item?.fields?.subtype || '').trim();
}

export function legacyRetiredValue(item) {
  const type = item?.type;
  if (type === 'documents') return String(item?.fields?.docType || '').trim();
  if (type === 'clothes' || type === 'household' || type === 'tools') {
    return String(item?.fields?.category || '').trim();
  }
  return '';
}

export function mapLegacySubtype(type, rawValue) {
  const key = normalizeLegacyKey(rawValue);
  if (!key) return '';
  if (type === 'documents' && key === 'other') return '';
  if (isKnownSubtype(type, key)) return key;
  const hyphenated = key.replace(/\s+/g, '-');
  if (isKnownSubtype(type, hyphenated)) return hyphenated;

  if (type === 'clothes') return CLOTHES_LEGACY_MAP[key] || CLOTHES_LEGACY_MAP[hyphenated] || '';
  if (type === 'documents') {
    return DOCUMENTS_LEGACY_MAP[key] || '';
  }
  if (type === 'household') return HOUSEHOLD_LEGACY_MAP[key] || '';
  if (type === 'tools') return TOOLS_LEGACY_MAP[key] || '';
  return '';
}

/**
 * Display/search/filter subtype. A stored subtype always wins.
 * Otherwise a clearly mapped retired category/docType is used.
 * Documents `other` stays unspecified.
 */
export function effectiveSubtype(item) {
  const stored = storedSubtype(item);
  if (stored) return stored;
  return mapLegacySubtype(item?.type, legacyRetiredValue(item));
}

/** Unmapped leftover from a retired field, kept visible instead of discarded. */
export function unmappedLegacyLabel(item) {
  if (storedSubtype(item)) return '';
  const raw = legacyRetiredValue(item);
  if (!raw) return '';
  if (item?.type === 'documents' && normalizeLegacyKey(raw) === 'other') return '';
  if (mapLegacySubtype(item?.type, raw)) return '';
  return raw;
}

export function itemWithEffectiveSubtype(item) {
  if (!item) return item;
  const subtype = effectiveSubtype(item);
  if (String(item.fields?.subtype || '').trim() === subtype) return item;
  return { ...item, fields: { ...(item.fields || {}), subtype } };
}

export function selectedSubtypeLabel(type, subtype) {
  const group = getTypeSchema(type)?.label || titleCase(type);
  const current = String(subtype || '').trim();
  if (!current) return unspecifiedSubtypeLabel(type);
  const option = subtypesForType(type).find((entry) => entry.value === current);
  return `${group} · ${option?.label || current}`;
}

function subtypeSearchHaystack(choice) {
  const option = subtypesForType(choice.type).find((entry) => entry.value === choice.subtype);
  return [
    choice.label,
    choice.subtype,
    choice.type,
    getTypeSchema(choice.type)?.label,
    choice.hint,
    option?.hint,
    ...(option?.keywords || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function allSubtypeChoices() {
  return typePickerGroups().flatMap((group) =>
    group.choices.map((choice) => ({ ...choice, groupLabel: group.label })),
  );
}

export function searchSubtypeChoices(query, choices = allSubtypeChoices()) {
  const tokens = String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) return choices;
  return choices.filter((choice) => {
    const haystack = subtypeSearchHaystack(choice);
    return tokens.every((token) => haystack.includes(token));
  });
}

export function recentSubtypeChoices(items, { limit = 6 } = {}) {
  const live = (items || []).filter((item) => item && (item.deletedAt == null || item.deletedAt === ''));
  const sorted = [...live].sort((a, b) => {
    const updated = String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    if (updated !== 0) return updated;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
  const seen = new Set();
  const recents = [];
  for (const item of sorted) {
    if (!typeUsesSubtype(item.type)) continue;
    const subtype = effectiveSubtype(item);
    if (!isKnownSubtype(item.type, subtype)) continue;
    const key = `${item.type}::${subtype}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const option = subtypesForType(item.type).find((entry) => entry.value === subtype);
    recents.push({
      type: item.type,
      subtype,
      label: option?.label || subtype,
      groupLabel: getTypeSchema(item.type)?.label || titleCase(item.type),
      fallback: false,
    });
    if (recents.length >= limit) break;
  }
  return recents;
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
      ...retiredFieldsFor('clothes'),
    ],
  },
  documents: {
    id: 'documents',
    label: 'Documents',
    fields: [
      subtypeField('documents'),
      { key: 'holder', label: 'Holder', kind: 'text' },
      { key: 'issueDate', label: 'Issue date', kind: 'date' },
      { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
      { key: 'referenceNo', label: 'Reference no.', kind: 'text' },
      { key: 'hasDigitalCopy', label: 'Has digital copy', kind: 'boolean', default: false },
      ...retiredFieldsFor('documents'),
    ],
  },
  electronics: {
    id: 'electronics',
    label: 'Electronics',
    fields: [
      subtypeField('electronics'),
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
      subtypeField('groceries'),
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
      subtypeField('household'),
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'owner', label: 'Owner', kind: 'text' },
      { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
      { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, pack, box' },
      ...retiredFieldsFor('household'),
    ],
  },
  tools: {
    id: 'tools',
    label: 'Tools',
    fields: [
      subtypeField('tools'),
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'model', label: 'Model', kind: 'text' },
      { key: 'serialNo', label: 'Serial no.', kind: 'text' },
      { key: 'warrantyUntil', label: 'Warranty until', kind: 'date' },
      { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'pcs, set, pack' },
      ...retiredFieldsFor('tools'),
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
  return typeFields(type).filter((field) => field.key !== 'unit' && field.key !== 'subtype' && !field.retired);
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
      if (field.retired) continue;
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
  const derived = effectiveSubtype(item);
  if (derived) {
    values.push(derived);
    const label = optionLabel(item.type, 'subtype', derived);
    if (label) values.push(label);
  }
  const leftover = unmappedLegacyLabel(item);
  if (leftover) values.push(leftover);
  for (const field of typeFields(item?.type)) {
    if (field.retired) continue;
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
