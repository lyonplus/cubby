# Cubby

Cubby is a lightweight, offline-first home inventory PWA for iPhone (Safari / Add to Home Screen) and desktop browsers. Items live in IndexedDB. Optionally, the Go server in this repository keeps a few devices in sync through PostgreSQL.

The app uses a 3-tab layout: **New**, **Items**, and **Stats**. Add, duplicate, edit, and delete items from those tabs. The Stats tab shows tappable totals and breakdowns, plus sync and backup tools.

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

`npm test` uses Node’s built-in test runner and covers the type schema, search/filters, expiry and low-stock rules, item duplicate/edit/delete, statistics, JSON/CSV import-export, PWA asset consistency, and the sync merge rules.

`go test ./...` checks push, pull, last-write-wins, tombstones, idempotent upserts, auth, CORS, static files, and handlers without a database you already run. If `initdb` is on `PATH` or under `/usr/lib/postgresql`, the SQL tests also start a temporary Postgres, apply the migration twice, and run the same sync cases against it. Without those binaries, that part is skipped and the rest still pass.

## Data model

IndexedDB database `cubby`:

- `items` — one record per inventory item
- `meta` — sync cursor `syncRev` and `lastSyncAt`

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

Deletes are soft deletes: the record stays in IndexedDB with `deletedAt` set so sync can propagate the tombstone. The server never hard-deletes a row on sync.

JSON export writes `{ app, version, exportedAt, items }`, including tombstones. Import validates records and merges by `id`, keeping the newer `updatedAt`. CSV export includes live items only.

### v1 types

Shared fields: `name`, `type`, `location`, `quantity`, `notes`.

- **Clothes:** `owner`, `category`, `season`, `size`, `color`, `brand`
- **Documents:** `docType`, `holder`, `issueDate`, `expiryDate`, `referenceNo`, `hasDigitalCopy`
- **Electronics:** `brand`, `model`, `serialNo`, `purchaseDate`, `warrantyUntil`, `accessories`
- **Groceries:** `expiryDate`, `storage`, `unit`, `openedDate`, `restockAt`

**Expiring soon / Expired** uses `expiryDate` (documents, groceries) or `warrantyUntil` (electronics) when the date is past or within 30 days. **Low stock** is groceries with `restockAt` set and `quantity <= restockAt`.

Type definitions live in `js/schema.js`. Add a new type there and the form, search, and exports pick it up.

## Sync

Sync is off until a server answers. On the GitHub Pages copy, open **Sync settings**, paste the cluster address (`https://cubby.home.arpa`), and the bearer token if the server has one. Leave the address blank when the page is already opened from the Go server: the app calls `/healthz` on that same origin and, if it gets `{"status":"ok"}`, syncs there.

The phone keeps working with no network. Changes are marked pending and upload when the device is online again:

- once, when the app starts
- when the browser fires `online`
- about 1.5 seconds after a local save, edit, import, or delete
- when you tap **Sync now**

Deletes are tombstones (`deletedAt`), not hard removals, so other devices drop the row on the next pull. Two edits of the same id: the later `updatedAt` wins. If the clocks are equal, the copy already stored on the server stays. The pull cursor is a server `syncRev` stored in `meta`, so a slow clock still receives every change.

The token is saved in this browser's localStorage. Clearing site data clears it.

A small **Online** / **Offline** pill sits next to a sync pill (**Local only**, **Synced**, a pending count, **Syncing…**, **Offline**, or **Sync error**). On the cluster the API requires `API_TOKEN`, so paste that token in Sync settings. Until then the pill stays **Local only**.

## Server

