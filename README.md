# Cubby

Cubby is a lightweight, offline-first home inventory PWA for iPhone (Safari / Add to Home Screen) and desktop browsers. Step 1 stores everything locally in IndexedDB and is shaped so a later last-write-wins sync server can plug in without rewriting existing records.

The app uses a 3-tab layout: **New**, **Items**, and **Stats**. Add, duplicate, edit, and delete items from those tabs. The Stats tab shows tappable totals and breakdowns, plus backup tools.

## Run locally

Cubby is plain HTML, CSS, and vanilla JavaScript with relative asset paths, so it works at `/` or under a subpath.

```bash
npm start
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Any static file server is fine; service workers need HTTP(S), not `file://`.

On iPhone Safari, use **Share → Add to Home Screen** for standalone mode.

## Tests

```bash
npm test
```

Tests use Node’s built-in test runner and cover the type schema, search/filters, expiry and low-stock rules, item duplicate/edit/delete, statistics, JSON/CSV import-export, and PWA asset consistency.

## Data model

IndexedDB database `cubby`:

- `items` — one record per inventory item
- `meta` — reserved for Step 2 sync state such as `syncRev`

Each item:

| Field | Purpose |
| --- | --- |
| `id` | UUID / unique string |
| `type` | `clothes`, `documents`, `electronics`, or `groceries` |
| `name` | Required display name |
| `location` | Free text; existing values are suggested |
| `quantity` | Number, default `1` |
| `notes` | Free text |
| `fields` | Type-specific object from the schema registry |
| `createdAt` | ISO timestamp |
| `updatedAt` | ISO timestamp used for last-write-wins |
| `deletedAt` | `null` while live; ISO timestamp when soft-deleted (sync tombstone) |
| `pendingSync` | `true` after a local create, edit, delete, or accepted import |

Deletes are soft deletes: the record stays in IndexedDB with `deletedAt` set so a future sync can propagate the tombstone.

JSON export writes `{ app, version, exportedAt, items }`, including tombstones. Import validates records and merges by `id`, keeping the newer `updatedAt`. CSV export includes live items only.

### v1 types

Shared fields: `name`, `type`, `location`, `quantity`, `notes`.

- **Clothes:** `owner`, `category`, `season`, `size`, `color`, `brand`
- **Documents:** `docType`, `holder`, `issueDate`, `expiryDate`, `referenceNo`, `hasDigitalCopy`
- **Electronics:** `brand`, `model`, `serialNo`, `purchaseDate`, `warrantyUntil`, `accessories`
- **Groceries:** `expiryDate`, `storage`, `unit`, `openedDate`, `restockAt`

**Expiring soon / Expired** uses `expiryDate` (documents, groceries) or `warrantyUntil` (electronics) when the date is past or within 30 days. **Low stock** is groceries with `restockAt` set and `quantity <= restockAt`.

Type definitions live in `js/schema.js`. Add a new type there and the form, search, and exports pick it up.

## Step 2 readiness

A Go + PostgreSQL sync service can later:

1. Read `pendingSync` items, including tombstones
2. Apply last-write-wins with `id` + `updatedAt` + `deletedAt`
3. Store the server cursor in `meta.syncRev`

No local field rename is required for that step.
