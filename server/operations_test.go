package server

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/sametcn99/th0ughts/feed"
	"github.com/sametcn99/th0ughts/storage"
)

// The TLS endpoint and the HTTP upstream are both local. The proxy preserves
// the public authority, as required by the deployment guide.
func TestHTTPSProxySession(t *testing.T) {
	s := fixture(t, "sqlite")
	a, _ := owner(t, s)
	ctx := context.Background()
	prefs, err := s.S.Settings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	prefs.URL = "https://example.com"
	if err = s.S.SaveSettings(ctx, a, prefs); err != nil {
		t.Fatal(err)
	}
	upstream := httptest.NewServer(s)
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	proxy := httptest.NewTLSServer(httputil.NewSingleHostReverseProxy(target))
	defer proxy.Close()
	client := proxy.Client()
	client.Transport.(*http.Transport).TLSClientConfig.ServerName = "example.com"
	post, err := s.S.Save(ctx, a, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: "Public note", Published: true}, "tr": {Body: "Private preview"}}})
	if err != nil {
		t.Fatal(err)
	}
	preview := "/?post=" + post.ID + "&lang=tr"
	var bodyText string
	var session *http.Cookie
	request := func(method, path, body string) *http.Response {
		t.Helper()
		req, err := http.NewRequest(method, proxy.URL+path, strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		req.Host = "example.com"
		if method == "POST" {
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Origin", prefs.URL)
			req.Header.Set("X-Th0ughts-Request", "1")
		}
		if session != nil {
			req.AddCookie(session)
		}
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		data, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		bodyText = string(data)
		if res.StatusCode != 200 || len(res.TLS.VerifiedChains) == 0 || res.Header.Get("Strict-Transport-Security") != "max-age=31536000; includeSubDomains" || (path != preview || session != nil) && !strings.Contains(res.Header.Get("Cache-Control"), "no-store") {
			t.Fatalf("unexpected transport or cache policy at %s", path)
		}
		return res
	}
	request("GET", "/login", "")
	login := request("POST", "/auth/login", `{"password":"a-local-test-password"}`)
	for _, c := range login.Cookies() {
		if c.Name == "__Host-session" {
			session = c
		}
	}
	if session == nil || !session.Secure || !session.HttpOnly || session.SameSite != http.SameSiteStrictMode || session.Domain != "" || session.Path != "/" || session.MaxAge != 43200 {
		t.Fatal("session attributes")
	}
	if !s.A.Resolve(ctx, "session", session.Value).Owner {
		t.Fatal("login failed")
	}
	request("GET", preview, "")
	if !strings.Contains(bodyText, "Private preview") || !strings.Contains(bodyText, prefs.URL) {
		t.Fatal("missing private preview or canonical address")
	}
	logout := request("POST", "/auth/logout", "{}")
	cleared := false
	for _, c := range logout.Cookies() {
		if c.Name == session.Name && c.MaxAge < 0 {
			cleared = true
		}
	}
	if !cleared || s.A.Resolve(ctx, "session", session.Value).Owner {
		t.Fatal("logout did not close the session")
	}
	session = nil
	request("GET", preview, "")
	if strings.Contains(bodyText, "Private preview") || !strings.Contains(bodyText, "Public note") {
		t.Fatal("unexpected anonymous response after logout")
	}
}

