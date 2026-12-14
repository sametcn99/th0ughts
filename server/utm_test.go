package server

import (
	"context"
	"errors"
	"html"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestExternalPostLinks(t *testing.T) {
	rows := []feed.LinkParameter{
		{Key: "utm_source", Value: "garden", Enabled: true},
		{Key: "utm_medium", Value: "ignored"},
		{Key: "ref", Value: "Kıyı & deniz #1", Enabled: true},
	}
	const params = "utm_source=garden&ref=K%C4%B1y%C4%B1+%26+deniz+%231"
	for raw, want := range map[string]string{
		"https://external.test/a?x=?":                                   "https://external.test/a?x=?&" + params,
		"https://external.test/page":                                    "https://external.test/page?" + params,
		"//external.test/#toc":                                          "//external.test/?" + params + "#toc",
		"http://external.test/a?x=1&x=2#section":                        "http://external.test/a?x=1&x=2&" + params + "#section",
		"https://external.test/a?x=a%20b&%75TM_Source=manual&z=5#q?x=2": "https://external.test/a?x=a%20b&%75TM_Source=manual&z=5&ref=K%C4%B1y%C4%B1+%26+deniz+%231#q?x=2",
		"https://external.test/?":                                       "https://external.test/?" + params,
		"https://site.test.external.test":                               "https://site.test.external.test?" + params,
	} {
		got := taggedLink(raw, "localhost", "site.test", rows)
		if got != want || taggedLink(got, "localhost", "site.test", rows) != want {
			t.Errorf("%q got %q want %q", raw, got, want)
		}
	}
	for _, raw := range []string{"#a", "/archive", "../relative", "mailto:user@example.org", "tel:123", "ftp://external.test/path", "https://SITE.test.:8080/path", "//localhost:8000/path", "https://user@external.test/", "https://external.test/?X-Amz-Signature=abc", "https://cdn.test/?sig=abc", "https://cdn.test/?Signature=abc", "https://external.test/?utm_source=existing&ref=manual"} {
		if got := taggedLink(raw, "localhost", "site.test", rows); got != raw {
			t.Errorf("%q changed to %q", raw, got)
		}
	}
	r := httptest.NewRequest("GET", "https://local.test/", nil)
	site := feed.Settings{URL: "https://site.test", UTM: &feed.UTMSettings{Parameters: rows}}
	src := `[post](https://external.test/a?x=1#part "A & B") [home](https://site.test/x) [local](https://local.test/) [email](mailto:someone@example.org) ![photo](https://external.test/photo.png)`
	before := bodyHTML(src)
	if got := postBodyHTML(r, site, src); got != before {
		t.Fatal("disabled output changed", got)
	}
	site.UTM.Enabled = true
	got := html.UnescapeString(postBodyHTML(r, site, src))
	if strings.Count(got, "utm_source=") != 1 || !strings.Contains(got, "?x=1&"+params+"#part") || !strings.Contains(got, `rel="nofollow">post</a>`) || !strings.Contains(got, `src="https://external.test/photo.png"`) {
		t.Fatal(got)
	}
}

func TestUTMSettingsAndCache(t *testing.T) {
	ctx := context.Background()
	s := fixture(t, "sqlite")
	actor, session := owner(t, s)
	const src = "[visit](https://external.test/path?keep=yes#read)"
	post, err := s.S.Save(ctx, actor, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: src, Published: true}}})
	if err != nil {
		t.Fatal(err)
	}
	settings, err := s.S.Settings(ctx)
	if err != nil || settings.UTM != nil {
		t.Fatal("expected opt-in", err)
	}
	check := func(enabled bool) {
		t.Helper()
		for _, path := range []string{"/", "/?post=" + post.ID, "/feed.xml", "/feed.md", "/post/" + post.ID + ".md", "/api/v1/posts", "/api/v1/get_settings", "/login"} {
			res := get(s, path, "")
			body := html.UnescapeString(html.UnescapeString(res.Body.String()))
			want := enabled && (path == "/" || path == "/feed.xml" || strings.HasPrefix(path, "/?post="))
			if res.Code != 200 || strings.Contains(body, "?keep=yes&utm_source=campaign-test#read") != want || strings.Contains(body, "unused-private-value") || strings.Contains(body, `"utm":`) {
				t.Errorf("unexpected tracking state for %s (HTTP %d, want link %v)", path, res.Code, want)
			}
		}
	}
	check(false)
	settings.UTM = &feed.UTMSettings{Enabled: true, Parameters: []feed.LinkParameter{
		{Enabled: true, Key: "utm_source", Value: "campaign-test"}, {Key: "custom", Value: "unused-private-value"},
	}}
	if err = s.S.SaveSettings(ctx, actor, settings); err != nil {
		t.Fatal(err)
	}
	check(true)
	if !strings.Contains(get(s, "/api/v1/get_settings", session).Body.String(), "unused-private-value") {
		t.Fatal("missing private settings")
	}
	legacy := settings
	legacy.UTM = nil
	if err = s.S.SaveSettings(ctx, actor, legacy); err != nil {
		t.Fatal(err)
	}
	check(true)
	for _, invalid := range [][]feed.LinkParameter{
		{{Key: "bad&key", Value: "ok"}}, {{Key: "test", Value: " "}}, {{Key: "test", Value: "a\nb"}},
		{{Key: "test", Value: "ok"}, {Key: "TEST", Value: "ok"}}, {{Key: "test", Value: strings.Repeat("a", 257)}},
		make([]feed.LinkParameter, 21),
	} {
		bad := settings
		bad.UTM = &feed.UTMSettings{Enabled: true, Parameters: invalid}
		if err = s.S.SaveSettings(ctx, actor, bad); !errors.Is(err, feed.Invalid) {
			t.Fatal("accepted invalid parameters", err)
		}
	}
	check(true)
	settings.UTM.Enabled = false
	if err = s.S.SaveSettings(ctx, actor, settings); err != nil {
		t.Fatal(err)
	}
	check(false)
	stored, err := s.S.Get(ctx, actor, post.ID, true)
	if err != nil || stored.Text["en"].Body != src || stored.Revision != post.Revision {
		t.Fatal("post mutated", err)
	}
}
