package main

import (
	"bytes"
	"context"
	"syscall/js"
	"time"

	"github.com/sametcn99/th0ughts/feed"
)

func (a *application) seed(msg js.Value) error {
	ctx := context.Background()
	if msg.Get("setup").Truthy() {
		return nil
	}
	if err := a.A.Setup(ctx, "th0ughts-demo", false); err != nil {
		return err
	}
	session, err := a.A.Session(ctx)
	if err != nil {
		return err
	}
	a.cookies["__Host-session"] = session
	owner := a.A.Resolve(ctx, "session", session)
	site, err := a.S.Settings(ctx)
	if err != nil {
		return err
	}
	lang := msg.Get("lang").String()
	site.Lang = lang
	site.Author = "Deniz Kaya"
	site.Description = map[string]string{"en": "Field notes on art, code and the Bosphorus.", "tr": "Sanat, kod ve Boğaz üzerine notlar."}[lang]
	site.Comments.Mode = "open"
	if err = a.S.SaveSettings(ctx, owner, site); err != nil {
		return err
	}
	media, err := a.L.Upload(ctx, owner, bytes.NewReader(fromJS(msg.Get("picture"))))
	if err != nil {
		return err
	}
	posts := msg.Get("posts")
	now := time.Now()
	for i := 0; i < posts.Length(); i++ {
		item := posts.Index(i)
		p := feed.Post{ID: feed.ID(12), Original: "en", Text: map[string]feed.Translation{}, Tags: []string{item.Get("tag").String()}, Pinned: i == 0, Revision: 1}
		for _, l := range []string{"en", "tr"} {
			text := item.Get(l)
			p.Text[l] = feed.Translation{Body: text.Index(0).String(), Title: text.Index(1).String(), Published: !item.Get("draft").Truthy()}
		}
		if item.Get("picture").Truthy() {
			p.Media = []string{media.ID}
			media.Post = p.ID
			if err = feed.Write(ctx, a.db, "media", media.ID, media, 0, false); err != nil {
				return err
			}
		}
		p.Created = now.Add(-time.Duration(i) * 7 * time.Hour).UnixMilli()
		p.Updated = p.Created
		rank := p.Created
		if p.Pinned {
			rank += 1 << 54
		}
		if err = feed.Write(ctx, a.db, "post", p.ID, p, rank, p.Visible()); err != nil {
			return err
		}
		if i == 0 {
			body := map[string]string{"en": "I tried the night sky in Starport. Which theme is your favorite?", "tr": "Starport’un gece göğünü denedim. Sen en çok hangi temayı sevdin?"}[lang]
			if _, err = a.L.SubmitDomainCheckedComment(ctx, p.ID, "", "Ada", body, "text", nil); err != nil {
				return err
			}
		}
	}
	site.Comments.Mode = "review"
	if err = a.S.SaveSettings(ctx, owner, site); err != nil {
		return err
	}
	first, err := a.S.List(ctx, owner, feed.Filter{Lang: lang, Limit: 1})
	if err != nil {
		return err
	}
	_, err = a.L.SubmitDomainCheckedComment(ctx, first.Posts[0].ID, "", "Mina", map[string]string{"en": "Can we see the sketches too?", "tr": "Eskizleri de görebilir miyiz?"}[lang], "text", nil)
	return err
}
