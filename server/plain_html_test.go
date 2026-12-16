package server

import (
	"context"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestPlainHTML(t *testing.T) {
	s := fixture(t, "sqlite")
	ctx := context.Background()
	actor, session := owner(t, s)
	site, err := s.S.Settings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	site.Theme = "plain-html"
	if err := s.S.SaveSettings(ctx, actor, site); err != nil {
		t.Fatal(err)
	}
	post, err := s.S.Save(ctx, actor, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: "Visible once", Published: true}}})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/", "/?post=" + post.ID, "/login", "/?q=Visible", "/?preview=plain-html&view=public&sample=1", "/login?preview=plain-html&screen=login&view=public"} {
		sid := ""
		if strings.Contains(path, "preview=") {
			sid = session
		}
		w := get(s, path, sid)
		body := w.Body.String()
		if w.Code != 200 || !strings.Contains(body, "<main") {
			t.Fatalf("%s: %d", path, w.Code)
		}
		for _, css := range []string{"<style", " style=", `rel="stylesheet"`, `as="style"`, "/assets/app.css", "/assets/panel.css", "visually-hidden"} {
			if strings.Contains(body, css) {
				t.Errorf("%s unexpectedly contains %q", path, css)
			}
		}
		if !strings.Contains(path, "preview=") && !strings.HasPrefix(path, "/login") && strings.Count(body, "Visible once</p>") != 1 {
			t.Errorf("%s missing post body", path)
		}
	}
	site.Theme = "paper"
	if err := s.S.SaveSettings(ctx, actor, site); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(get(s, "/", "").Body.String(), "/assets/app.css") {
		t.Error("Paper lost its base styles")
	}
}

func TestPlainProse(t *testing.T) {
	const src = `<p><a href="https://example.com/a?x=1&amp;y=2">çığöşü12345678example</a> &lt;script&gt;</p><img src="/media/example" alt="a &amp; b"/>`
	got := plainProse(src)
	if !strings.Contains(got, `href="https://example.com/a?x=1&amp;y=2"`) || !strings.Contains(got, "çığöşü12345678<wbr>example") || !strings.Contains(got, "&lt;script&gt;") || !strings.Contains(got, `width="280"`) {
		t.Errorf("unexpected prose %s", got)
	}
}
