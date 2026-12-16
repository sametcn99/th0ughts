package server

import (
	"context"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestAnalyticsAudienceAndCache(t *testing.T) {
	ctx := context.Background()
	s := fixture(t, "sqlite")
	actor, session := owner(t, s)
	post, err := s.S.Save(ctx, actor, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: "Test", Published: true}}})
	if err != nil {
		t.Fatal(err)
	}
	site, err := s.S.Settings(ctx)
	if err != nil || site.Analytics != nil {
		t.Fatal("opt-in", err)
	}
	check := func(path, auth string, want bool) {
		t.Helper()
		w := get(s, path, auth)
		body := w.Body.String()
		policy := w.Header().Get("Content-Security-Policy")
		if w.Code != 200 || strings.Contains(body, "/assets/analytics.js") != want || strings.Contains(policy, "https://gateway.umami.is") != want || strings.Contains(policy, "unsafe-inline") || strings.Contains(policy, "disabled.test") || (auth == "" && strings.Contains(body, "disabled.test")) {
			t.Errorf("unexpected response for %s (owner %v) %d, policy %s", path, auth != "", w.Code, policy)
		}
		if want && (!strings.Contains(body, "analytics-choice") || !strings.Contains(body, "analytics-config") || strings.Contains(body, "</script><script>alert")) {
			t.Error("unsafe or missing config")
		}
	}
	check("/", "", false)
	site.Analytics = &feed.AnalyticsSettings{Enabled: true, Providers: []feed.AnalyticsProvider{
		{Enabled: true, Provider: "umami", ID: "public-id", Attributes: []feed.AnalyticsAttribute{{Name: "data-tag", Value: "</script><script>alert(1)</script>"}}},
		{Provider: "custom", Script: "https://disabled.test/script.js"},
	}}
	save := func() {
		t.Helper()
		if err := s.S.SaveSettings(ctx, actor, site); err != nil {
			t.Fatal(err)
		}
	}
	token := feed.Actor{Scopes: []string{"settings", "themes"}}
	if err := s.S.SaveSettings(ctx, token, site); !errors.Is(err, feed.Denied) {
		t.Fatal("settings token may inject scripts", err)
	}
	save()
	for _, path := range []string{"/", "/", "/?post=" + post.ID} {
		check(path, "", true)
	}
	for _, path := range []string{"/login", "/?preview=paper", "/?recover", "/?q=secret", "/feed.md", "/feed.xml", "/api/v1/get_settings"} {
		check(path, "", false)
	}
	for _, path := range []string{"/", "/?view=public", "/?preview=paper", "/login"} {
		check(path, session, false)
	}
	if !strings.Contains(get(s, "/api/v1/get_settings", session).Body.String(), "disabled.test") {
		t.Fatal("missing owner config")
	}
	for _, name := range []string{"DNT", "Sec-GPC"} {
		r := httptest.NewRequest("GET", "/", nil)
		r.Header.Set(name, "1")
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if strings.Contains(w.Body.String(), "analytics-config") || strings.Contains(w.Header().Get("Content-Security-Policy"), "umami.is") {
			t.Fatal("privacy header ignored", name)
		}
		check("/", "", true)
	}
	legacy := site
	legacy.Analytics = nil
	if err := s.S.SaveSettings(ctx, token, legacy); err != nil {
		t.Fatal(err)
	}
	check("/", "", true)
	site.Analytics.Scope = "post"
	save()
	check("/", "", false)
	check("/?post="+post.ID, "", true)
	site.Analytics.Scope = "feed"
	site.Analytics.IncludeSearch = true
	save()
	check("/?q=search", "", true)
	check("/?post="+post.ID, "", false)
	site.Analytics.Enabled = false
	save()
	check("/", "", false)
}
