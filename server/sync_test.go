package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func at(minute int) time.Time {
	return time.Date(2026, 12, 24, 3, minute, 0, 0, time.UTC)
}

func sampleItem(id string, when time.Time, notes string) Item {
	return Item{
		ID:        id,
		Type:      "clothes",
		Name:      "Winter coat",
		Location:  "Hall closet",
		Quantity:  1,
		Notes:     notes,
		Fields:    json.RawMessage(`{"brand":"Uniqlo","color":"navy","size":"M"}`),
		CreatedAt: when.Add(-time.Hour),
		UpdatedAt: when,
	}
}

func mustPush(t *testing.T, store Store, items ...Item) []PushResult {
	t.Helper()
	res, err := store.Push(context.Background(), items, nil)
	if err != nil {
		t.Fatalf("push: %v", err)
	}
	return res
}

func mustPull(t *testing.T, store Store, since int64, limit int) PullPage {
	t.Helper()
	page, err := store.Pull(context.Background(), since, limit)
	if err != nil {
		t.Fatalf("pull: %v", err)
	}
	return page
}

func byID(page PullPage, id string) Item {
	for _, it := range page.Items {
		if it.ID == id {
			return it
		}
	}
	return Item{}
}

func exerciseSync(t *testing.T, store Store) {
	t.Helper()
	empty := mustPush(t, store)
	if len(empty) != 0 {
		t.Fatalf("empty push returned %#v", empty)
	}
	blank := mustPull(t, store, 0, 10)
	if blank.Cursor != 0 || blank.HasMore || len(blank.Items) != 0 {
		t.Fatalf("empty pull: %#v", blank)
	}

	first := sampleItem("a", at(0), `he said "it's fine" <b> 中文`)
	accepted := mustPush(t, store, first)
	if len(accepted) != 1 || accepted[0].Status != "accepted" || accepted[0].SyncRev == 0 {
		t.Fatalf("first push: %#v", accepted)
	}
	rev1 := accepted[0].SyncRev

	again := mustPush(t, store, first)
	if again[0].Status != "unchanged" || again[0].SyncRev != rev1 {
		t.Fatalf("idempotent replay: %#v", again)
	}

	full := mustPull(t, store, 0, 10)
	if len(full.Items) != 1 || full.Cursor != rev1 || full.HasMore {
		t.Fatalf("full pull: %#v", full)
	}
	got := full.Items[0]
	if got.Notes != first.Notes || got.Name != "Winter coat" || got.Type != "clothes" {
		t.Fatalf("round trip: %#v", got)
	}
	if got.DeletedAt != nil {
		t.Fatalf("live row has deletedAt %#v", got.DeletedAt)
	}
	if !bytes.Contains(got.Fields, []byte(`"brand"`)) {
		t.Fatalf("fields: %s", got.Fields)
	}

	if page := mustPull(t, store, rev1, 10); len(page.Items) != 0 || page.Cursor != rev1 {
		t.Fatalf("pull at cursor: %#v", page)
	}

	newer := first
	newer.Notes = "second look"
	newer.Quantity = 2
	newer.Fields = json.RawMessage(`{"brand":"Uniqlo","color":"black","size":"L"}`)
	newer.UpdatedAt = at(5)
	up := mustPush(t, store, newer)
	if up[0].Status != "accepted" || up[0].SyncRev <= rev1 {
		t.Fatalf("newer push: %#v", up)
	}

	stale := first
	stale.Notes = "stale"
	stale.UpdatedAt = at(1)
	conflict := mustPush(t, store, stale)
	if conflict[0].Status != "conflict" || conflict[0].Item == nil || conflict[0].Item.Notes != "second look" {
		t.Fatalf("older push: %#v item=%#v", conflict, conflict[0].Item)
	}
	if conflict[0].Item.SyncRev != up[0].SyncRev {
		t.Fatalf("conflict rev: got %d want %d", conflict[0].Item.SyncRev, up[0].SyncRev)
	}

	tied := newer
	tied.Notes = "same clock, different text"
	tie := mustPush(t, store, tied)
	if tie[0].Status != "conflict" || tie[0].Item == nil || tie[0].Item.Notes != "second look" {
		t.Fatalf("equal timestamp: %#v", tie)
	}

	inc := mustPull(t, store, rev1, 10)
	if len(inc.Items) != 1 || inc.Items[0].Notes != "second look" || inc.Cursor != up[0].SyncRev {
		t.Fatalf("incremental pull: %#v", inc)
	}
	if inc.Items[0].Quantity != 2 {
		t.Fatalf("updated fields: %#v", inc.Items[0])
	}

	deadAt := at(9)
	tomb := newer
	tomb.UpdatedAt = deadAt
	tomb.DeletedAt = &deadAt
	del := mustPush(t, store, tomb)
	if del[0].Status != "accepted" {
		t.Fatalf("tombstone: %#v", del)
	}
	sameTomb := mustPush(t, store, tomb)
	if sameTomb[0].Status != "unchanged" || sameTomb[0].SyncRev != del[0].SyncRev {
		t.Fatalf("idempotent tombstone: %#v", sameTomb)
	}
	withTomb := mustPull(t, store, 0, 10)
	row := byID(withTomb, "a")
	if row.ID == "" || row.DeletedAt == nil || !row.DeletedAt.Equal(deadAt) {
		t.Fatalf("pull tombstone: %#v", row)
	}

	oldLive := newer
	oldLive.DeletedAt = nil
	oldLive.UpdatedAt = at(6)
	oldLive.Notes = "resurrect too early"
	blocked := mustPush(t, store, oldLive)
	if blocked[0].Status != "conflict" || blocked[0].Item == nil || blocked[0].Item.DeletedAt == nil {
		t.Fatalf("older resurrection: %#v", blocked)
	}

	aliveAt := at(12)
	alive := newer
	alive.DeletedAt = nil
	alive.UpdatedAt = aliveAt
	alive.Notes = "back"
	back := mustPush(t, store, alive)
	if back[0].Status != "accepted" {
		t.Fatalf("resurrection: %#v", back)
	}
	restored := byID(mustPull(t, store, del[0].SyncRev, 10), "a")
	if restored.DeletedAt != nil || restored.Notes != "back" {
		t.Fatalf("restored: %#v", restored)
	}

	other := sampleItem("b", at(15), "other device")
	other.Type = "groceries"
	other.Name = "Milk"
	other.Fields = json.RawMessage(`{"storage":"fridge","unit":"bottle"}`)
	batch := mustPush(t, store, stale, other)
	if len(batch) != 2 || batch[0].Status != "conflict" || batch[1].Status != "accepted" {
		t.Fatalf("mixed batch: %#v", batch)
	}
	both := mustPull(t, store, 0, 10)
	if len(both.Items) != 2 {
		t.Fatalf("want 2 rows, got %d", len(both.Items))
	}

	low := sampleItem("c", at(1), "low")
	high := low
	high.Notes = "high"
	high.UpdatedAt = at(2)
	dup := mustPush(t, store, low, high)
	if dup[0].Status != "accepted" || dup[1].Status != "accepted" {
		t.Fatalf("duplicate ids: %#v", dup)
	}
	see := byID(mustPull(t, store, dup[0].SyncRev, 10), "c")
	if see.Notes != "high" {
		t.Fatalf("duplicate id winner: %#v", see)
	}

	page := mustPull(t, store, 0, 1)
	if !page.HasMore || len(page.Items) != 1 || page.Cursor == 0 {
		t.Fatalf("limited pull: %#v", page)
	}
	rest := mustPull(t, store, page.Cursor, 1)
	if len(rest.Items) != 1 {
		t.Fatalf("second page: %#v", rest)
	}
	if rest.Items[0].SyncRev <= page.Items[0].SyncRev {
		t.Fatalf("pages not ordered: %#v then %#v", page.Items[0].SyncRev, rest.Items[0].SyncRev)
	}
}

