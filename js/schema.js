/** Data-driven item type registry for Cubby v1. */

export const ITEM_TYPES = ['clothes', 'documents', 'electronics', 'groceries', 'household', 'tools', 'furniture'];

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

export const FURNITURE_SUBTYPES = [
  { value: 'sofa', label: 'Sofa / couch', keywords: ['couch', 'loveseat', 'sectional', 'futon', 'settee', 'ottoman'] },
  { value: 'chair', label: 'Chair', keywords: ['armchair', 'stool', 'recliner', 'dining chair', 'office chair'] },
  { value: 'table', label: 'Table', keywords: ['dining table', 'coffee table', 'side table', 'end table'] },
  { value: 'desk', label: 'Desk', keywords: ['writing desk', 'workstation', 'computer desk'] },
  { value: 'bed-frame', label: 'Bed frame', keywords: ['bed', 'headboard', 'platform bed'] },
  { value: 'mattress', label: 'Mattress', keywords: ['futon', 'mattress topper'] },
  { value: 'dresser', label: 'Dresser / drawers', keywords: ['drawers', 'chest of drawers', 'bureau', 'chest'] },
  { value: 'nightstand', label: 'Nightstand', keywords: ['bedside', 'bedside table'] },
  { value: 'wardrobe', label: 'Wardrobe / closet', keywords: ['wardrobe', 'armoire', 'closet', 'cupboard'] },
  { value: 'bookcase', label: 'Bookcase / shelf', keywords: ['bookshelf', 'shelf', 'shelving', 'bookcase'] },
  { value: 'cabinet', label: 'Cabinet / storage', keywords: ['storage', 'cupboard', 'sideboard', 'hutch'] },
  { value: 'tv-stand', label: 'TV stand / media', keywords: ['media', 'entertainment center', 'console', 'tv'] },
  { value: 'outdoor', label: 'Outdoor / patio', keywords: ['patio', 'garden furniture', 'outdoor chair', 'deck'] },
  { value: 'lamp', label: 'Lamp / lighting', keywords: ['lamp', 'lighting', 'light', 'floor lamp', 'desk lamp'] },
  { value: 'rug', label: 'Rug', keywords: ['carpet', 'mat', 'runner'] },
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
  furniture: FURNITURE_SUBTYPES,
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
      { key: 'size', label: 'Size', kind: 'text', compact: true },
      { key: 'color', label: 'Color', kind: 'text', compact: true },
      { key: 'material', label: 'Material', kind: 'text', placeholder: 'e.g. cotton, wool' },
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
  furniture: {
    id: 'furniture',
    label: 'Furniture',
    fields: [
      subtypeField('furniture'),
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'model', label: 'Model', kind: 'text' },
      { key: 'color', label: 'Color', kind: 'text', compact: true },
      { key: 'material', label: 'Material', kind: 'text', placeholder: 'e.g. oak, linen, leather' },
      { key: 'dimensions', label: 'Dimensions', kind: 'text', placeholder: 'W 80 x D 35 x H 180 cm' },
      { key: 'purchaseDate', label: 'Purchase date', kind: 'date' },
      { key: 'warrantyUntil', label: 'Warranty until', kind: 'date' },
    ],
  },
};

/**
 * Optional spec fields defined once and reused across subtypes.
 * Groceries keep `storage` (pantry / fridge / freezer); electronics capacity
 * uses `storageCapacity` so the two keys never collide.
 */