// Exercise the portable ZIP through both HTTP handlers and a separate
// encrypted storage layer. Neither the archive nor the key is a test artifact.
func TestEncryptedRecoveryDrill(t *testing.T) {
	ctx := context.Background()
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	src := fixture(t, "sqlite")
	actor, token := owner(t, src)
	dst := fixture(t, "json-dir")
	reader, destToken := owner(t, dst)
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	defer slog.SetDefault(previous)
	site, err := src.S.Settings(ctx)
	check(err)
	site.Comments = feed.CommentPolicy{Mode: "open"}
	site.Analytics = &feed.AnalyticsSettings{Enabled: true, Providers: []feed.AnalyticsProvider{{Provider: "simple", Enabled: true}}}
	check(src.S.SaveSettings(ctx, actor, site))
	photo, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=")
	check(err)
	media, err := src.L.Upload(ctx, actor, bytes.NewReader(photo))
	check(err)
	p, err := src.S.Save(ctx, actor, feed.Post{Original: "tr", Media: []string{media.ID}, Text: map[string]feed.Translation{"tr": {Body: "Kıyı", Published: true}, "en": {Body: "Private translation"}}})
	check(err)
	draft, err := src.S.Save(ctx, actor, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: "Draft sentinel"}}})
	check(err)
	_, err = src.L.SubmitVerifiedComment(ctx, p.ID, "", "Reader", "A note", "text", nil)
	check(err)
	const total = 1000
	for i := 2; i < total; i++ {
		sample := draft
		sample.ID = feed.ID(12)
		sample.Created -= int64(i)
		sample.Updated = sample.Created
		check(feed.Write(ctx, src.S.DB, "post", sample.ID, sample, sample.Created, false))
	}
	snapshot := time.Now()
	backup := get(src, "/api/v1/backup", token)
	if backup.Code != 200 {
		t.Fatal("backup failed", backup.Code)
	}
	key := make([]byte, 32)
	_, err = rand.Read(key)
	check(err)
	block, err := aes.NewCipher(key)
	check(err)
	gcm, err := cipher.NewGCMWithRandomNonce(block)
	check(err)
	file := filepath.Join(t.TempDir(), "backup.enc")
	check(os.WriteFile(file, gcm.Seal(nil, nil, backup.Body.Bytes(), nil), 0600))
	started := time.Now()
	sealed, err := os.ReadFile(file)
	check(err)
	zip, err := gcm.Open(nil, nil, sealed, nil)
	check(err)
	req := httptest.NewRequest("POST", "/api/v1/restore", bytes.NewReader(zip))
	req.AddCookie(&http.Cookie{Name: "__Host-session", Value: destToken})
	req.Header.Set("X-Th0ughts-Request", "1")
	w := httptest.NewRecorder()
	dst.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatal("restore failed", w.Code)
	}
	prefs, err := dst.S.Settings(ctx)
	check(err)
	if prefs.Analytics == nil || prefs.Analytics.Enabled || len(prefs.Analytics.Providers) != 1 {
		t.Fatal("restored analytics must remain paused until owner review")
	}
	restored, err := dst.S.Get(ctx, reader, p.ID, true)
	check(err)
	private, err := dst.S.Get(ctx, reader, draft.ID, true)
	check(err)
	if restored.Text["en"].Body != "Private translation" || restored.Text["tr"].Body != "Kıyı" || len(restored.Text) != 2 || private.Visible() || private.Text["en"].Body != "Draft sentinel" {
		t.Fatal("recovered content mismatch")
	}
	for kind, want := range map[string]int{"post": total, "media": 1, "comment": 1} {
		rows, err := dst.S.DB.List(ctx, storage.Query{Kind: kind, Limit: total + 1})
		check(err)
		if len(rows) != want {
			t.Fatalf("unexpected %s count %d", kind, len(rows))
		}
	}
	if !bytes.Equal(get(dst, "/media/"+media.ID, "").Body.Bytes(), photo) {
		t.Fatal("media mismatch")
	}
	public := get(dst, "/?lang=en", "")
	if public.Code != 200 || !strings.Contains(public.Body.String(), "Kıyı") || strings.Contains(public.Body.String(), "Private translation") || strings.Contains(public.Body.String(), "Draft sentinel") || get(dst, "/?post="+draft.ID, "").Code != 404 {
		t.Fatal("anonymous view mismatch")
	}
	for _, secret := range []string{token, destToken, "Private translation", "Draft sentinel", "Kıyı", "A note"} {
		if strings.Contains(logs.String(), secret) {
			t.Fatal("private content in audit log")
		}
	}
	if !strings.Contains(logs.String(), `"action":"restore"`) || !strings.Contains(logs.String(), `"action":"backup"`) {
		t.Fatal("missing audit events")
	}
	elapsed := time.Since(started)
	age := started.Sub(snapshot)
	check(os.Remove(file))
	if _, err = os.Stat(file); !os.IsNotExist(err) {
		t.Fatal("backup cleanup failed")
	}
	for _, dir := range []string{src.dir, dst.dir} {
		for _, pattern := range []string{".backup-*", ".restore-*"} {
			paths, err := filepath.Glob(filepath.Join(dir, pattern))
			check(err)
			if len(paths) > 0 {
				t.Fatal("temporary archive retained")
			}
		}
	}
	t.Logf("recovery drill including checks: %s posts=%d bytes=%d age_ms=%d removed=true", elapsed, total, len(sealed), age.Milliseconds())
}
