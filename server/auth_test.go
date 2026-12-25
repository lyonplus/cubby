package main

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func TestPasswordHashAndLogin(t *testing.T) {
	passwordCost = bcrypt.MinCost
	hash, err := hashPassword("password1")
	if err != nil {
		t.Fatal(err)
	}
	if hash == "password1" || !strings.HasPrefix(hash, "$2") {
		t.Fatalf("hash %q", hash)
	}
	if !checkPassword(hash, "password1") {
		t.Fatal("correct password rejected")
	}
	if checkPassword(hash, "wrong-password") {
		t.Fatal("wrong password accepted")
	}
	if checkPassword("", "password1") {
		t.Fatal("empty hash accepted")
	}

	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	seedLogin(t, store, "Joe", "password1", roleAdmin)

	bad := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "Joe", "password": "nope-nope"})
	if bad.Code != http.StatusUnauthorized {
		t.Fatalf("bad login %d %s", bad.Code, bad.Body.String())
	}
	ok := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "joe", "password": "password1", "device": "phone"})
	if ok.Code != http.StatusOK {
		t.Fatalf("login %d %s", ok.Code, ok.Body.String())
	}
	var body struct {
		Token string `json:"token"`
		User  User   `json:"user"`
	}
	if err := json.Unmarshal(ok.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Token == "" || body.User.Username != "Joe" || body.User.PasswordHash != "" {
		t.Fatalf("login body %#v", body)
	}
	me := doJSON(t, h, http.MethodGet, "/api/v1/me", body.Token, nil)
	if me.Code != http.StatusOK || !strings.Contains(me.Body.String(), `"username":"Joe"`) {
		t.Fatalf("me %d %s", me.Code, me.Body.String())
	}
}

func TestLoginRateLimit(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	seedLogin(t, store, "joe", "password1", roleAdmin)
	for i := 0; i < 5; i++ {
		res := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "joe", "password": "wrong-password"})
		if res.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d: %d %s", i, res.Code, res.Body.String())
		}
	}
	blocked := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "joe", "password": "password1"})
	if blocked.Code != http.StatusTooManyRequests {
		t.Fatalf("expected rate limit, got %d %s", blocked.Code, blocked.Body.String())
	}
}

func TestSessionExpiryAndRevocation(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := Handler(Config{}, store, nil)
	seedLogin(t, store, "joe", "password1", roleAdmin)
	token := loginToken(t, h, "joe", "password1")

	ok := doJSON(t, h, http.MethodGet, "/api/v1/me", token, nil)
	if ok.Code != http.StatusOK {
		t.Fatalf("me %d", ok.Code)
	}

	store.mu.Lock()
	for id, session := range store.sessions {
		session.ExpiresAt = time.Now().UTC().Add(-time.Minute)
		store.sessions[id] = session
	}
	store.mu.Unlock()
	expired := doJSON(t, h, http.MethodGet, "/api/v1/me", token, nil)
	if expired.Code != http.StatusUnauthorized {
		t.Fatalf("expired session %d", expired.Code)
	}

	token = loginToken(t, h, "joe", "password1")
	logout := doJSON(t, h, http.MethodPost, "/api/v1/logout", token, map[string]any{})
	if logout.Code != http.StatusOK {
		t.Fatalf("logout %d %s", logout.Code, logout.Body.String())
	}
	after := doJSON(t, h, http.MethodGet, "/api/v1/me", token, nil)
	if after.Code != http.StatusUnauthorized {
		t.Fatalf("revoked session %d", after.Code)
	}
}