export const SPEC_FIELDS = {
  cpu: { key: 'cpu', label: 'CPU', kind: 'text', placeholder: 'e.g. Apple M2, Intel i7', compact: true },
  ram: { key: 'ram', label: 'RAM', kind: 'text', placeholder: 'e.g. 16 GB', compact: true },
  storageCapacity: { key: 'storageCapacity', label: 'Storage', kind: 'text', placeholder: 'e.g. 512 GB', compact: true },
  gpu: { key: 'gpu', label: 'GPU', kind: 'text', placeholder: 'e.g. RTX 4060', compact: true },
  screenSize: { key: 'screenSize', label: 'Screen size', kind: 'text', placeholder: 'e.g. 14 in', compact: true },
  os: { key: 'os', label: 'OS', kind: 'text', placeholder: 'e.g. macOS, Windows 11', compact: true },
  color: { key: 'color', label: 'Color', kind: 'text', compact: true },
  carrier: { key: 'carrier', label: 'Carrier / unlocked', kind: 'text', placeholder: 'e.g. Unlocked, Rogers' },
  resolution: { key: 'resolution', label: 'Resolution', kind: 'text', placeholder: 'e.g. 4K, 24 MP', compact: true },
  refreshRate: { key: 'refreshRate', label: 'Refresh rate', kind: 'text', placeholder: 'e.g. 144 Hz', compact: true },
  inputs: { key: 'inputs', label: 'Inputs', kind: 'text', placeholder: 'e.g. HDMI, USB-C' },
  connection: {
    key: 'connection',
    label: 'Connection',
    kind: 'select',
    options: [
      { value: 'wired', label: 'Wired' },
      { value: 'bluetooth', label: 'Bluetooth' },
      { value: 'wireless', label: 'Wireless' },
    ],
  },
  wifiStandard: { key: 'wifiStandard', label: 'Wi-Fi standard', kind: 'text', placeholder: 'e.g. Wi-Fi 6', compact: true },
  speed: { key: 'speed', label: 'Speed', kind: 'text', placeholder: 'e.g. 1 Gbps', compact: true },
  ports: { key: 'ports', label: 'Ports', kind: 'text', placeholder: 'e.g. 4 LAN', compact: true },
  connector: { key: 'connector', label: 'Connector', kind: 'text', placeholder: 'e.g. USB-C, Lightning' },
  wattage: { key: 'wattage', label: 'Wattage', kind: 'text', placeholder: 'e.g. 65 W', compact: true },
  length: { key: 'length', label: 'Length', kind: 'text', placeholder: 'e.g. 2 m', compact: true },
  capacity: { key: 'capacity', label: 'Capacity', kind: 'text', placeholder: 'e.g. 1 TB, 1.5 L', compact: true },
  driveType: {
    key: 'driveType',
    label: 'Drive type',
    kind: 'select',
    options: [
      { value: 'ssd', label: 'SSD' },
      { value: 'hdd', label: 'HDD' },
      { value: 'flash', label: 'Flash' },
      { value: 'sd', label: 'SD' },
    ],
  },
  interface: { key: 'interface', label: 'Interface', kind: 'text', placeholder: 'e.g. NVMe, USB 3, SATA' },
  size: { key: 'size', label: 'Size', kind: 'text', compact: true },
  material: { key: 'material', label: 'Material', kind: 'text', placeholder: 'e.g. cotton, linen' },
  fit: { key: 'fit', label: 'Fit', kind: 'text', placeholder: 'e.g. slim, regular', compact: true },
  issuer: { key: 'issuer', label: 'Issuer', kind: 'text', placeholder: 'Organization' },
  taxYear: { key: 'taxYear', label: 'Tax year', kind: 'text', placeholder: 'e.g. 2025', compact: true },
  country: { key: 'country', label: 'Country', kind: 'text', placeholder: 'e.g. Canada', compact: true },
  vehicle: { key: 'vehicle', label: 'Vehicle', kind: 'text', placeholder: 'e.g. Honda Civic' },
  amount: { key: 'amount', label: 'Amount', kind: 'text', placeholder: 'e.g. 42.50', compact: true },
  store: { key: 'store', label: 'Store', kind: 'text', placeholder: 'e.g. Costco' },
  billingPeriod: { key: 'billingPeriod', label: 'Billing period', kind: 'text', placeholder: 'e.g. Dec 2026' },
  volume: { key: 'volume', label: 'Size / volume', kind: 'text', placeholder: 'e.g. 500 ml', compact: true },
  strength: { key: 'strength', label: 'Strength / dosage', kind: 'text', placeholder: 'e.g. 200 mg' },
  form: { key: 'form', label: 'Form', kind: 'text', placeholder: 'e.g. tablet, cream', compact: true },
  powerSource: {
    key: 'powerSource',
    label: 'Power source',
    kind: 'select',
    options: [
      { value: 'corded', label: 'Corded' },
      { value: 'battery', label: 'Battery' },
    ],
  },
  voltage: { key: 'voltage', label: 'Voltage / battery platform', kind: 'text', placeholder: 'e.g. 18 V, 20V MAX' },
  range: { key: 'range', label: 'Range', kind: 'text', placeholder: 'e.g. 0–25 mm, 8 m' },
  expiryDate: { key: 'expiryDate', label: 'Expiry date', kind: 'date' },
  bedSize: {
    key: 'bedSize',
    label: 'Bed size',
    kind: 'select',
    options: [
      { value: 'twin', label: 'Twin' },
      { value: 'twin-xl', label: 'Twin XL' },
      { value: 'full', label: 'Full / Double' },
      { value: 'queen', label: 'Queen' },
      { value: 'king', label: 'King' },
      { value: 'california-king', label: 'California King' },
      { value: 'crib', label: 'Crib' },
      { value: 'other', label: 'Other' },
    ],
  },
  firmness: {
    key: 'firmness',
    label: 'Firmness',
    kind: 'select',
    options: [
      { value: 'soft', label: 'Soft' },
      { value: 'medium-soft', label: 'Medium-soft' },
      { value: 'medium', label: 'Medium' },
      { value: 'medium-firm', label: 'Medium-firm' },
      { value: 'firm', label: 'Firm' },
      { value: 'extra-firm', label: 'Extra firm' },
    ],
  },
  bulbType: { key: 'bulbType', label: 'Bulb type', kind: 'text', placeholder: 'e.g. E26, LED', compact: true },
  seats: { key: 'seats', label: 'Seats', kind: 'text', placeholder: 'e.g. 3', compact: true },
};

