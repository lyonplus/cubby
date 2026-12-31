package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

func init() {
	// The standard map does not know the PWA manifest extension.
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
}

type ctxKey int

const (
	ctxUser ctxKey = iota
	ctxSession
)

// Handler is the HTTP API plus optional static files. A nil logger uses the
// standard logger. Health checks that succeed are not logged, so kube probes
// do not fill the log; failures and every other request are logged.
func Handler(cfg Config, store Store, logger *log.Logger) http.Handler {
	if logger == nil {
		logger = log.Default()
	}
	mux := http.NewServeMux()
	h := &api{store: store, limiter: newLoginLimiter(), now: time.Now}
	mux.HandleFunc("GET /healthz", h.health)
	mux.HandleFunc("POST /api/v1/login", h.login)
	mux.HandleFunc("POST /api/v1/logout", h.logout)
	mux.HandleFunc("GET /api/v1/me", h.me)
	mux.HandleFunc("POST /api/v1/password", h.changePassword)
	mux.HandleFunc("GET /api/v1/directory", h.directory)
	mux.HandleFunc("GET /api/v1/users", h.listUsers)
	mux.HandleFunc("POST /api/v1/users", h.createUser)
	mux.HandleFunc("PATCH /api/v1/users/{id}", h.updateUser)
	mux.HandleFunc("DELETE /api/v1/users/{id}", h.deleteUser)
	mux.HandleFunc("POST /api/v1/users/{id}/password", h.resetPassword)
	mux.HandleFunc("POST /api/v1/users/{id}/revoke-sessions", h.revokeSessions)
	mux.HandleFunc("GET /api/v1/sync", h.pull)
	mux.HandleFunc("POST /api/v1/sync", h.push)
	if cfg.StaticDir != "" {
		mux.Handle("/", staticHandler(cfg.StaticDir))
	}
	return logRequests(logger, corsMiddleware(cfg, sessionMiddleware(h, mux)))
}

type api struct {
	store   Store
	limiter *loginLimiter
	now     func() time.Time
}

func (a *api) clock() time.Time {
	if a.now != nil {
		return a.now().UTC()
	}
	return time.Now().UTC()
}

func (a *api) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := a.store.Ping(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable", "db": "error"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "db": "ok"})
}