func TestAdminOnlyUsers(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	seedLogin(t, store, "admin", "password1", roleAdmin)
	seedLogin(t, store, "member", "password1", roleMember)
	adminTok := loginToken(t, h, "admin", "password1")
	memberTok := loginToken(t, h, "member", "password1")

	denied := doJSON(t, h, http.MethodGet, "/api/v1/users", memberTok, nil)
	if denied.Code != http.StatusForbidden {
		t.Fatalf("member list %d %s", denied.Code, denied.Body.String())
	}
	created := doJSON(t, h, http.MethodPost, "/api/v1/users", adminTok, map[string]any{
		"username": "sam", "password": "password1", "displayName": "Sam", "role": "member",
	})
	if created.Code != http.StatusCreated {
		t.Fatalf("create %d %s", created.Code, created.Body.String())
	}
	list := doJSON(t, h, http.MethodGet, "/api/v1/users", adminTok, nil)
	if list.Code != http.StatusOK || !strings.Contains(list.Body.String(), `"username":"sam"`) {
		t.Fatalf("list %d %s", list.Code, list.Body.String())
	}

	var createdBody struct {
		User User `json:"user"`
	}
	if err := json.Unmarshal(created.Body.Bytes(), &createdBody); err != nil {
		t.Fatal(err)
	}
	memberCreate := doJSON(t, h, http.MethodPost, "/api/v1/users", memberTok, map[string]any{
		"username": "nope", "password": "password1",
	})
	if memberCreate.Code != http.StatusForbidden {
		t.Fatalf("member create %d", memberCreate.Code)
	}
	patch := doJSON(t, h, http.MethodPatch, "/api/v1/users/"+createdBody.User.ID, memberTok, map[string]any{"displayName": "Nope"})
	if patch.Code != http.StatusForbidden {
		t.Fatalf("member patch %d", patch.Code)
	}
	reset := doJSON(t, h, http.MethodPost, "/api/v1/users/"+createdBody.User.ID+"/password", memberTok, map[string]any{"password": "password2"})
	if reset.Code != http.StatusForbidden {
		t.Fatalf("member reset %d", reset.Code)
	}
	revoke := doJSON(t, h, http.MethodPost, "/api/v1/users/"+createdBody.User.ID+"/revoke-sessions", memberTok, map[string]any{})
	if revoke.Code != http.StatusForbidden {
		t.Fatalf("member revoke %d", revoke.Code)
	}

	adminPatch := doJSON(t, h, http.MethodPatch, "/api/v1/users/"+createdBody.User.ID, adminTok, map[string]any{"displayName": "Samuel", "role": "member"})
	if adminPatch.Code != http.StatusOK || !strings.Contains(adminPatch.Body.String(), "Samuel") {
		t.Fatalf("admin patch %d %s", adminPatch.Code, adminPatch.Body.String())
	}
}

func TestCreatedByUpdatedByIgnoresClientClaims(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	admin, _ := seedLogin(t, store, "admin", "password1", roleAdmin)
	token := loginToken(t, h, "admin", "password1")
	item := sampleItem("coat", at(0), "hello")
	fake := "someone-else"
	item.CreatedBy = &fake
	item.UpdatedBy = &fake
	res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{item}})
	if res.Code != http.StatusOK {
		t.Fatalf("push %d %s", res.Code, res.Body.String())
	}
	page := doJSON(t, h, http.MethodGet, "/api/v1/sync?since=0", token, nil)
	var pulled struct {
		Items []Item `json:"items"`
	}
	if err := json.Unmarshal(page.Body.Bytes(), &pulled); err != nil {
		t.Fatal(err)
	}
	if len(pulled.Items) != 1 || pulled.Items[0].CreatedBy == nil || *pulled.Items[0].CreatedBy != admin.ID {
		t.Fatalf("createdBy %#v", pulled.Items)
	}
	if pulled.Items[0].UpdatedBy == nil || *pulled.Items[0].UpdatedBy != admin.ID {
		t.Fatalf("updatedBy %#v", pulled.Items[0].UpdatedBy)
	}
	if pulled.Items[0].CreatedByName != "admin" {
		t.Fatalf("createdByName %q", pulled.Items[0].CreatedByName)
	}
}

func TestHistoryPushPullDedupe(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	admin, _ := seedLogin(t, store, "admin", "password1", roleAdmin)
	token := loginToken(t, h, "admin", "password1")
	item := sampleItem("coat", at(0), "hello")
	if res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{item}}); res.Code != http.StatusOK {
		t.Fatalf("item push %d %s", res.Code, res.Body.String())
	}
	entry := HistoryEntry{
		ID:      "h1",
		ItemID:  "coat",
		UserID:  stringPtr("claimed-user"),
		Action:  "create",
		At:      at(0),
		Changes: json.RawMessage(`{"name":{"old":null,"new":"Winter coat"}}`),
	}
	first := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{}, "history": []HistoryEntry{entry}})
	if first.Code != http.StatusOK {
		t.Fatalf("history push %d %s", first.Code, first.Body.String())
	}
	var pushed struct {
		HistoryResults []HistoryPushResult `json:"historyResults"`
	}
	if err := json.Unmarshal(first.Body.Bytes(), &pushed); err != nil {
		t.Fatal(err)
	}
	if len(pushed.HistoryResults) != 1 || pushed.HistoryResults[0].Status != "accepted" {
		t.Fatalf("history result %s", first.Body.String())
	}
	again := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{}, "history": []HistoryEntry{entry}})
	if err := json.Unmarshal(again.Body.Bytes(), &pushed); err != nil {
		t.Fatal(err)
	}
	if pushed.HistoryResults[0].Status != "unchanged" {
		t.Fatalf("dedupe %s", again.Body.String())
	}
	pull := doJSON(t, h, http.MethodGet, "/api/v1/sync?since=0&historySince=0", token, nil)
	var page struct {
		History []HistoryEntry `json:"history"`
	}
	if err := json.Unmarshal(pull.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.History) != 1 || page.History[0].ID != "h1" {
		t.Fatalf("history pull %#v", page.History)
	}
	if page.History[0].UserID == nil || *page.History[0].UserID != admin.ID {
		t.Fatalf("history user %#v", page.History[0].UserID)
	}
	if page.History[0].UserDisplayName != "admin" {
		t.Fatalf("history name %q", page.History[0].UserDisplayName)
	}
	later := doJSON(t, h, http.MethodGet, "/api/v1/sync?since=0&historySince="+itoa(page.History[0].SyncRev), token, nil)
	if err := json.Unmarshal(later.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.History) != 0 {
		t.Fatalf("incremental history %#v", page.History)
	}
}