/**
 * Extra fields per subtype. Shared keys such as cpu / ram / storageCapacity
 * are listed once in SPEC_FIELDS and reused here. Empty lists mean the
 * subtype uses only the type's common fields.
 */
export const SUBTYPE_FIELD_KEYS = {
  electronics: {
    computer: ['cpu', 'ram', 'storageCapacity', 'gpu', 'screenSize', 'os'],
    'tablet-watch': ['cpu', 'ram', 'storageCapacity', 'screenSize', 'os'],
    phone: ['storageCapacity', 'ram', 'cpu', 'color', 'carrier'],
    'monitor-tv': ['screenSize', 'resolution', 'refreshRate', 'inputs'],
    peripherals: ['connection'],
    audio: ['connection'],
    camera: ['resolution', 'storageCapacity'],
    networking: ['wifiStandard', 'speed', 'ports'],
    'cables-chargers': ['connector', 'wattage', 'length'],
    storage: ['capacity', 'driveType', 'interface'],
    appliance: ['capacity', 'wattage'],
    other: [],
  },
  clothes: {
    coat: [],
    shirt: [],
    undershirt: [],
    underwear: [],
    pants: ['fit'],
    socks: [],
    shoes: [],
    sweater: [],
    shorts: ['fit'],
    sleepwear: [],
    activewear: [],
    accessories: [],
    other: [],
  },
  documents: {
    id: ['issuer', 'country'],
    tax: ['issuer', 'taxYear'],
    financial: ['issuer'],
    insurance: ['issuer'],
    property: ['issuer'],
    vehicle: ['issuer', 'vehicle'],
    medical: ['issuer'],
    education: ['issuer'],
    employment: ['issuer'],
    legal: ['issuer'],
    'receipts-warranties': ['issuer', 'amount', 'store'],
    manuals: ['issuer'],
    'utilities-bills': ['issuer', 'billingPeriod', 'amount'],
    other: ['issuer'],
  },
  groceries: {
    produce: [],
    'meat-seafood': [],
    'dairy-eggs': [],
    'grains-noodles': [],
    'canned-dry': [],
    snacks: [],
    drinks: [],
    'condiments-spices': [],
    frozen: [],
    other: [],
  },
  household: {
    kitchen: ['volume'],
    bath: [],
    cleaning: ['volume'],
    'personal-care': ['volume'],
    'paper-goods': [],
    'bedding-towels': ['size', 'color', 'material'],
    'medicine-first-aid': ['strength', 'form'],
    stationery: [],
    other: [],
  },
  tools: {
    'hand-tools': ['size'],
    'power-tools': ['powerSource', 'voltage'],
    measuring: ['range'],
    electrical: [],
    plumbing: ['size'],
    'fasteners-hardware': ['size'],
    'garden-outdoor': [],
    safety: ['size', 'expiryDate'],
    other: [],
  },
  furniture: {
    sofa: ['seats'],
    chair: ['seats'],
    table: [],
    desk: [],
    'bed-frame': ['bedSize'],
    mattress: ['bedSize', 'firmness'],
    dresser: [],
    nightstand: [],
    wardrobe: [],
    bookcase: [],
    cabinet: [],
    'tv-stand': [],
    outdoor: [],
    lamp: ['bulbType'],
    rug: ['size'],
    other: [],
  },
};

