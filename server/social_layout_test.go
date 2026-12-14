package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"strings"
	"testing"

	"github.com/sametcn99/th0ughts/feed"
)

func TestSocialTimelineProjection(t *testing.T) {
	s := fixture(t, "sqlite")
	actor, session := owner(t, s)
	ctx := context.Background()
	site, err := s.S.Settings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	site.Author = "Ada & Co"
	site.Theme = "x-dark"
	if err = s.S.SaveSettings(ctx, actor, site); err != nil {
		t.Fatal(err)
	}
	data, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=")
	if err != nil {
		t.Fatal(err)
	}
	image, err := s.L.Upload(ctx, actor, bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	post, err := s.S.Save(ctx, actor, feed.Post{Original: "en", Tags: []string{"sea"}, Text: map[string]feed.Translation{
		"en": {Body: "Text only", Published: true},
		"tr": {Body: "Visible to owner", Media: []string{image.ID}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	check := func(query, token string, want bool) {
		t.Helper()
		res := get(s, query, token)
		if res.Code != 200 || strings.Contains(res.Body.String(), `data-post-id="`+post.ID+`"`) != want {
			t.Fatalf("unexpected media projection at %s, want post %t", query, want)
		}
		if token == "" && strings.Contains(res.Body.String(), "Visible to owner") {
			t.Fatal("draft translation leaked in sidebar or result")
		}
	}
	path := "/?lang=tr&tag=sea&tab=media"
	check(path, "", false)
	check(path, session, true)
	check(path+"&view=public", session, false)
	tr := post.Text["tr"]
	tr.Published = true
	tr.Body = "Public image"
	post.Text["tr"] = tr
	if _, err = s.S.Save(ctx, actor, post); err != nil {
		t.Fatal(err)
	}
	check(path, "", true)
	check(path+"&q=other", "", false)
	check("/?lang=en&tab=media", "", false)
	check("/?lang=en", "", true)
}