func (a *api) login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
		Device   string `json:"device"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		return
	}
	username := strings.TrimSpace(req.Username)
	ip := clientIP(r)
	if ok, retry := a.limiter.allow(username, ip); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(int(retry.Seconds())+1))
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "too many login attempts, try again later"})
		return
	}
	user, err := a.store.UserByUsername(r.Context(), username)
	hash := ""
	if err == nil {
		hash = user.PasswordHash
	} else if !errors.Is(err, errNotFound) {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	if err != nil || user.Disabled || !checkPassword(hash, req.Password) {
		_ = a.limiter.fail(username, ip)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid username or password"})
		return
	}
	a.limiter.succeed(username, ip)

	raw, hashTok, err := newSessionToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	id, err := newID()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	now := a.clock()
	device := clipDevice(req.Device)
	if device == "" {
		device = clipDevice(r.UserAgent())
	}
	session := Session{
		ID:          id,
		TokenHash:   hashTok,
		UserID:      user.ID,
		DeviceLabel: device,
		CreatedAt:   now,
		LastSeenAt:  now,
		ExpiresAt:   now.Add(sessionTTL),
	}
	if err := a.store.CreateSession(r.Context(), session); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token":     raw,
		"expiresAt": session.ExpiresAt,
		"user":      user.public(),
	})
}

func (a *api) logout(w http.ResponseWriter, r *http.Request) {
	session, _ := sessionFrom(r)
	if session.ID != "" {
		_ = a.store.RevokeSession(r.Context(), session.ID)
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *api) me(w http.ResponseWriter, r *http.Request) {
	user, _ := userFrom(r)
	writeJSON(w, http.StatusOK, map[string]any{"user": user.public()})
}

func (a *api) changePassword(w http.ResponseWriter, r *http.Request) {
	user, _ := userFrom(r)
	var req struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		return
	}
	full, err := a.store.UserByID(r.Context(), user.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not change password"})
		return
	}
	if !checkPassword(full.PasswordHash, req.CurrentPassword) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "current password is incorrect"})
		return
	}
	hash, err := hashPassword(req.NewPassword)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	full.PasswordHash = hash
	full.UpdatedAt = a.clock()
	if _, err := a.store.UpdateUser(r.Context(), full); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not change password"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *api) directory(w http.ResponseWriter, r *http.Request) {
	users, err := a.store.Directory(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read users"})
		return
	}
	if users == nil {
		users = []DirectoryUser{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

func (a *api) listUsers(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	users, err := a.store.ListUsers(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not list users"})
		return
	}
	if users == nil {
		users = []User{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

func (a *api) createUser(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	var req struct {
		Username    string `json:"username"`
		Password    string `json:"password"`
		DisplayName string `json:"displayName"`
		Role        string `json:"role"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		return
	}
	username, err := normalizeUsername(req.Username)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	display, err := normalizeDisplayName(req.DisplayName, username)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	role, err := normalizeRole(req.Role)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	hash, err := hashPassword(req.Password)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	id, err := newID()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create user"})
		return
	}
	now := a.clock()
	created, err := a.store.CreateUser(r.Context(), User{
		ID:           id,
		Username:     username,
		DisplayName:  display,
		PasswordHash: hash,
		Role:         role,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if errors.Is(err, errUsernameTaken) {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "username is already taken"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create user"})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"user": created})
}

func (a *api) updateUser(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	target, err := a.store.UserByID(r.Context(), id)
	if errors.Is(err, errNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update user"})
		return
	}
	if target.Disabled {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	}
	var req struct {
		DisplayName *string `json:"displayName"`
		Role        *string `json:"role"`
		Disabled    *bool   `json:"disabled"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		return
	}
	actor, _ := userFrom(r)
	if req.DisplayName != nil {
		display, err := normalizeDisplayName(*req.DisplayName, target.Username)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		target.DisplayName = display
	}
	if req.Role != nil {
		role, err := normalizeRole(*req.Role)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		if actor.ID == target.ID && target.Role == roleAdmin && role != roleAdmin {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "cannot demote yourself"})
			return
		}
		target.Role = role
	}
	if req.Disabled != nil {
		if actor.ID == target.ID && *req.Disabled {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "cannot delete yourself"})
			return
		}
		target.Disabled = *req.Disabled
	}
	if err := a.guardLastAdmin(r.Context(), target); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	target.UpdatedAt = a.clock()
	updated, err := a.store.UpdateUser(r.Context(), target)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update user"})
		return
	}
	if target.Disabled {
		_ = a.store.RevokeUserSessions(r.Context(), target.ID)
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": updated})
}

func (a *api) deleteUser(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	target, err := a.store.UserByID(r.Context(), id)
	if errors.Is(err, errNotFound) || (err == nil && target.Disabled) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not delete user"})
		return
	}
	actor, _ := userFrom(r)
	if actor.ID == target.ID {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "cannot delete yourself"})
		return
	}
	target.Disabled = true
	if err := a.guardLastAdmin(r.Context(), target); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	target.UpdatedAt = a.clock()
	if _, err := a.store.UpdateUser(r.Context(), target); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not delete user"})
		return
	}
	_ = a.store.RevokeUserSessions(r.Context(), target.ID)
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *api) resetPassword(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	target, err := a.store.UserByID(r.Context(), id)
	if errors.Is(err, errNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not reset password"})
		return
	}
	if target.Disabled {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	}
	var req struct {
		Password string `json:"password"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		return
	}
	hash, err := hashPassword(req.Password)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	target.PasswordHash = hash
	target.UpdatedAt = a.clock()
	if _, err := a.store.UpdateUser(r.Context(), target); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not reset password"})
		return
	}
	_ = a.store.RevokeUserSessions(r.Context(), target.ID)
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *api) revokeSessions(w http.ResponseWriter, r *http.Request) {
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	if _, err := a.store.UserByID(r.Context(), id); errors.Is(err, errNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
		return
	} else if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not revoke sessions"})
		return
	}
	if err := a.store.RevokeUserSessions(r.Context(), id); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not revoke sessions"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *api) guardLastAdmin(ctx context.Context, next User) error {
	current, err := a.store.UserByID(ctx, next.ID)
	if err != nil {
		return err
	}
	wasAdmin := current.Role == roleAdmin && !current.Disabled
	stillAdmin := next.Role == roleAdmin && !next.Disabled
	if wasAdmin && !stillAdmin {
		n, err := a.store.CountActiveAdmins(ctx)
		if err != nil {
			return err
		}
		if n <= 1 {
			return errors.New("cannot delete or demote the last admin")
		}
	}
	return nil
}