const SIZE_PLACEHOLDERS = {
  clothes: {
    pants: '32x30',
    shorts: '32',
    shoes: 'US 9',
    socks: 'M, 9-11',
    accessories: 'M, one size',
    default: 'M',
  },
  household: {
    'bedding-towels': 'Queen, bath',
  },
  tools: {
    'hand-tools': '10 mm',
    plumbing: '1/2 in',
    'fasteners-hardware': 'M6, #8',
    safety: 'M, one size',
    default: 'M',
  },
  furniture: {
    rug: '5 x 8 ft, 160 x 230 cm',
  },
};

/** A few key specs for item cards, in display order. */
export const CARD_SPEC_KEYS = {
  electronics: {
    computer: ['cpu', 'ram', 'storageCapacity'],
    'tablet-watch': ['cpu', 'ram', 'storageCapacity'],
    phone: ['storageCapacity', 'color'],
    'monitor-tv': ['screenSize', 'resolution'],
    peripherals: ['connection'],
    audio: ['connection'],
    camera: ['resolution', 'storageCapacity'],
    networking: ['wifiStandard', 'speed'],
    'cables-chargers': ['connector', 'wattage'],
    storage: ['capacity', 'driveType'],
    appliance: ['capacity', 'wattage'],
  },
  clothes: {
    default: ['size', 'color'],
    pants: ['size', 'fit', 'color'],
    shorts: ['size', 'fit', 'color'],
  },
  documents: {
    default: ['issuer'],
    tax: ['taxYear', 'issuer'],
    id: ['country', 'issuer'],
    vehicle: ['vehicle'],
    'receipts-warranties': ['amount', 'store'],
    'utilities-bills': ['amount', 'billingPeriod'],
  },
  household: {
    'bedding-towels': ['size', 'color'],
    'medicine-first-aid': ['strength', 'form'],
    cleaning: ['volume'],
    'personal-care': ['volume'],
    kitchen: ['volume'],
  },
  tools: {
    'power-tools': ['powerSource', 'voltage'],
    'hand-tools': ['size'],
    plumbing: ['size'],
    'fasteners-hardware': ['size'],
    measuring: ['range'],
    safety: ['size'],
  },
  furniture: {
    default: ['dimensions'],
    sofa: ['dimensions', 'seats'],
    chair: ['seats', 'dimensions'],
    'bed-frame': ['bedSize', 'dimensions'],
    mattress: ['bedSize', 'firmness'],
    rug: ['size'],
    lamp: ['bulbType'],
  },
};

export function specField(key) {
  const field = SPEC_FIELDS[key];
  return field ? { ...field, options: field.options ? field.options.map((option) => ({ ...option })) : undefined } : null;
}

export function subtypeFieldKeys(type, subtype) {
  const current = String(subtype || '').trim();
  if (!current) return [];
  return [...(SUBTYPE_FIELD_KEYS[type]?.[current] || [])];
}

