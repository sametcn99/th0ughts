package server

import (
	"fmt"
	"net/url"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/sametcn99/th0ughts/feed"
)

// Only the host renders navigation targets, icons and buttons. A theme file
// may place the slots but never supplies executable markup.
var socialPaths = map[string]string{
	"home":     "M3 10 12 2l9 8v11h-6v-7H9v7H3z",
	"explore":  "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6",
	"media":    "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l6-6 4 4 3-3 5 5M17 8a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0Z",
	"profile":  "M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM3 21c0-9 18-9 18 0Z",
	"like":     "M12 21C8 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-6 10-10 13Z",
	"bookmark": "M5 3q0-1 1-1h12q1 0 1 1v19l-7-5-7 5Z",
	"compose":  "M4 20 6 14 17 3q1-1 2 0l2 2q1 1 0 2L10 18 4 20Zm10-14 4 4M2 6h7M5.5 2.5v7",
	"reply":    "M13 3h-3a8 8 0 1 0 0 16h1v3c6-3 10-6 10-11a8 8 0 0 0-8-8Z",
	"link":     "M1 9l4-4 4 4M5 5v11q0 3 3 3h6M23 15l-4 4-4-4m4 4V8q0-3-3-3h-6",
	"share":    "M12 15V2m-5 5 5-5 5 5M3 14v5q0 2 2 2h14q2 0 2-2v-5",
	"back":     "M21 12H3m8-8-8 8 8 8",
	"rss":      "M4 4a16 16 0 0 1 16 16M4 11a9 9 0 0 1 9 9M7 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
	"more":     "M4 12h.2m7.8 0h.2m7.8 0h.2",
	"down":     "M5 9l7 7 7-7",
	"bird":     "M23 4.3c-.8.4-1.6.6-2.5.7a4.5 4.5 0 0 0 1.9-2.4 9 9 0 0 1-2.8 1 4.55 4.55 0 0 0-7.9 4.1A13 13 0 0 1 2.3 3a4.5 4.5 0 0 0 1.4 6.1A4 4 0 0 1 1.6 8.5a4.5 4.5 0 0 0 3.6 4.6 5 5 0 0 1-2 .1 4.6 4.6 0 0 0 4.3 3.2A9 9 0 0 1 .8 18.3a13 13 0 0 0 20-11.5A9 9 0 0 0 23 4.3Z",
	"x":        "M2 2h6.6L14 9.2 20.3 2h2L15 10.4 22.8 22h-6.6l-5.9-8L3.4 22H1.3l8.1-9.3Zm3 1.5 12 17h2.8l-12-17Z",
}

func icon(key string) string {
	return `<svg class="si si-` + key + `" width="24" height="24" aria-hidden="true" viewBox="0 0 24 24"><path d="` + socialPaths[key] + `"/></svg>`
}

func handle(site feed.Settings) string {
	var b strings.Builder
	for _, r := range strings.ToLower(first(site.Author, site.Name)) {
		if b.Len() >= 32 {
			break
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' {
			b.WriteRune(r)
		}
	}
	return "@" + first(b.String(), "th0ughts")
}

