package server

import (
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/sametcn99/th0ughts/feed"
	theme "github.com/sametcn99/th0ughts/themes"
)

var diagramBlock = regexp.MustCompile(`(?s)<pre><code class="language-mermaid">.*?</code></pre>`)

const timelineTextLimit = 280
const articleExcerptLength = 160

func (s *Server) postHTML(r *http.Request, p feed.Post, lang string, words map[string]string, site feed.Settings, design theme.Theme, private, detail, checkMedia bool, prioritizePhoto *bool) string {
	l, t := p.Select(lang)
	dt := time.UnixMilli(p.Created).UTC()
	parts := map[string]string{}
	unstyled := design.PlainHTML()
	text := esc
	if unstyled {
		text = breakWords
	}
	author := first(site.Author, site.Name)
	initial, _ := utf8.DecodeRuneInString(strings.TrimSpace(author))
	parts["avatar"] = fmt.Sprintf(`<span class="avatar" aria-hidden="true">%s</span>`, esc(strings.ToUpper(string(initial))))
	parts["author"] = "<strong>" + text(author) + "</strong>"
	rendered := postBodyHTML(r, site, t.Body)
	visible := plainHTML(rendered)
	subject := first(t.Title, first(excerpt(visible, 72), site.Name))
	context := `<span class="visually-hidden" lang="` + l + `"> · ` + esc(subject) + `</span>`
	label := ` lang="` + lang + `"`
	if unstyled {
		context = ""
		label += ` aria-description="` + esc(subject) + `"`
	}
	parts["date"] = fmt.Sprintf(`<a href="%s"%s><time datetime="%s">%s</time>%s</a>`, esc(link("", p.ID, l)), label, dt.Format(time.RFC3339), esc(dateLabel(dt, words)), context)
	if p.Pinned {
		parts["status"] += "<span>" + esc(words["pinned"]) + "</span>"
	}
	if !t.Published {
		parts["status"] += "<span>" + esc(words["draft"]) + "</span>"
	}
	parts["byline"] = `<div class="byline">` + parts["avatar"] + parts["author"] + parts["date"] + parts["status"] + "</div>"
	class := "entry"
	attachments := p.Attachments(t)
	permalink := esc(link("", p.ID, lang))
	if detail {
		class += " entry-detail"
	}
	if detail && t.Title == "" && unstyled {
		parts["title"] = "<h1>" + esc(dateLabel(dt, words)) + "</h1>"
	} else if detail && t.Title == "" {
		parts["title"] = `<h1 class="visually-hidden">` + esc(subject) + `</h1>`
	}
	if t.Title != "" {
		if detail {
			parts["title"] = "<h1>" + text(t.Title) + "</h1>"
		} else {
			parts["title"] = `<h2><a href="` + permalink + `">` + text(t.Title) + "</a></h2>"
		}
	}
	parts["body"] = `<div class="prose">` + rendered + "</div>"
	article := t.Title != "" || utf8.RuneCountInString(visible) > timelineTextLimit
	if article && !detail {
		class += " article-preview"
		previewBody := visible
		diagram := diagramBlock.FindString(rendered)
		if diagram != "" {
			previewBody = plainHTML(diagramBlock.ReplaceAllString(rendered, " "))
		}
		parts["body"] = `<div class="prose"><p>` + esc(excerpt(previewBody, articleExcerptLength)) + `</p>` + diagram + `</div>`
		parts["readmore"] = `<a class="read-post" href="` + permalink + `"` + label + `>` + esc(words["read_article"]) + context + ` <span aria-hidden="true">→</span></a>`
		if len(attachments) > 1 {
			attachments = attachments[:1]
		}
	}
	if unstyled {
		parts["body"] = plainProse(parts["body"])
	}
	var media, tags strings.Builder
	for _, id := range attachments {
		m, e := feed.Read[feed.Media](r.Context(), s.S.DB, "media", id)
		if e != nil {
			continue
		}
		if m.Video() {
			size := ""
			if unstyled {
				size = fmt.Sprintf(` width="%d"`, plainMediaWidth)
			}
			fmt.Fprintf(&media, "<video%s controls preload=\"metadata\" aria-label=\"%s\" src=\"/media/%s\"></video>", size, esc(first(t.Alt[id], words["post_video"])), esc(id))
		} else {
			loading := `loading="lazy"`
			if *prioritizePhoto {
				loading = `loading="eager" fetchpriority="high"`
				*prioritizePhoto = false
			}
			path := "/media/" + esc(id)
			label := first(t.Alt[id], words["viewer_image"])

			still := ""
			if m.Type == "image/gif" {
				still = ` data-still="` + path + `?w=960"`
			}
			if unstyled {
				fmt.Fprintf(&media, `<a href="%s"%s><img class="attachment" %s width="%d" src="%s?w=480" alt="%s"></a> `, path, still, loading, min(plainMediaWidth, m.Width), path, esc(label))
				continue
			}
			set := ""
			if m.Width > 0 {
				set = fmt.Sprintf("%s?w=480 %dw", path, min(480, m.Width))
			}
			if m.Width > 480 {
				set += fmt.Sprintf(", %s?w=960 %dw", path, min(960, m.Width))
			}
			fmt.Fprintf(&media, `<a href="%s"%s><img class="attachment" %s width="%d" height="%d" src="%s" srcset="%s" sizes="(max-width: 760px) 92vw, 700px" alt="%s"></a>`, path, still, loading, m.Width, m.Height, path, set, esc(label))
		}
	}
	parts["media"] = media.String()
	if checkMedia {
		// Use a local 1px sample. No user attachments or network fetches.
		parts["media"] = `<img class="attachment" width="160" height="90" alt="Sample" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=">`
	}
	for _, tag := range p.Tags {
		tagLink := fmt.Sprintf("<a class=\"tag\" href=\"/?lang=%s&amp;tag=%s\">#%s</a>", lang, url.QueryEscape(tag), text(tag))
		if unstyled {
			tagLink = paragraph(tagLink)
		}
		tags.WriteString(tagLink)
	}
	parts["tags"] = tags.String()
	if private {
		parts["actions"] = fmt.Sprintf("<button class=\"edit\" data-edit=\"%s\" lang=\"%s\" aria-description=\"%s\">%s</button>", esc(p.ID), lang, esc(subject), esc(words["edit"]))
	}
	if !detail && site.Comments.Enabled() && p.Visible() {
		parts["actions"] += `<a class="thread-link" lang="` + lang + `" aria-description="` + esc(subject) + `" href="` + permalink + `#comments">` + esc(words["comments"]) + `</a>`
	}
	if unstyled {
		parts["byline"] = `<div class="byline">` + parts["author"] + " · " + parts["date"] + " " + parts["status"] + "</div>"
		parts["readmore"] = paragraph(parts["readmore"])
		parts["actions"] = paragraph(parts["actions"])
		parts["title"] = "<hr>" + parts["title"]
	}
	if design.Social() {
		socialItem(parts, site, words, lang, permalink, p.ID, private, t.Published && p.Visible(), detail)
	}
	return "<article aria-label=\"" + esc(excerpt(subject, 96)) + "\" data-post-id=\"" + esc(p.ID) + "\" class=\"" + class + "\" lang=\"" + esc(l) + "\">" + design.RenderLocale("item", parts, lang, map[string]bool{"article": article, "short": !article, "detail": detail, "list": !detail, "owner": private, "pinned": p.Pinned, "draft": !t.Published, "media": checkMedia || len(attachments) > 0, "tags": len(p.Tags) > 0, "title": t.Title != ""}) + "</article>"
}