export function allSpecKeysForType(type) {
  const seen = new Set();
  const keys = [];
  for (const list of Object.values(SUBTYPE_FIELD_KEYS[type] || {})) {
    for (const key of list) {
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

export function isCommonTypeField(type, key) {
  return (getTypeSchema(type)?.fields || []).some((field) => field.key === key);
}

export function fieldAppliesToSubtype(type, subtype, key) {
  if (!key) return false;
  if (key === 'subtype' || key === 'unit') return true;
  if (isCommonTypeField(type, key)) return true;
  return subtypeFieldKeys(type, subtype).includes(key);
}

export function sizePlaceholder(type, subtype) {
  const current = String(subtype || '').trim();
  const table = SIZE_PLACEHOLDERS[type];
  if (!table) return '';
  return table[current] || table.default || '';
}

export function adaptFieldForSubtype(field, type, subtype) {
  if (!field) return field;
  const next = { ...field, options: field.options ? field.options.map((option) => ({ ...option })) : field.options };
  if (field.key === 'size') {
    const placeholder = sizePlaceholder(type, subtype);
    if (placeholder) next.placeholder = placeholder;
  }
  return next;
}

function fieldDefForType(type, key) {
  const common = (getTypeSchema(type)?.fields || []).find((field) => field.key === key);
  if (common) return common;
  return specField(key);
}

export function leftoverSpecEntries(type, subtype, fields = {}) {
  const source = fields && typeof fields === 'object' ? fields : {};
  const leftovers = [];
  for (const key of allSpecKeysForType(type)) {
    if (fieldAppliesToSubtype(type, subtype, key)) continue;
    const value = source[key];
    if (value == null || String(value).trim() === '') continue;
    const field = fieldDefForType(type, key);
    leftovers.push({
      key,
      label: field?.label || titleCase(key),
      value: field?.kind === 'select' ? (optionLabelFromField(field, value) || String(value)) : String(value),
    });
  }
  return leftovers;
}

function optionLabelFromField(field, value) {
  const option = field?.options?.find((entry) => entry.value === value);
  return option?.label || '';
}

export function cardSpecBits(item) {
  const type = item?.type;
  const subtype = effectiveSubtype(item) || String(item?.fields?.subtype || '').trim();
  const table = CARD_SPEC_KEYS[type] || {};
  const keys = table[subtype] || table.default || [];
  const bits = [];
  for (const key of keys) {
    const raw = item?.fields?.[key];
    if (raw == null || String(raw).trim() === '') continue;
    const field = fieldDefForType(type, key);
    const display = field?.kind === 'select' ? (optionLabel(type, key, raw) || String(raw)) : String(raw);
    if (key === 'size') bits.push(`Size ${display}`);
    else bits.push(display);
    if (bits.length >= 3) break;
  }
  return bits;
}

export function itemDetailFieldRows(item) {
  const type = item?.type;
  const subtype = String(item?.fields?.subtype || '').trim() || effectiveSubtype(item);
  const rows = [];
  const seen = new Set(['subtype', 'unit']);
  for (const field of detailTypeFields(type, subtype)) {
    seen.add(field.key);
    const raw = item?.fields?.[field.key];
    if (raw == null || raw === '' || raw === false) continue;
    const display = field.kind === 'boolean'
      ? (raw ? 'yes' : '')
      : field.kind === 'select'
        ? (optionLabel(type, field.key, raw) || String(raw))
        : String(raw);
    if (!display) continue;
    rows.push({ key: field.key, label: field.label, value: display });
  }
  for (const leftover of leftoverSpecEntries(type, subtype, item?.fields)) {
    if (seen.has(leftover.key)) continue;
    rows.push(leftover);
  }
  return rows;
}

export function historyFieldLabel(key, type) {
  if (!key) return '';
  if (!String(key).startsWith('fields.')) {
    if (key === 'deletedAt') return 'Deleted';
    return titleCase(key);
  }
  const inner = key.slice('fields.'.length);
  const field = type ? fieldDefForType(type, inner) : specField(inner);
  if (field?.label) return field.label;
  if (inner === 'subtype') return 'Subtype';
  if (inner === 'unit') return 'Unit';
  return titleCase(inner);
}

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
  const schemaFields = getTypeSchema(type)?.fields ?? [];
  const live = schemaFields.filter((field) => !field.retired);
  const retired = schemaFields.filter((field) => field.retired);
  const seen = new Set(live.map((field) => field.key));
  const extras = [];
  for (const key of allSpecKeysForType(type)) {
    if (seen.has(key)) continue;
    seen.add(key);
    const field = specField(key);
    if (field) extras.push(field);
  }
  return [...live, ...extras, ...retired];
}

export function typeUsesUnit(type) {
  return UNIT_ITEM_TYPES.includes(type);
}

export function unitFieldFor(type) {
  if (!typeUsesUnit(type)) return null;
  return typeFields(type).find((field) => field.key === 'unit') || null;
}

function isBlankFieldValue(field, value) {
  if (field?.kind === 'boolean') return value !== true;
  if (field?.kind === 'number') return value == null || value === '';
  return value == null || String(value).trim() === '';
}

function normalizeOneField(field, raw) {
  if (field.kind === 'boolean') {
    return raw === undefined ? (field.default ?? false) : parseBoolean(raw);
  }
  if (field.kind === 'number') {
    return parseNumber(raw, field.optional ? null : (field.default ?? null));
  }
  if (field.kind === 'select') return trimString(raw);
  return trimString(raw);
}

/** Type-specific fields shown in the details section (unit is edited next to quantity; subtype is chosen in the type picker). */
export function detailTypeFields(type, subtype = '') {
  const current = String(subtype || '').trim();
  const extras = subtypeFieldKeys(type, current)
    .map((key) => fieldDefForType(type, key))
    .filter(Boolean)
    .map((field) => adaptFieldForSubtype(field, type, current));
  const extraKeys = new Set(extras.map((field) => field.key));
  let common = (getTypeSchema(type)?.fields || [])
    .filter((field) => field.key !== 'unit' && field.key !== 'subtype' && !field.retired && !extraKeys.has(field.key))
    .map((field) => adaptFieldForSubtype(field, type, current));
  if (type === 'clothes') {
    const lead = ['size', 'color'];
    const leadFields = lead.map((key) => common.find((field) => field.key === key)).filter(Boolean);
    const rest = common.filter((field) => !lead.includes(field.key));
    return [...leadFields, ...extras, ...rest];
  }
  return [...extras, ...common];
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

export function emptyFields(type, subtype = '') {
  const fields = {};
  const current = String(subtype || '').trim();
  for (const field of typeFields(type)) {
    const common = isCommonTypeField(type, field.key) || field.retired || field.key === 'subtype' || field.key === 'unit';
    if (!common && !fieldAppliesToSubtype(type, current, field.key)) continue;
    if (field.kind === 'boolean') fields[field.key] = field.default ?? false;
    else if (field.kind === 'number') fields[field.key] = field.optional ? null : (field.default ?? null);
    else if (!common && fieldAppliesToSubtype(type, current, field.key)) continue;
    else fields[field.key] = field.default ?? '';
  }
  return fields;
}

/**
 * Normalize type fields for storage.
 * Common fields keep empty keys (legacy shape). Subtype-only fields are
 * written when they apply to the current subtype or still hold a value, so
 * switching subtype or saving an unrelated edit does not drop stored specs.
 * Empty keys for fields that do not apply are omitted.
 */
export function normalizeTypeFields(type, rawFields = {}) {
  const source = rawFields && typeof rawFields === 'object' ? rawFields : {};
  const subtype = trimString(source.subtype);
  const fields = {};
  for (const field of typeFields(type)) {
    const raw = source[field.key];
    const value = raw === undefined && field.kind !== 'boolean' && field.kind !== 'number'
      ? (isCommonTypeField(type, field.key) || field.retired || field.key === 'subtype' ? (field.default ?? '') : '')
      : normalizeOneField(field, raw);
    const common = isCommonTypeField(type, field.key) || field.retired || field.key === 'subtype' || field.key === 'unit';
    const applies = common || fieldAppliesToSubtype(type, subtype, field.key);
    if (!applies && isBlankFieldValue(field, value)) continue;
    if (!common && applies && isBlankFieldValue(field, value)) continue;
    if (raw === undefined && common && field.kind === 'boolean') {
      fields[field.key] = field.default ?? false;
      continue;
    }
    if (raw === undefined && common && field.kind === 'number') {
      fields[field.key] = field.optional ? null : (field.default ?? null);
      continue;
    }
    fields[field.key] = raw === undefined && common && field.kind !== 'boolean' && field.kind !== 'number'
      ? (field.default ?? '')
      : value;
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
  const field = typeFields(type).find((entry) => entry.key === key) || specField(key);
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
  const seen = new Set();
  for (const field of typeFields(item?.type)) {
    if (field.retired) continue;
    seen.add(field.key);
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
  for (const [key, value] of Object.entries(fields)) {
    if (seen.has(key) || value == null || value === '') continue;
    values.push(String(value));
  }
  return values;
}