func socialPage(parts map[string]string, site feed.Settings, posts []feed.Post, words map[string]string, lang string, f feed.Filter, scope string, owner, detail bool, layout string) {
	home := "/?lang=" + lang
	rss := "/feed.xml?lang=" + lang
	if !owner {
		home += "&amp;view=public"
	}
	name := esc(first(site.Author, site.Name))
	initial, _ := utf8.DecodeRuneInString(strings.TrimSpace(first(site.Author, site.Name)))
	avatar := `<span aria-hidden="true" class="social-avatar">` + esc(strings.ToUpper(string(initial))) + `</span>`
	identity := `<span class="social-name"><strong>` + name + `</strong><span>` + handle(site) + `</span></span>`
	navLink := func(key, href, label string) string {
		return `<a class="sn-` + key + `" href="` + href + `" aria-label="` + esc(label) + `">` + icon(key) + `<span>` + esc(label) + `</span></a>`
	}
	var nav strings.Builder
	nav.WriteString(`<nav class="social-nav"><a class="social-logo" href="` + home + `" aria-label="` + esc(site.Name) + `">` + icon("bird") + icon("x") + `</a>`)
	nav.WriteString(navLink("home", home, words["social_home"]) + navLink("explore", "#social-search", words["social_explore"]) + navLink("media", home+"&amp;tab=media", words["media"]))
	for _, key := range []string{"bookmark", "like"} {
		label := esc(words["social_"+key+"s"])
		nav.WriteString(`<button class="sn-` + key + `" data-library="` + key + `" aria-label="` + label + `">` + icon(key) + `<span>` + label + `</span></button>`)
	}
	nav.WriteString(navLink("profile", "#social-profile", words["social_profile"]) + navLink("rss", rss, "RSS"))
	if owner {
		nav.WriteString(navLink("compose", "#composer", words["social_write"]))
	} else {
		nav.WriteString(`<a class="sn-compose sn-follow" href="` + rss + `" aria-label="` + esc(words["social_follow_rss"]) + `" title="` + esc(words["social_follow_rss"]) + `">` + icon("rss") + `<span>` + esc(words["social_follow"]) + `</span></a>`)
	}
	nav.WriteString(`</nav><dialog class="social-library" aria-labelledby="library-title" data-empty="` + esc(words["empty"]) + `" data-remove="` + esc(words["remove"]) + `"><form method="dialog"><strong id="library-title"></strong><button aria-label="` + esc(words["close"]) + `">×</button></form><small>` + esc(words["social_session"]) + `</small><div></div></dialog><div class="social-notice" role="status" data-copy="` + esc(words["social_copied"]) + `" data-error="` + esc(words["social_unavailable"]) + `"></div>`)
	parts["social-nav"] = nav.String()
	if owner && parts["composer"] != "" {
		parts["composer"] = `<div class="social-write">` + avatar + strings.Replace(parts["composer"], `class="secure-slot"`, `class="secure-slot social-composer"`, 1) + `</div>`
	}
	parts["header"] = strings.Replace(parts["header"], `<span class="mark" aria-hidden="true">◒</span>`+esc(site.Name), avatar+identity+`<span class="visually-hidden">`+esc(site.Name)+`</span>`, 1)
	tagInput := searchInputs(f, !owner)
	search := `<form class="search social-search" role="search" action="/"><input type="hidden" name="lang" value="` + lang + `">` + tagInput + `<input id="social-search" name="q" type="search" aria-label="` + esc(words["search"]) + `" placeholder="` + esc(words["search"]) + `" value="` + esc(f.Search) + `"><button aria-label="` + esc(words["search"]) + `">` + icon("explore") + `</button></form>`
	if detail {
		parts["social-search"] = search
	} else {
		parts["filters"] = search
	}
	if detail {
		parts["social-tabs"] = `<div class="social-back"><a href="` + home + `" aria-label="` + esc(words["social_home"]) + `">` + icon("back") + `</a>` + esc(words["social_post"]) + `</div>`
	} else {
		vars := searchParams(f, !owner)
		vars.Del("tab")
		all := "/?" + esc(vars.Encode())
		vars.Set("tab", "media")
		media := "/?" + esc(vars.Encode())
		parts["social-tabs"] = fmt.Sprintf(`<h1 class="visually-hidden">%[1]s</h1><nav class="social-tabs" aria-label="%[1]s"><a href="%s" aria-current="%t"><span>%s</span></a><a href="%s" aria-current="%t"><span>%s</span></a></nav>`, esc(words["timeline"]), all, !f.MediaOnly, esc(words["social_posts"]), media, f.MediaOnly, esc(words["media"])) + scope
	}
	if !strings.Contains(layout, "[[social-profile]]") && !strings.Contains(layout, "[[social-topics]]") && !strings.Contains(layout, "[[social-picks]]") {
		return
	}
	counts := map[string]int{}
	var tags []string
	photos := 0
	for _, p := range posts {
		_, t := p.Select(lang)
		if len(p.Media)+len(t.Media) > 0 {
			photos++
		}
		for _, tag := range p.Tags {
			if counts[tag] == 0 {
				tags = append(tags, tag)
			}
			counts[tag]++
		}
	}
	var profile strings.Builder
	profile.WriteString(`<section id="social-profile" tabindex="-1" class="social-card"><div class="social-cover"></div><div class="social-person">` + avatar + identity + `<a class="social-follow" href="` + rss + `" title="` + esc(words["social_follow_rss"]) + `">` + esc(words["social_follow"]) + `</a></div><p>` + esc(site.Description) + `</p>`)
	if !detail {
		profile.WriteString(`<div class="social-stats" title="` + esc(words["social_data"]) + `">`)
		for i, v := range []int{len(posts), photos, len(tags)} {
			label := words[[]string{"social_posts", "media", "social_tag"}[i]]
			fmt.Fprintf(&profile, `<span>%s<b>%d</b></span>`, esc(label), v)
		}
		profile.WriteString("</div>")
	}
	parts["social-profile"] = profile.String() + "</section>"
	if len(tags) > 0 {
		sort.SliceStable(tags, func(i, j int) bool { return counts[tags[i]] > counts[tags[j]] })
		var topics strings.Builder
		topics.WriteString(`<section class="social-topics social-card"><h2>` + esc(words["social_topics"]) + `</h2>`)
		for i, tag := range tags[:min(6, len(tags))] {
			count := strings.ReplaceAll(words["social_count"], "{n}", fmt.Sprint(counts[tag]))
			fmt.Fprintf(&topics, `<a href="%s&amp;tag=%s"><small class="social-rank">%d · %s</small><strong>#%s</strong></a>`, home, url.QueryEscape(tag), i+1, esc(count), esc(tag))
		}
		parts["social-topics"] = topics.String() + "</section>"
	}
	if !detail && len(posts) > 1 {
		var picks strings.Builder
		picks.WriteString(`<section class="social-picks social-card"><h2>` + esc(words["social_picks"]) + `</h2>`)
		for _, p := range posts[1:min(4, len(posts))] {
			_, t := p.Select(lang)
			title := t.Title
			if title == "" {
				title = plain(t.Body, 68)
			}
			picks.WriteString(`<a href="` + esc(link("", p.ID, lang)) + `">` + avatar + `<span><strong>` + name + `</strong><small>` + esc(first(title, words["media"])) + `</small></span></a>`)
		}
		parts["social-picks"] = picks.String() + "</section>"
	}
}