func TestChangeOwnPassword(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	seedLogin(t, store, "joe", "password1", roleMember)
	token := loginToken(t, h, "joe", "password1")
	bad := doJSON(t, h, http.MethodPost, "/api/v1/password", token, map[string]any{"currentPassword": "nope-nope", "newPassword": "password2"})
	if bad.Code != http.StatusUnauthorized {
		t.Fatalf("wrong current %d", bad.Code)
	}
	ok := doJSON(t, h, http.MethodPost, "/api/v1/password", token, map[string]any{"currentPassword": "password1", "newPassword": "password2"})
	if ok.Code != http.StatusOK {
		t.Fatalf("change %d %s", ok.Code, ok.Body.String())
	}
	old := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "joe", "password": "password1"})
	if old.Code != http.StatusUnauthorized {
		t.Fatalf("old password still works %d", old.Code)
	}
	next := doJSON(t, h, http.MethodPost, "/api/v1/login", "", map[string]any{"username": "joe", "password": "password2"})
	if next.Code != http.StatusOK {
		t.Fatalf("new password %d %s", next.Code, next.Body.String())
	}
}

func itoa(n int64) string {
	return strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(
		jsonNumber(n), "\n", ""), " ", ""))
}

func jsonNumber(n int64) string {
	b, _ := json.Marshal(n)
	return string(b)
}

func TestDisabledUserCannotSync(t *testing.T) {
	passwordCost = bcrypt.MinCost
	store := NewMemoryStore()
	h := testHandler(store, Config{}, nil)
	seedLogin(t, store, "admin", "password1", roleAdmin)
	member, _ := seedLogin(t, store, "member", "password1", roleMember)
	adminTok := loginToken(t, h, "admin", "password1")
	memberTok := loginToken(t, h, "member", "password1")
	res := doJSON(t, h, http.MethodPatch, "/api/v1/users/"+member.ID, adminTok, map[string]any{"disabled": true})
	if res.Code != http.StatusOK {
		t.Fatalf("disable %d %s", res.Code, res.Body.String())
	}
	sync := doJSON(t, h, http.MethodGet, "/api/v1/sync?since=0", memberTok, nil)
	if sync.Code != http.StatusUnauthorized {
		t.Fatalf("disabled sync %d", sync.Code)
	}
}

func TestPostgresAuthAndHistory(t *testing.T) {
	pool := openPG(t)
	store := NewPostgresStore(pool)
	passwordCost = bcrypt.MinCost
	h := testHandler(store, Config{}, nil)
	admin, _ := seedLogin(t, store, "admin", "password1", roleAdmin)
	token := loginToken(t, h, "admin", "password1")
	item := sampleItem("coat", at(0), "hello")
	fake := "claimed"
	item.CreatedBy = &fake
	if res := doJSON(t, h, http.MethodPost, "/api/v1/sync", token, map[string]any{"items": []Item{item}}); res.Code != http.StatusOK {
		t.Fatalf("push %d %s", res.Code, res.Body.String())
	}
	page, err := store.Pull(context.Background(), 0, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Items) != 1 || page.Items[0].CreatedBy == nil || *page.Items[0].CreatedBy != admin.ID {
		t.Fatalf("stamped %#v", page.Items)
	}
	entry := HistoryEntry{ID: "h1", ItemID: "coat", Action: "create", At: at(0), Changes: json.RawMessage(`{"name":{"new":"Winter coat"}}`)}
	if _, err := store.PushHistory(context.Background(), []HistoryEntry{entry}, &admin); err != nil {
		t.Fatal(err)
	}
	again, err := store.PushHistory(context.Background(), []HistoryEntry{entry}, &admin)
	if err != nil {
		t.Fatal(err)
	}
	if again[0].Status != "unchanged" {
		t.Fatalf("dedupe %#v", again)
	}
	hist, err := store.PullHistory(context.Background(), 0, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(hist.History) != 1 || hist.History[0].UserID == nil || *hist.History[0].UserID != admin.ID {
		t.Fatalf("history %#v", hist.History)
	}
}