func (a *api) pull(w http.ResponseWriter, r *http.Request) {
	since, err := parseSince(r, "since")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	historySince, err := parseSince(r, "historySince")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "historySince must be a non-negative integer sync cursor"})
		return
	}
	limit, err := parseLimit(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	page, err := a.store.Pull(r.Context(), since, limit)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read items"})
		return
	}
	if page.Items == nil {
		page.Items = []Item{}
	}
	history, err := a.store.PullHistory(r.Context(), historySince, limit)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read history"})
		return
	}
	if history.History == nil {
		history.History = []HistoryEntry{}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"since":          page.Since,
		"cursor":         page.Cursor,
		"hasMore":        page.HasMore,
		"items":          page.Items,
		"historySince":   history.Since,
		"historyCursor":  history.Cursor,
		"historyHasMore": history.HasMore,
		"history":        history.History,
	})
}

func (a *api) push(w http.ResponseWriter, r *http.Request) {
	user, _ := userFrom(r)
	body := http.MaxBytesReader(w, r.Body, 8<<20)
	defer body.Close()
	dec := json.NewDecoder(body)
	var req struct {
		Items   []Item         `json:"items"`
		History []HistoryEntry `json:"history"`
	}
	if err := dec.Decode(&req); err != nil {
		status := http.StatusBadRequest
		msg := "invalid JSON body"
		var max *http.MaxBytesError
		if errors.As(err, &max) {
			status = http.StatusRequestEntityTooLarge
			msg = "request body is too large"
		}
		writeJSON(w, status, map[string]string{"error": msg})
		return
	}
	if req.Items == nil && req.History == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "items array is required"})
		return
	}
	if req.Items == nil {
		req.Items = []Item{}
	}
	if len(req.Items) > maxPushBatch {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "too many items in one push"})
		return
	}
	if len(req.History) > maxPushBatch {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "too many history entries in one push"})
		return
	}
	for i, it := range req.Items {
		if err := validateItem(it, i); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
	}
	for i, entry := range req.History {
		if err := validateHistory(entry, i); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
	}
	results, err := a.store.Push(r.Context(), req.Items, &user)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not save items"})
		return
	}
	if results == nil {
		results = []PushResult{}
	}
	historyResults := []HistoryPushResult{}
	if len(req.History) > 0 {
		historyResults, err = a.store.PushHistory(r.Context(), req.History, &user)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not save history"})
			return
		}
		if historyResults == nil {
			historyResults = []HistoryPushResult{}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"results": results, "historyResults": historyResults})
}

func parseSince(r *http.Request, key string) (int64, error) {
	raw := strings.TrimSpace(r.URL.Query().Get(key))
	if raw == "" {
		return 0, nil
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		return 0, errors.New("since must be a non-negative integer sync cursor")
	}
	return n, nil
}

