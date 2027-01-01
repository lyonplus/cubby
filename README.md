# Cubby

Cubby is a lightweight, offline-first home inventory PWA for iPhone (Safari / Add to Home Screen) and desktop browsers. Items live in IndexedDB. Optionally, the Go server in this repository keeps a few devices in sync through PostgreSQL.

The app uses a native-style layout: **New**, **Items**, and **Stats**. On phones those views sit in a bottom tab bar; on wide screens they sit in the top app bar. Sync, backup, account, and admin **Users** live in the **Menu** (⋯) so the main screen stays focused on inventory. Admins can add, edit, reset a password, or delete a user from that screen. Usernames stay the same. Add, duplicate, edit, and delete items from those tabs. Tap an item card to open its detail and history. The Stats tab shows tappable totals and breakdowns.

Open the cluster copy at [https://cubby.home.arpa](https://cubby.home.arpa) once it is deployed. The GitHub Pages copy stays at [https://lyonplus.github.io/cubby/](https://lyonplus.github.io/cubby/).

## Run locally

Cubby is plain HTML, CSS, and vanilla JavaScript with relative asset paths, so it works at `/` or under a subpath.

```bash
npm start
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Any static file server is fine; service workers need HTTP(S), not `file://`. That tiny file server has no API, so the sync pill stays **Local only**.

On iPhone Safari, use **Share → Add to Home Screen** for standalone mode.

## Tests

```bash
npm test
go test ./...
```

`npm test` uses Node’s built-in test runner and covers the type schema, subtype-specific fields, search/filters, expiry and low-stock rules, item duplicate/edit/delete, statistics, JSON/CSV import-export, PWA asset consistency, local history diffs, history sync helpers, attribution labels, and the sync merge rules.

`go test ./...` checks push, pull, last-write-wins, tombstones, idempotent upserts, session login, password hashing, login rate limiting, session expiry and revocation, admin-only user APIs, user edit/delete guardrails, createdBy/updatedBy stamping, history push/pull/dedupe, CORS, static files, and handlers without a database you already run. If `initdb` is on `PATH` or under `/usr/lib/postgresql`, the SQL tests also start a temporary Postgres, apply the migrations twice, upgrade a database that already has items, and run the same sync cases against it. Without those binaries, that part is skipped and the rest still pass.

## Data model

IndexedDB database `cubby`:

- `items` — one record per inventory item
- `history` — local edit history, including offline edits
- `meta` — sync cursors `syncRev` and `historyRev`, the cached user directory, and `lastSyncAt`

Each item:

| Field | Purpose |
| --- | --- |
| `id` | UUID / unique string |
| `type` | `clothes`, `documents`, `electronics`, `groceries`, `household`, `tools`, or `furniture` |
| `name` | Required display name |
| `location` | Free text; existing values are suggested |
| `quantity` | Number, default `1` |
| `notes` | Free text |
| `fields` | Type-specific object from the schema registry |
| `createdAt` | ISO timestamp |
| `updatedAt` | ISO timestamp used for last-write-wins |
| `deletedAt` | `null` while live; ISO timestamp when soft-deleted (sync tombstone) |
| `createdBy` | User id of the creator, stamped by the server. Existing rows stay `null` and show as **Unknown** |
| `updatedBy` | User id of the last editor, stamped by the server |
| `pendingSync` | `true` after a local create, edit, delete, or accepted import |

Deletes are soft deletes: the record stays in IndexedDB with `deletedAt` set so sync can propagate the tombstone. The server never hard-deletes a row on sync.

Each history entry has an `id`, `itemId`, `action` (`create`, `update`, `delete`, or `restore`), client edit time `at`, and `changes` listing each changed field as old → new, including type-specific `fields.*` keys. The client records history locally, including offline. On the next sync the server attributes each entry to the signed-in user and ignores any client-claimed user id. Edits made while signed out are marked as attributed on sign-in.

JSON export writes `{ app, version, exportedAt, items, history }`, including tombstones. Import validates records and merges by `id`, keeping the newer `updatedAt`. History entries merge by entry id. CSV export includes live items only, plus `createdBy` and `updatedBy` display names.

### v1 types

Shared fields: `name`, `type`, `location`, `quantity`, `notes`.

- **Clothes:** `subtype`, `size`, `color`, `material`, `owner`, `season`, `brand`. Pants and shorts also have `fit`. Subtypes: Coat, Shirt, Undershirt, Underwear, Pants, Socks, Shoes, Sweater, Shorts, Sleepwear, Activewear, Accessories, or Other. Sweater covers hoodies; Accessories covers hats, gloves, scarves, belts, and ties.
- **Documents:** `subtype`, `holder`, `issueDate`, `expiryDate`, `referenceNo`, `hasDigitalCopy`. Most subtypes also have `issuer`. ID has `country`; Tax has `taxYear`; Vehicle has `vehicle`; Receipts / warranties have `amount` and `store`; Utilities / bills have `billingPeriod` and `amount`. Subtypes: ID, Tax, Financial, Insurance, Property, Vehicle, Medical, Education, Employment, Legal, Receipts / warranties, Manuals, Utilities / bills, or Other.
- **Electronics:** `subtype`, `brand`, `model`, `serialNo`, `purchaseDate`, `warrantyUntil`, `accessories`. Computers add `cpu`, `ram`, `storageCapacity`, `gpu`, `screenSize`, `os`. Tablets / watches add `cpu`, `ram`, `storageCapacity`, `screenSize`, `os`. Phones add `storageCapacity`, `ram`, `cpu`, `color`, `carrier`. Other subtypes add a short spec set such as screen size, connection, capacity, or connector. Electronics storage uses `storageCapacity` so it does not collide with groceries `storage`. Subtypes: Phone, Tablet / watch, Computer, Monitor / TV, Peripherals, Audio, Camera, Networking, Cables / chargers, Storage, Appliance, or Other.
- **Groceries:** `subtype`, `expiryDate`, `storage`, `unit`, `openedDate`, `restockAt`. Grocery subtypes do not add extra spec fields. Subtypes: Produce, Meat / seafood, Dairy / eggs, Grains / noodles, Canned / dry goods, Snacks, Drinks, Condiments / spices, Frozen, or Other.
- **Household:** `subtype`, `brand`, `owner`, `expiryDate`, `unit`. Bedding / towels add `size`, `color`, `material`. Medicine / first aid add `strength` and `form`. Kitchen, cleaning, and personal care add `volume`. Subtypes: Kitchen, Bath, Cleaning, Personal care, Paper goods, Bedding / towels, Medicine / first aid, Stationery, or Other.
- **Tools:** `subtype`, `brand`, `model`, `serialNo`, `warrantyUntil`, `unit`. Power tools add `powerSource` and `voltage`. Hand tools, fasteners, and plumbing add `size`. Measuring adds `range`. Safety adds `size` and `expiryDate`. Subtypes: Hand tools, Power tools, Measuring, Electrical, Plumbing, Fasteners / hardware, Garden / outdoor, Safety, or Other.
- **Furniture:** `subtype`, `brand`, `model`, `color`, `material`, `dimensions`, `purchaseDate`, `warrantyUntil`. Bed frames and mattresses add `bedSize`. Mattresses also add `firmness`. Rugs add `size`. Lamps add `bulbType`. Sofas and chairs add `seats`. Subtypes: Sofa / couch, Chair, Table, Desk, Bed frame, Mattress, Dresser / drawers, Nightstand, Wardrobe / closet, Bookcase / shelf, Cabinet / storage, TV stand / media, Outdoor / patio, Lamp / lighting, Rug, or Other.

The form shows the type's common fields plus the extra fields for the chosen subtype, with the most useful subtype fields first. All extra fields are optional. Shared specs such as CPU, RAM, and storage use one key each, defined in `SPEC_FIELDS` and listed per subtype in `SUBTYPE_FIELD_KEYS` in `js/schema.js`. Switching subtype keeps values of shared fields. If a stored item still has a value for a field that no longer applies, Cubby keeps that value on load and on unrelated saves, and notes the leftover specs on the form. Empty keys for fields that do not apply are not written. Items with no subtype keep the type's common fields only. Duplicate copies specs. CSV export has one column per key, not per subtype.

Older clothes `category`, household/tools `category`, and documents `docType` values stay in stored JSON so backups and older clients still round-trip. The form no longer edits those fields. When an item has no subtype, Cubby derives one on read when the old value maps clearly (for example clothes `jacket` → Coat, household `personal` → Personal care, documents `receipt` → Receipts / warranties). A stored subtype always wins. Documents `docType` `other` stays unspecified. Unmapped leftovers stay visible. The derived subtype is written on the next save; loading the app does not rewrite the database.

For groceries, household, and tools, `unit` is stored in `fields.unit` and edited next to quantity. Item cards show the unit beside quantity (for example `Qty 2 rolls`).

**Expiring soon / Expired** uses `expiryDate` (documents, groceries, household, and tools when set) or `warrantyUntil` (electronics, furniture, and tools without an expiry date) when the date is past or within 30 days. **Low stock** is groceries with `restockAt` set and `quantity <= restockAt`.

Type definitions live in `js/schema.js`. Add a new type there and the form, search, and exports pick it up. Subtypes are a per-type list in `TYPE_SUBTYPES`; attach `subtypeField(type)` to that type's schema and the New/Edit type picker, Items type filter, Stats breakdown, and export follow. The form asks for a subtype directly (Coat, Socks, Phone, Produce, and so on) instead of a base type plus a second subtype step. Search, recently used subtypes, and collapsed groups keep the picker compact. After a pick, the form shows the selection with its group, for example **Clothes · Socks**. A new item requires an explicit pick. Editing or duplicating an item with no subtype shows **Clothes (unspecified)** and the same pattern for the other types; an older free-text subtype stays visible as its own choice so saving without changing it keeps the data. Stats **by subtype** tables start collapsed so seven groups stay readable.

## Sync

Sync is off until a server answers **and** this device is signed in. The app still works fully offline and local-only when nobody is signed in.

On the GitHub Pages copy, open **Sync settings**, paste the cluster address (`https://cubby.home.arpa`), then sign in with a username and password. Leave the address blank when the page is already opened from the Go server: the app calls `/healthz` on that same origin and, if it gets `{"status":"ok"}`, uses that server.

The phone keeps working with no network. Changes are marked pending and upload when the device is online again:

- once, when the app starts
- when the browser fires `online`
- about 1.5 seconds after a local save, edit, import, or delete
- when you tap **Sync now**

Deletes are tombstones (`deletedAt`), not hard removals, so other devices drop the row on the next pull. Two edits of the same id: the later `updatedAt` wins. If the clocks are equal, the copy already stored on the server stays. The pull cursor is a server `syncRev` stored in `meta`, so a slow clock still receives every change. History uses its own `historyRev` cursor and is deduped by entry id.

The session token is saved in this browser's localStorage. Sessions are bearer tokens, not cookies, so the GitHub Pages origin can sync cross-origin. Sessions last 180 days and slide forward while the device keeps using the server. Clearing site data clears the session.

Open **Menu** to see a small **Online** / **Offline** pill next to a sync pill (**Local only**, **Synced**, a pending count, **Syncing…**, **Offline**, or **Sync error**) and, when signed in, the user's display name and role. The menu button shows a small badge when sync is pending, offline, or in error. Until someone signs in, the pill stays **Local only**.

The old shared `API_TOKEN` is no longer accepted for sync. Existing devices should open **Sync settings**, ignore any saved bearer token, and sign in.

## Server

The API is a small Go process. It serves the PWA and the sync API from the same origin, so opening [https://cubby.home.arpa](https://cubby.home.arpa) needs no server address in settings.

| | |
| --- | --- |
| `GET /healthz` | `{"status":"ok","db":"ok"}` when Postgres answers. `503` otherwise. No session required, so kube probes can call it. |
| `POST /api/v1/login` | Username and password. Returns a session token and the user. |
| `POST /api/v1/logout` | Revokes the current session. |
| `GET /api/v1/me` | The signed-in user. |
| `POST /api/v1/password` | Change your own password. |
| `GET /api/v1/directory` | Id and display name for every user, used for attribution labels. |
| `GET/POST /api/v1/users` | Admin: list active users or create a user. |
| `PATCH /api/v1/users/{id}` | Admin: display name and role. Usernames stay the same. An admin cannot demote themselves. |
| `DELETE /api/v1/users/{id}` | Admin: delete a user. The account is disabled, sessions are revoked, and the row stays so item and history names still resolve. An admin cannot delete themselves. The last active admin cannot be deleted or demoted. |
| `POST /api/v1/users/{id}/password` | Admin: reset a password and revoke that user's sessions. |
| `POST /api/v1/users/{id}/revoke-sessions` | Admin: revoke that user's sessions. |
| `GET /api/v1/sync?since=0&historySince=0&limit=500` | Items and history with rev greater than the cursors, including tombstones. |
| `POST /api/v1/sync` | `{"items":[ ... ], "history":[ ... ]}`. Upsert items by `id`. History is insert-once by entry id. |

A push response is not a cursor. Advance the cursor only from a pull, or a row another device wrote earlier can be skipped.

```json
{
  "id": "6f1c...",
  "type": "clothes",
  "name": "Winter coat",
  "location": "Hall closet",
  "quantity": 1,
  "notes": "",
  "fields": { "brand": "Uniqlo", "color": "navy", "size": "M" },
  "createdAt": "2026-12-24T03:00:00Z",
  "updatedAt": "2026-12-24T03:04:00Z",
  "deletedAt": null,
  "createdBy": "user-id",
  "updatedBy": "user-id"
}
```

Auth: sign in with username and password. The client sends `Authorization: Bearer <session token>`. Sync and the other `/api/v1/*` routes except login return `401` without a valid session. Passwords are hashed with bcrypt. Failed logins back off after repeated attempts.

The server stamps `createdBy` and `updatedBy` from the session and ignores client-claimed user ids.

CORS: `CORS_ALLOWED_ORIGINS` is a comma-separated list, or `*`. Leave it empty for same-origin only. The GitHub Pages origin is `https://lyonplus.github.io`. Preflight allows the `Authorization` header.

`STATIC_DIR` serves the PWA from the same process. Leave it unset to run the API alone. Static responses send `Cache-Control: no-cache`, and `/index.html` is served as the file itself so a service worker update cannot mix a new page with an old script.

`ADDR` defaults to `:8080`. `PORT` is used when `ADDR` is unset.

`API_TOKEN` is ignored if it is still present in the environment.

### First admin

The process does not create a default user. After the server is up, add the first admin. The password is read from a terminal prompt (no echo), from stdin, or from `--password-file`. It is never printed.

```bash
# Interactive prompt, password is not echoed:
cubby user add --username joe --admin --display-name Joe

# From a file:
cubby user add --username joe --admin --password-file /root/cubby-admin.password

# Reset a password later (asks twice when run in a terminal):
cubby user reset-password --username joe

# Edit a display name or role. Username stays the same:
cubby user edit --username sam --display-name Samuel --role member

# Delete a user. Items and history keep that person's name:
cubby user delete --username sam
```

On the cluster, run the same commands with `kubectl exec` (see Upgrade below).

### Run it locally

Postgres has to be reachable. The process creates its tables on startup (and creating them again is safe).

```bash
export DATABASE_URL='postgres://cubby:dev@127.0.0.1:5432/cubby?sslmode=disable'
export STATIC_DIR="$(pwd)"   # serve this folder
export ADDR=:8080
go run ./server
```

In another terminal, create a user (from the repo root, with the same `DATABASE_URL`):

```bash
printf '%s\n' 'password1' | go run ./server user add --username joe --admin --display-name Joe
```

Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Open **Sync settings**, sign in as `joe`, and the sync pill should leave **Local only**. Add an item and it should land in `items`.

From another folder (or the GitHub Pages site), set the server address to `http://127.0.0.1:8080` in Sync settings. For that cross-origin case, start the server with `CORS_ALLOWED_ORIGINS` set to the page's origin.

## Docker

The image is meant for nerdctl/buildkit and is pushed to the in-house registry:

```bash
TAG=v2
nerdctl build -t gitea.home.arpa:3000/lchen/cubby:${TAG} .
nerdctl push gitea.home.arpa:3000/lchen/cubby:${TAG}
```

`docker build` works the same way if that is what the node uses. The image runs as uid 65532 and already contains the PWA (`STATIC_DIR=/srv`). Pass `DATABASE_URL`. The binary is `/usr/local/bin/cubby` (also installed as `cubby-server`).

```bash
docker run --rm -p 8080:8080 \
  -e DATABASE_URL='postgres://cubby:dev@host.docker.internal:5432/cubby?sslmode=disable' \
  cubby:local
```

## k3s

The manifests in `k8s/` expect a cluster that already runs Traefik (k3s does this by default) and can pull from `gitea.home.arpa:3000`. They do not start PostgreSQL. Postgres 14 stays on the host at `192.168.4.132:5432`, outside k3s, with TLS required.

These files are in the repo so you can apply them. This change does not deploy anything.

### Database

On the Postgres host:

```bash
umask 077
openssl rand -hex 24 > /root/cubby-db.password
sudo ./setup-cubby-db.sh /root/cubby-db.password
```

The script creates role `cubby` and database `cubby`. It reads the password from the file and does not print it. The app role needs to `CREATE` tables; the server migrates itself on boot.

`pg_hba.conf` must allow the k3s node to connect as `cubby` with TLS (`sslmode=require`).

### DNS and TLS

In AdGuard, add a rewrite: `cubby.home.arpa` → `192.168.4.132`.

Issue a leaf certificate for `cubby.home.arpa` signed by the lab CA, with `extendedKeyUsage=serverAuth` (iOS requires that). Store the cert and key in the cluster as TLS Secret `cubby-home-arpa-tls` in namespace `cubby`.

### Registry pull secret

The Deployment references imagePullSecret `gitea-registry`. Create that Secret in namespace `cubby` if it is not already there (copy it from the namespace that already pulls from Gitea, for example the testdevices app):

```bash
kubectl get secret gitea-registry -n <existing-namespace> -o yaml \
  | sed 's/namespace: .*/namespace: cubby/' \
  | kubectl apply -f -
```

Do not commit registry credentials.

### Build, push, deploy

```bash
TAG=v2
nerdctl build -t gitea.home.arpa:3000/lchen/cubby:${TAG} .
nerdctl push gitea.home.arpa:3000/lchen/cubby:${TAG}
```

Set `image:` in `k8s/deployment.yaml` to that tag if it is not `latest`.

Create the app Secret with the real connection string. Do not commit those values. `k8s/secret.example.yaml` shows the shape and is not meant to be applied as-is. `API_TOKEN` is no longer used; leaving an old value in the Secret is harmless.

```bash
kubectl apply -f k8s/namespace.yaml
kubectl -n cubby create secret generic cubby \
  --from-literal=DATABASE_URL='postgres://cubby:PASSWORD@192.168.4.132:5432/cubby?sslmode=require'
# Create cubby-home-arpa-tls in namespace cubby before applying the Ingress.
kubectl apply -k k8s/
```

`CORS_ALLOWED_ORIGINS` in the ConfigMap includes `https://lyonplus.github.io` so the public page can sync to the cluster. Same-origin use (https://cubby.home.arpa) does not need to be listed.

Readiness and liveness both call `/healthz`, which checks Postgres. A database that is down keeps the pod out of the Service and, if it stays down, restarts it. The container listens on 8080, runs as a non-root user, and has a CPU and memory limit.

After the Ingress is up, open [https://cubby.home.arpa](https://cubby.home.arpa), create the first admin (below), then sign in from **Sync settings**. The GitHub Pages copy needs the cluster address and a login.

### Upgrade the existing deployment

The new image migrates automatically on start. `migrations/003_user_delete.sql` is additive: it replaces the username unique index with one that ignores deleted (disabled) accounts, so a username can be reused after delete. User rows stay in place for attribution. `migrations/002_users_history.sql` no longer recreates the old full unique index, because every boot re-applies every migration.

1. Build and push a new image, then roll the Deployment to that tag.
2. Wait until the new pod is Ready. Startup applies `migrations/003_user_delete.sql`.
3. Create the first admin. The password is not echoed:

```bash
kubectl -n cubby exec -it deploy/cubby -- /usr/local/bin/cubby user add --username joe --admin --display-name Joe
```

If `exec -it` cannot allocate a terminal, pipe the password on stdin instead:

```bash
kubectl -n cubby exec -i deploy/cubby -- /usr/local/bin/cubby user add --username joe --admin --display-name Joe --password-file -
```

Type the password, then Ctrl-D.

4. On each device, open **Sync settings**. Leave any old bearer token unused. Sign in with the new username and password. Devices keep working offline without signing in; those local edits upload on the next successful login and are attributed to whoever signs in.

To reset a password later:

```bash
kubectl -n cubby exec -it deploy/cubby -- /usr/local/bin/cubby user reset-password --username joe
```

The reset prompt asks for the password twice. To edit or delete a user from the cluster:

```bash
kubectl -n cubby exec -it deploy/cubby -- /usr/local/bin/cubby user edit --username sam --display-name Samuel --role member
kubectl -n cubby exec -it deploy/cubby -- /usr/local/bin/cubby user delete --username sam --yes
```