func TestMemorySync(t *testing.T) {
	exerciseSync(t, NewMemoryStore())
}

func TestDecide(t *testing.T) {
	base := sampleItem("a", at(0), "one")
	newer := base
	newer.Notes = "two"
	newer.UpdatedAt = at(1)
	if store, status := decide(nil, base); !store || status != "accepted" {
		t.Fatalf("insert: %v %s", store, status)
	}
	if store, status := decide(&base, newer); !store || status != "accepted" {
		t.Fatalf("newer: %v %s", store, status)
	}
	if store, status := decide(&newer, base); store || status != "conflict" {
		t.Fatalf("older: %v %s", store, status)
	}
	if store, status := decide(&base, base); store || status != "unchanged" {
		t.Fatalf("replay: %v %s", store, status)
	}
	sameClock := base
	sameClock.Notes = "other"
	if store, status := decide(&base, sameClock); store || status != "conflict" {
		t.Fatalf("tie: %v %s", store, status)
	}
}

func testHandler(store Store, cfg Config, logger *log.Logger) http.Handler {
	if logger == nil {
		logger = log.New(io.Discard, "", 0)
	}
	return Handler(cfg, store, logger)
}

func doJSON(t *testing.T, h http.Handler, method, path, token string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		buf = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, buf)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func seedLogin(t *testing.T, store Store, username, password, role string) (User, string) {
	t.Helper()
	passwordCost = 4
	hash, err := hashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	id, err := newID()
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	user, err := store.CreateUser(context.Background(), User{
		ID:           id,
		Username:     username,
		DisplayName:  username,
		PasswordHash: hash,
		Role:         role,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		t.Fatal(err)
	}
	return user, password
}

func loginToken(t *testing.T, h http.Handler, username, password string) string {
	t.Helper()
	res := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": username, "password": password})
	if res.Code != http.StatusOK {
		t.Fatalf("login %d %s", res.Code, res.Body.String())
	}
	var body struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Token == "" {
		t.Fatal("empty session token")
	}
	return body.Token
}

func authedHandler(t *testing.T, store Store, cfg Config) (http.Handler, string) {
	t.Helper()
	h := testHandler(store, cfg, nil)
	seedLogin(t, store, "tester", "password1", roleAdmin)
	return h, loginToken(t, h, "tester", "password1")
}

func TestHTTPSync(t *testing.T) {
	store := NewMemoryStore()
	h, token := authedHandler(t, store, Config{})
	item := sampleItem("a", at(0), "hello")

	res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{item}})
	if res.Code != http.StatusOK {
		t.Fatalf("push status %d %s", res.Code, res.Body.String())
	}
	var pushed struct {
		Results []PushResult `json:"results"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &pushed); err != nil {
		t.Fatal(err)
	}
	if len(pushed.Results) != 1 || pushed.Results[0].Status != "accepted" {
		t.Fatalf("push body %s", res.Body.String())
	}

	res = doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{item}})
	if err := json.Unmarshal(res.Body.Bytes(), &pushed); err != nil {
		t.Fatal(err)
	}
	if pushed.Results[0].Status != "unchanged" {
		t.Fatalf("replay %s", res.Body.String())
	}

	res = doJSON(t, h, http.MethodGet, "/api/v1/sync?since=0", token, nil)
	if res.Code != http.StatusOK {
		t.Fatal(res.Code)
	}
	var page PullPage
	if err := json.Unmarshal(res.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.Items) != 1 || page.Items[0].Notes != "hello" || page.Items[0].DeletedAt != nil {
		t.Fatalf("pull %#v", page)
	}
	if !strings.Contains(res.Body.String(), `"deletedAt":null`) {
		t.Fatalf("deletedAt should be explicit null: %s", res.Body.String())
	}

	older := item
	older.Notes = "nope"
	older.UpdatedAt = at(0).Add(-time.Minute)
	res = doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{older}})
	if err := json.Unmarshal(res.Body.Bytes(), &pushed); err != nil {
		t.Fatal(err)
	}
	if pushed.Results[0].Status != "conflict" || pushed.Results[0].Item == nil || pushed.Results[0].Item.Notes != "hello" {
		t.Fatalf("conflict %s", res.Body.String())
	}

	bad := doJSON(t, h, http.MethodGet, "/api/v1/sync?since=-1", token, nil)
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("since status %d", bad.Code)
	}
	bad = doJSON(t, h, http.MethodGet, "/api/v1/sync?limit=0", token, nil)
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("limit status %d", bad.Code)
	}
	bad = doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{})
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("missing items %d %s", bad.Code, bad.Body.String())
	}

	req := httptest.NewRequest(http.MethodPost, "/api/v1/sync", strings.NewReader("{"))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad json %d", rec.Code)
	}

	missingID := item
	missingID.ID = ""
	bad = doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{missingID}})
	if bad.Code != http.StatusBadRequest || !strings.Contains(bad.Body.String(), "id is required") {
		t.Fatalf("id %d %s", bad.Code, bad.Body.String())
	}

	badType := item
	badType.ID = "z"
	badType.Type = "toys"
	bad = doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{badType}})
	if bad.Code != http.StatusBadRequest || !strings.Contains(bad.Body.String(), "type must be") {
		t.Fatalf("type %d %s", bad.Code, bad.Body.String())
	}

	huge := bytes.Repeat([]byte("x"), 8<<20+50)
	req = httptest.NewRequest(http.MethodPost, "/api/v1/sync", bytes.NewReader(huge))
	req.Header.Set("Authorization", "Bearer "+token)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge && rec.Code != http.StatusBadRequest {
		t.Fatalf("large body %d", rec.Code)
	}
}

func TestHealthAndAuthAndCORS(t *testing.T) {
	store := NewMemoryStore()
	open := testHandler(store, Config{}, nil)
	ok := doJSON(t, open, http.MethodGet, "/healthz", "", nil)
	if ok.Code != http.StatusOK || !strings.Contains(ok.Body.String(), `"status":"ok"`) || !strings.Contains(ok.Body.String(), `"db":"ok"`) {
		t.Fatalf("health %d %s", ok.Code, ok.Body.String())
	}

	down := testHandler(errPing{Store: store}, Config{}, nil)
	bad := doJSON(t, down, http.MethodGet, "/healthz", "", nil)
	if bad.Code != http.StatusServiceUnavailable || !strings.Contains(bad.Body.String(), `"status":"unavailable"`) {
		t.Fatalf("unready %d %s", bad.Code, bad.Body.String())
	}

	locked, token := authedHandler(t, store, Config{APIToken: "s3cret"})
	noAuth := doJSON(t, locked, http.MethodGet, "/api/v1/sync?since=0", "", nil)
	if noAuth.Code != http.StatusUnauthorized {
		t.Fatalf("missing token %d", noAuth.Code)
	}
	wrong := doJSON(t, locked, http.MethodPost, "/api/v1/sync", "nope", map[string]any{"items": []Item{}})
	if wrong.Code != http.StatusUnauthorized {
		t.Fatalf("wrong token %d", wrong.Code)
	}
	legacy := doJSON(t, locked, http.MethodGet, "/api/v1/sync?since=0", "s3cret", nil)
	if legacy.Code != http.StatusUnauthorized {
		t.Fatalf("shared API_TOKEN should no longer authorize sync, got %d", legacy.Code)
	}
	health := doJSON(t, locked, http.MethodGet, "/healthz", "", nil)
	if health.Code != http.StatusOK {
		t.Fatalf("health should not require a token, got %d", health.Code)
	}
	yes := doJSON(t, locked, http.MethodGet, "/api/v1/sync?since=0", token, nil)
	if yes.Code != http.StatusOK {
		t.Fatalf("good session %d %s", yes.Code, yes.Body.String())
	}

	cfg := Config{CORSOrigins: []string{"https://lyonplus.github.io"}}
	h := testHandler(store, cfg, nil)
	req := httptest.NewRequest(http.MethodOptions, "/api/v1/sync", nil)
	req.Header.Set("Origin", "https://lyonplus.github.io")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization,content-type")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("preflight %d", rec.Code)
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "https://lyonplus.github.io" {
		t.Fatalf("origin %q", rec.Header().Get("Access-Control-Allow-Origin"))
	}
	if !strings.Contains(strings.ToLower(rec.Header().Get("Access-Control-Allow-Headers")), "authorization") {
		t.Fatalf("headers %q", rec.Header().Get("Access-Control-Allow-Headers"))
	}
	if rec.Header().Get("Access-Control-Allow-Credentials") != "" {
		t.Fatal("credentials should not be enabled")
	}

	req = httptest.NewRequest(http.MethodGet, "/api/v1/sync?since=0", nil)
	req.Header.Set("Origin", "https://lyonplus.github.io")
	req.Header.Set("Authorization", "Bearer "+token)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("cors GET with Authorization %d %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "https://lyonplus.github.io" {
		t.Fatalf("cors origin on GET %q", rec.Header().Get("Access-Control-Allow-Origin"))
	}

	req = httptest.NewRequest(http.MethodGet, "/api/v1/sync?since=0", nil)
	req.Header.Set("Origin", "https://evil.example")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("evil origin reflected: %s", rec.Header().Get("Access-Control-Allow-Origin"))
	}

	star := testHandler(store, Config{AllowAllCORS: true}, nil)
	req = httptest.NewRequest(http.MethodGet, "/healthz", nil)
	req.Header.Set("Origin", "https://anywhere.example")
	rec = httptest.NewRecorder()
	star.ServeHTTP(rec, req)
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatalf("star %q", rec.Header().Get("Access-Control-Allow-Origin"))
	}
}

func TestStaticFilesDoNotShadowAPI(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(dir+"/index.html", []byte("<!DOCTYPE html><title>Cubby</title>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dir+"/sw.js", []byte("var CACHE"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dir+"/healthz", []byte("STATIC"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dir+"/manifest.webmanifest", []byte(`{"name":"Cubby"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	h := testHandler(NewMemoryStore(), Config{StaticDir: dir}, nil)

	res := httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/", nil))
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "Cubby") {
		t.Fatalf("index %d %s", res.Code, res.Body.String())
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/sw.js", nil))
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "CACHE") {
		t.Fatalf("sw %d %s", res.Code, res.Body.String())
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/manifest.webmanifest", nil))
	if res.Code != http.StatusOK || !strings.Contains(res.Header().Get("Content-Type"), "application/manifest+json") {
		t.Fatalf("manifest %d %s", res.Code, res.Header().Get("Content-Type"))
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/index.html", nil))
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "Cubby") {
		t.Fatalf("index.html %d %s", res.Code, res.Body.String())
	}
	if res.Header().Get("Cache-Control") != "no-cache" {
		t.Fatalf("index.html cache-control %q", res.Header().Get("Cache-Control"))
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/sw.js", nil))
	if res.Header().Get("Cache-Control") != "no-cache" {
		t.Fatalf("sw.js cache-control %q", res.Header().Get("Cache-Control"))
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"db":"ok"`) || strings.Contains(res.Body.String(), "STATIC") {
		t.Fatalf("health shadowed %d %s", res.Code, res.Body.String())
	}
	res = httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/api/v1/sync?since=0", nil))
	if res.Code != http.StatusUnauthorized {
		t.Fatalf("api shadowed %d %s", res.Code, res.Body.String())
	}
}

func TestRequestLogOmitsToken(t *testing.T) {
	var buf bytes.Buffer
	logger := log.New(&buf, "", 0)
	store := NewMemoryStore()
	h := testHandler(store, Config{}, logger)
	seedLogin(t, store, "tester", "password1", roleAdmin)
	token := loginToken(t, h, "tester", "password1")
	res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{}})
	if res.Code != http.StatusOK {
		t.Fatalf("status %d %s", res.Code, res.Body.String())
	}
	logged := buf.String()
	if strings.Contains(logged, token) {
		t.Fatalf("token leaked into log: %s", logged)
	}
	if !strings.Contains(logged, "POST /api/v1/sync 200") {
		t.Fatalf("log line: %s", logged)
	}
	buf.Reset()
	_ = doJSON(t, h, http.MethodGet, "/healthz", "", nil)
	if strings.Contains(buf.String(), "healthz") {
		t.Fatalf("successful health checks should stay out of the log: %s", buf.String())
	}
}

func TestGracefulShutdown(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	srv := &http.Server{Handler: testHandler(NewMemoryStore(), Config{}, nil)}
	ctx, cancel := context.WithCancel(context.Background())
	errCh := make(chan error, 1)
	go func() { errCh <- serveOn(srv, ln, ctx) }()

	resp, err := http.Get("http://" + ln.Addr().String() + "/healthz")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(body), `"status":"ok"`) {
		t.Fatalf("before shutdown %d %s", resp.StatusCode, body)
	}
	cancel()
	select {
	case err := <-errCh:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("shutdown timed out")
	}
	if _, err := http.Get("http://" + ln.Addr().String() + "/healthz"); err == nil {
		t.Fatal("server still accepted a request after shutdown")
	}
}

func TestConfig(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://logger:s3cret@db.internal:5432/cubby?sslmode=require")
	t.Setenv("API_TOKEN", "  ")
	t.Setenv("ADDR", "")
	t.Setenv("PORT", "9090")
	t.Setenv("CORS_ALLOWED_ORIGINS", " https://lyonplus.github.io, https://lyonplus.github.io ")
	t.Setenv("STATIC_DIR", "/srv")
	cfg, err := configFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Addr != ":9090" || cfg.APIToken != "" || cfg.StaticDir != "/srv" || cfg.AllowAllCORS {
		t.Fatalf("cfg %#v", cfg)
	}
	if len(cfg.CORSOrigins) != 1 || cfg.CORSOrigins[0] != "https://lyonplus.github.io" {
		t.Fatalf("origins %#v", cfg.CORSOrigins)
	}
	redacted := redactDatabaseURL(cfg.DatabaseURL)
	if strings.Contains(redacted, "s3cret") || !strings.Contains(redacted, "redacted") {
		t.Fatalf("redact %s", redacted)
	}

	t.Setenv("ADDR", ":8081")
	t.Setenv("API_TOKEN", "tok")
	t.Setenv("CORS_ALLOWED_ORIGINS", "*")
	cfg, err = configFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Addr != ":8081" || cfg.APIToken != "tok" || !cfg.AllowAllCORS {
		t.Fatalf("override %#v", cfg)
	}

	t.Setenv("DATABASE_URL", "")
	if _, err := configFromEnv(); err == nil {
		t.Fatal("expected missing DATABASE_URL to fail")
	}

	all, origins := parseOrigins(" * , https://example.com ")
	if !all || len(origins) != 1 {
		t.Fatalf("parse %#v %v", origins, all)
	}
}

func TestConnectFailureDoesNotHang(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	_, err := connect(ctx, "postgres://127.0.0.1:1/nope?sslmode=disable&connect_timeout=1", 1, time.Second)
	if err == nil {
		t.Fatal("expected connection failure")
	}
}

func TestPushErrorIsGeneric(t *testing.T) {
	store := NewMemoryStore()
	h, token := authedHandler(t, store, Config{})
	h = testHandler(failPush{Store: store}, Config{}, nil)
	res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{sampleItem("a", at(0), "x")}})
	if res.Code != http.StatusInternalServerError {
		t.Fatalf("status %d", res.Code)
	}
	if strings.Contains(res.Body.String(), "disk on fire") {
		t.Fatalf("internal error leaked: %s", res.Body.String())
	}
}

type errPing struct{ Store }

func (errPing) Ping(context.Context) error { return errString("down") }

type failPush struct{ Store }

func (failPush) Push(context.Context, []Item, *User) ([]PushResult, error) {
	return nil, errString("disk on fire")
}

type errString string

func (e errString) Error() string { return string(e) }
