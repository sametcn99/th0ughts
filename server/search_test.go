package server

import (
	"context"
	"net/url"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestSearchListingFormats(t *testing.T) {
	s := fixture(t, "sqlite")
	a, session := owner(t, s)
	for _, body := range []string{"coastal garden", "coastal station", "coastal draft"} {
		_, err := s.S.Save(context.Background(), a, feed.Post{
			Original: "en", Tags: []string{"harbor"},
			Text: map[string]feed.Translation{"en": {Body: body, Published: body != "coastal draft"}},
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	paths := []string{"/", "/feed.xml", "/feed.md", "/api/v1/posts"}
	for _, path := range paths {
		query := url.Values{"lang": {"en"}, "view": {"public"}, "q": {"#harbor coastal -station since:2000-01-01 sort:updated"}}
		res := get(s, path+"?"+query.Encode(), session)
		body := res.Body.String()
		if res.Code != 200 || !strings.Contains(body, "coastal garden") || strings.Contains(body, "coastal station") || strings.Contains(body, "coastal draft") {
			t.Errorf("incorrect search projection at %s, code %d", path, res.Code)
		}
	}
	q := "?lang=en&q=is%3Adraft+sort%3Aoldest"
	if !strings.Contains(get(s, "/"+q, session).Body.String(), "coastal draft") {
		t.Fatal("missing owner's draft")
	}
	for _, path := range paths {
		if strings.Contains(get(s, path+q, "").Body.String(), "coastal draft") {
			t.Fatal("draft leaked at", path)
		}
	}
	long := "?lang=tr&q=" + strings.Repeat("a+", 65)
	if res := get(s, "/"+long, ""); res.Code != 200 || !strings.Contains(res.Body.String(), s.catalog["tr"]["search_too_long"]) {
		t.Fatal("missing localized search limit")
	}
	if res := get(s, "/api/v1/posts"+long, ""); res.Code != 400 {
		t.Fatal("search limit status", res.Code)
	}
}