func parseLimit(r *http.Request) (int, error) {
	raw := strings.TrimSpace(r.URL.Query().Get("limit"))
	if raw == "" {
		return defaultPullLimit, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 1 {
		return 0, errors.New("limit must be a positive integer")
	}
	if n > maxPullLimit {
		n = maxPullLimit
	}
	return n, nil
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dest any) error {
	body := http.MaxBytesReader(w, r.Body, 1<<20)
	defer body.Close()
	dec := json.NewDecoder(body)
	if err := dec.Decode(dest); err != nil {
		status := http.StatusBadRequest
		msg := "invalid JSON body"
		var max *http.MaxBytesError
		if errors.As(err, &max) {
			status = http.StatusRequestEntityTooLarge
			msg = "request body is too large"
		}
		writeJSON(w, status, map[string]string{"error": msg})
		return err
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
}

func sessionMiddleware(a *api, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions || r.URL.Path == "/healthz" || r.URL.Path == "/api/v1/login" || !strings.HasPrefix(r.URL.Path, "/api/") {
			next.ServeHTTP(w, r)
			return
		}
		raw := bearerToken(r.Header.Get("Authorization"))
		if raw == "" {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "missing or invalid session"})
			return
		}
		session, user, err := a.store.SessionByTokenHash(r.Context(), hashToken(raw))
		now := a.clock()
		if err != nil || session.Revoked || user.Disabled || !session.ExpiresAt.After(now) {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "missing or invalid session"})
			return
		}
		if now.Sub(session.LastSeenAt) >= sessionTouchEvery {
			_ = a.store.TouchSession(r.Context(), session.ID, now, now.Add(sessionTTL))
		}
		ctx := context.WithValue(r.Context(), ctxUser, user)
		ctx = context.WithValue(ctx, ctxSession, session)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func userFrom(r *http.Request) (User, bool) {
	user, ok := r.Context().Value(ctxUser).(User)
	return user, ok
}

func sessionFrom(r *http.Request) (Session, bool) {
	session, ok := r.Context().Value(ctxSession).(Session)
	return session, ok
}

func requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	user, ok := userFrom(r)
	if !ok || !user.isAdmin() {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "admin only"})
		return false
	}
	return true
}

func bearerToken(header string) string {
	const prefix = "Bearer "
	if len(header) < len(prefix) || !strings.EqualFold(header[:len(prefix)], prefix) {
		return ""
	}
	return strings.TrimSpace(header[len(prefix):])
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func corsMiddleware(cfg Config, next http.Handler) http.Handler {
	allowed := map[string]struct{}{}
	for _, origin := range cfg.CORSOrigins {
		allowed[origin] = struct{}{}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && (cfg.AllowAllCORS || containsOrigin(allowed, origin)) {
			if cfg.AllowAllCORS {
				w.Header().Set("Access-Control-Allow-Origin", "*")
			} else {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
			}
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Max-Age", "600")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func containsOrigin(allowed map[string]struct{}, origin string) bool {
	_, ok := allowed[origin]
	return ok
}

type statusWriter struct {
	http.ResponseWriter
	status int
	n      int
}

func (s *statusWriter) WriteHeader(code int) {
	if s.status == 0 {
		s.status = code
	}
	s.ResponseWriter.WriteHeader(code)
}

func (s *statusWriter) Write(b []byte) (int, error) {
	if s.status == 0 {
		s.status = http.StatusOK
	}
	n, err := s.ResponseWriter.Write(b)
	s.n += n
	return n, err
}

func staticHandler(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		if r.URL.Path == "/index.html" {
			file, err := os.Open(filepath.Join(dir, "index.html"))
			if err != nil {
				http.NotFound(w, r)
				return
			}
			defer file.Close()
			info, err := file.Stat()
			if err != nil {
				http.Error(w, "could not read index.html", http.StatusInternalServerError)
				return
			}
			http.ServeContent(w, r, "index.html", info.ModTime(), file)
			return
		}
		files.ServeHTTP(w, r)
	})
}

func logRequests(logger *log.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w}
		next.ServeHTTP(sw, r)
		if sw.status == 0 {
			sw.status = http.StatusOK
		}
		if r.URL.Path == "/healthz" && sw.status == http.StatusOK {
			return
		}
		logger.Printf("%s %s %d %dB %s", r.Method, r.URL.Path, sw.status, sw.n, time.Since(start).Truncate(time.Millisecond))
	})
}

// serveOn listens until ctx is cancelled, then shuts the server down.
// ListenAndServe's ErrServerClosed is not returned as a failure.
func serveOn(srv *http.Server, ln net.Listener, ctx context.Context) error {
	errCh := make(chan error, 1)
	go func() {
		err := srv.Serve(ln)
		if errors.Is(err, http.ErrServerClosed) {
			err = nil
		}
		errCh <- err
	}()
	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		sh, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		err := srv.Shutdown(sh)
		<-errCh
		return err
	}
}