The API is a small Go process. It serves the PWA and the sync API from the same origin, so opening [https://cubby.home.arpa](https://cubby.home.arpa) needs no server address in settings.

| | |
| --- | --- |
| `GET /healthz` | `{"status":"ok","db":"ok"}` when Postgres answers. `503` otherwise. No token required, so kube probes can call it. |
| `GET /api/v1/sync?since=0&limit=500` | Rows with `syncRev` greater than `since`, including tombstones. `cursor` is the `syncRev` to send next time. `hasMore` means call again. |
| `POST /api/v1/sync` | `{"items":[ ... ]}`. Upsert by `id`. Replay of the same `updatedAt` and body is `unchanged` and does not move the cursor. |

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
  "deletedAt": null
}
```

Auth: set `API_TOKEN` and clients send `Authorization: Bearer <token>`. When `API_TOKEN` is unset or empty, the API is open. That is for a laptop. Set a long random token on the cluster. Sync endpoints then return `401` without a valid bearer token.

CORS: `CORS_ALLOWED_ORIGINS` is a comma-separated list, or `*`. Leave it empty for same-origin only. The GitHub Pages origin is `https://lyonplus.github.io`.

`STATIC_DIR` serves the PWA from the same process. Leave it unset to run the API alone.

`ADDR` defaults to `:8080`. `PORT` is used when `ADDR` is unset.

### Run it locally

Postgres has to be reachable. The process creates its tables on startup (and creating them again is safe).

```bash
export DATABASE_URL='postgres://cubby:dev@127.0.0.1:5432/cubby?sslmode=disable'
export API_TOKEN=''          # empty disables the bearer check
export STATIC_DIR="$(pwd)"   # serve this folder
export ADDR=:8080
go run ./server
```

Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). The sync pill should leave **Local only** on its own. Add an item and it should land in `items`.

From another folder (or the GitHub Pages site), set the server address to `http://127.0.0.1:8080` in Sync settings. For that cross-origin case, start the server with `CORS_ALLOWED_ORIGINS` set to the page's origin.

## Docker

The image is meant for nerdctl/buildkit and is pushed to the in-house registry:

```bash
TAG=v1
nerdctl build -t gitea.home.arpa:3000/lchen/cubby:${TAG} .
nerdctl push gitea.home.arpa:3000/lchen/cubby:${TAG}
```

`docker build` works the same way if that is what the node uses. The image runs as uid 65532 and already contains the PWA (`STATIC_DIR=/srv`). Pass `DATABASE_URL`. Pass `API_TOKEN` when you want the bearer check.

```bash
docker run --rm -p 8080:8080 \
  -e DATABASE_URL='postgres://cubby:dev@host.docker.internal:5432/cubby?sslmode=disable' \
  -e API_TOKEN='' \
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
TAG=v1
nerdctl build -t gitea.home.arpa:3000/lchen/cubby:${TAG} .
nerdctl push gitea.home.arpa:3000/lchen/cubby:${TAG}
```

Set `image:` in `k8s/deployment.yaml` to that tag if it is not `latest`.

Create the app Secret with the real connection string and token. Do not commit those values. `k8s/secret.example.yaml` shows the shape and is not meant to be applied as-is.

```bash
kubectl apply -f k8s/namespace.yaml
kubectl -n cubby create secret generic cubby \
  --from-literal=DATABASE_URL='postgres://cubby:PASSWORD@192.168.4.132:5432/cubby?sslmode=require' \
  --from-literal=API_TOKEN="$(openssl rand -hex 32)"
# Create cubby-home-arpa-tls in namespace cubby before applying the Ingress.
kubectl apply -k k8s/
```

`CORS_ALLOWED_ORIGINS` in the ConfigMap includes `https://lyonplus.github.io` so the public page can sync to the cluster. Same-origin use (https://cubby.home.arpa) does not need to be listed.

Readiness and liveness both call `/healthz`, which checks Postgres. A database that is down keeps the pod out of the Service and, if it stays down, restarts it. The container listens on 8080, runs as a non-root user, and has a CPU and memory limit.

After the Ingress is up, open [https://cubby.home.arpa](https://cubby.home.arpa). Leave Sync settings blank on that origin, paste the `API_TOKEN`, and tap **Save**. The GitHub Pages copy needs both the cluster address and the token.