func socialItem(parts map[string]string, site feed.Settings, w map[string]string, lang, permalink, id string, owner, public, detail bool) {
	parts["social-handle"] = `<span class="social-handle">` + esc(handle(site)) + ` ·</span>`
	parts["social-menu"] = `<details class="social-menu"><summary aria-label="` + esc(w["post_options"]) + `">` + icon("more") + icon("down") + `</summary><div><a href="` + permalink + `">` + esc(w["social_post"]) + `</a>`
	if public {
		parts["social-menu"] += `<a href="/post/` + esc(id) + `.md?lang=` + lang + `">` + esc(w["social_md"]) + `</a>`
	}
	parts["social-menu"] += "</div></details>"
	var out strings.Builder
	target, label := permalink, w["social_post"]
	if public && site.Comments.Enabled() {
		target += "#comments"
		label = w["comments"]
	}
	if !detail || target != permalink {
		out.WriteString(`<a class="sa-reply" href="` + target + `" aria-label="` + esc(label) + `" title="` + esc(label) + `">` + icon("reply") + `</a>`)
	}
	if public {
		for _, key := range []string{"link", "like", "bookmark", "share"} {
			label := esc(w["social_"+key])
			fmt.Fprintf(&out, `<button class="sa-%s" data-social="%s" title="%s" aria-label="%s">%s</button>`, key, key, label, label, icon(key))
		}
	}
	if owner {
		fmt.Fprintf(&out, `<button class="edit" data-edit="%s">%s</button>`, esc(id), esc(w["edit"]))
	}
	parts["actions"] = out.String()
}
