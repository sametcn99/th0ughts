package server

import (
	"context"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestGeoScenes(t *testing.T) {
	s := fixture(t, "sqlite")
	ctx := context.Background()
	actor, _ := owner(t, s)
	p, err := s.S.Save(ctx, actor, feed.Post{Original: "en", Text: map[string]feed.Translation{"en": {Body: "Test", Published: true}}})
	if err != nil {
		t.Fatal(err)
	}
	site, err := s.S.Settings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"geocities-cyberpunk", "geocities-detention-fm", "geocities-matrix", "vaporwave", "geocities-toad", "paper"} {
		site.Theme = id
		if err := s.S.SaveSettings(ctx, actor, site); err != nil {
			t.Fatal(err)
		}
		for _, path := range []string{"/", "/?post=" + p.ID, "/login", "/feed.xml", "/feed.md"} {
			w := get(s, path, "")
			body := w.Body.String()
			animated := id != "paper" && !strings.HasPrefix(path, "/feed.")
			scene := animated && id != "geocities-toad"
			if w.Code != 200 || strings.Contains(body, "geo-scenes.css") != scene || strings.Contains(body, `<svg class="banner-art"`) != scene ||
				strings.Contains(body, "geo-motion.css") != animated || strings.Contains(body, `class="pause-motion"`) != animated {
				t.Errorf("unexpected scene assets for %s at %s (%d)", id, path, w.Code)
			}
		}
	}
}
