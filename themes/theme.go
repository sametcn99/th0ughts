// Package theme compiles single-file themes into a small, data-only layout.
package theme

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/sametcn99/th0ughts/storage"
	"golang.org/x/net/html"
)

//go:embed */index.html
var builtins embed.FS

func builtinPath(id string) string { return id + "/index.html" }

type Option struct {
	Type    string   `json:"type,omitempty"`
	Min     float64  `json:"min,omitempty"`
	Max     float64  `json:"max"`
	Step    *float64 `json:"step,omitempty"`
	Unit    string   `json:"unit,omitempty"`
	Choices []Choice `json:"choices,omitempty"`

	Key     string            `json:"key"`
	Labels  map[string]string `json:"labels"`
	Default string            `json:"default"`
}
type Theme struct {
	Revisions int               `json:"revisions,omitempty"`
	Blocked   bool              `json:"blocked,omitempty"`
	Builtin   bool              `json:"builtin,omitempty"`
	Missing   []string          `json:"missing,omitempty"`
	ID        string            `json:"id"`
	Name      string            `json:"name"`
	Styles    string            `json:"-"`
	Layouts   map[string]string `json:"-"`
	Options   []Option          `json:"options"`
}

var invalid = errors.New("invalid_theme")
var classes = regexp.MustCompile("^[a-zA-Z0-9 _-]{1,120}$")
var color = regexp.MustCompile("^#[0-9a-fA-F]{6}$")

func Color(s string) bool { return color.MatchString(s) }

func attr(n *html.Node, k string) string {
	for _, a := range n.Attr {
		if a.Key == k {
			return a.Val
		}
	}
	return ""
}

var slots = map[string][]string{
	"feed":  {"header", "filters", "posts", "composer", "settings", "pagination"},
	"post":  {"header", "posts", "comments", "composer", "settings", "pagination"},
	"login": {"header", "login"},
	"item":  {"byline", "title", "body", "readmore", "media", "tags", "actions"},
}

var itemSlots = []string{"author", "date", "avatar", "status", "social-handle", "social-menu"}
var searchSlots = []string{"search-chips", "search-sort"}
var timelineSlots = []string{"social-nav", "social-profile", "social-topics", "social-picks", "social-tabs", "social-search"}

func (t Theme) PlainHTML() bool { return t.ID == "plain-html" }

func (t Theme) Social() bool { return strings.Contains(t.Layouts["feed"], "[[social-nav]]") }

// CompileUpload reserves bundled IDs for the embedded catalog.
func CompileUpload(src string) (Theme, error) {
	v, err := Compile(src)
	if err != nil {
		return Theme{}, err
	}
	if _, err := builtins.ReadFile(builtinPath(v.ID)); err == nil {
		return Theme{}, problem(1, "reserved", v.ID)
	}
	return v, nil
}

func Compile(src string) (Theme, error) {
	var t Theme
	if len(src) > 65536 {
		return t, problem(1, "size", "64 KiB")
	}
	doc, positions, e := parseMarkup(src)
	if e != nil {
		return t, e
	}
	t.Layouts = map[string]string{}
	optionsSeen, metaSeen, embedded := false, false, false
	line := 1
	element := "theme"
	var visit func(*html.Node) error
	visit = func(n *html.Node) error {
		if n.Type == html.ElementNode {
			line, element = positions[n], n.Data
		}
		switch n.Data {
		case "html", "head", "body", "":
			for c := n.FirstChild; c != nil; c = c.NextSibling {
				if e := visit(c); e != nil {
					return e
				}
			}
		case "meta":
			if metaSeen || attr(n, "name") != "theme" {
				return invalid
			}
			if version := attr(n, "data-version"); version != "" && version != "1" {
				return invalid
			}
			metaSeen = true
			t.ID = attr(n, "content")
			t.Name = attr(n, "title")
			if data, err := builtins.ReadFile(builtinPath(t.ID)); storage.ValidKey(t.ID) && err == nil {
				embedded = string(data) == src
				if !embedded {
					return problem(line, "reserved", t.ID)
				}
			}
		case "style":
			var raw string
			if n.FirstChild != nil {
				raw = n.FirstChild.Data
			}
			s, e := css(raw, line, embedded)
			if e != nil {
				return e
			}
			if media := attr(n, "media"); media != "" {
				if !mediaQuery.MatchString(media) {
					return problem(line, "media", media)
				}
				s = "@media " + media + "{" + s + "}"
			}
			t.Styles += s
		case "script":
			if optionsSeen || attr(n, "type") != "application/json" || attr(n, "id") != "options" || n.FirstChild == nil {
				return invalid
			}
			optionsSeen = true
			dec := json.NewDecoder(strings.NewReader(n.FirstChild.Data))
			dec.DisallowUnknownFields()
			if !json.Valid([]byte(n.FirstChild.Data)) || !uniqueJSON(n.FirstChild.Data) {
				return problem(line, "options", "JSON")
			}
			if e := dec.Decode(&t.Options); e != nil {
				return problem(line, "options", e.Error())
			}
			if t.Options == nil || len(t.Options) > 64 {
				return problem(line, "options", "array")
			}
			seenOptions := map[string]bool{}
			for _, o := range t.Options {
				if seenOptions[o.Key] {
					return problem(line, "option", o.Key)
				}
				seenOptions[o.Key] = true
				if !o.valid() {
					return problem(line, "option", o.Key)
				}
			}
		case "template":
			name := attr(n, "id")
			base := name
			if slices.Contains([]string{"item-article", "item-short", "item-article-detail", "item-short-detail"}, name) {
				base = "item"
			}
			allowed, ok := slots[base]
			if !ok || t.Layouts[name] != "" {
				return problem(line, "template", name)
			}
			var buf bytes.Buffer
			seen := map[string]bool{}
			var layout func(*html.Node, int) error
			layout = func(x *html.Node, depth int) error {
				line, element = positions[x], x.Data
				if depth > 12 {
					return invalid
				}
				if cond := attr(x, "data-if"); cond != "" {
					if !slices.Contains([]string{"pinned", "draft", "owner", "media", "tags", "title", "article", "short", "detail", "list"}, cond) {
						return problem(line, "condition", cond)
					}
					buf.WriteString("[[?" + cond + "]]")
					defer buf.WriteString("[[/]]")
				}
				if x.Data == "theme-text" {
					en, tr := attr(x, "en"), attr(x, "tr")
					if en == "" || tr == "" || strings.ContainsAny(en+tr, "[]") || len(en)+len(tr) > 2000 {
						return invalid
					}
					buf.WriteString("[[?en]]" + html.EscapeString(en) + "[[/]][[?tr]]" + html.EscapeString(tr) + "[[/]]")
					return nil
				}
				if x.Data == "slot" {
					k := attr(x, "name")
					optional := embedded && base != "item" && k == "motion" ||
						base == "item" && slices.Contains(itemSlots, k) ||
						base == "feed" && slices.Contains(searchSlots, k) ||
						(base == "feed" || base == "post") && slices.Contains(timelineSlots, k)
					if seen[k] || !optional && !slices.Contains(allowed, k) {
						return problem(line, "slot", k)
					}
					if !reachable(x, name, k) && !slices.Contains(searchSlots, k) {
						return problem(line, "unreachable", name+"."+k)
					}
					seen[k] = true
					buf.WriteString("[[" + k + "]]")
					return nil
				}
				if !slices.Contains([]string{"div", "section", "aside", "header", "main", "footer", "article"}, x.Data) {
					return invalid
				}
				if x.Data == "main" {
					if base == "item" || seen["main"] {
						return problem(line, "element", "main")
					}
					seen["main"] = true
				}
				class := attr(x, "class")
				for _, name := range strings.Fields(class) {
					switch name {
					case "visually-hidden", "feed-status", "skip-content", "secure-slot", "login-loading", "themed", "social-notice", "social-library", "ready":
						return problem(line, "unreachable", name)
					}
				}
				if class != "" && !classes.MatchString(class) {
					return invalid
				}
				fmt.Fprintf(&buf, "<%s class=\"%s\">", x.Data, class)
				for c := x.FirstChild; c != nil; c = c.NextSibling {
					if e := layout(c, depth+1); e != nil {
						return e
					}
				}
				fmt.Fprintf(&buf, "</%s>", x.Data)
				return nil
			}
			for c := n.FirstChild; c != nil; c = c.NextSibling {
				if e := layout(c, 0); e != nil {
					return e
				}
			}
			for _, k := range allowed {
				if k == "byline" && seen["date"] && seen["author"] && seen["status"] {
					continue
				}
				if !seen[k] {
					return problem(positions[n], "slot", name+"."+k)
				}
			}
			if seen["byline"] && (seen["date"] || seen["author"] || seen["avatar"] || seen["status"]) {
				return problem(line, "slot", "byline")
			}
			t.Layouts[name] = buf.String()
		default:
			return invalid
		}
		return nil
	}
	e = visit(doc)
	if e != nil {
		if errors.Is(e, invalid) {
			e = problem(line, "element", element)
		}
		return t, e
	}
	if !storage.ValidKey(t.ID) || strings.TrimSpace(t.Name) == "" || len(t.Name) > 160 {
		return t, problem(1, "metadata", "theme")
	}
	for _, view := range []string{"feed", "post", "item", "login"} {
		if t.Layouts[view] == "" {
			return t, problem(1, "template", view)
		}
	}
	if t.Social() {
		for _, view := range []string{"feed", "post"} {
			for _, slot := range []string{"social-nav", "social-tabs"} {
				if !strings.Contains(t.Layouts[view], "[["+slot+"]]") {
					return t, problem(1, "slot", view+"."+slot)
				}
			}
		}
		if !strings.Contains(t.Layouts["post"], "[[social-search]]") {
			return t, problem(1, "slot", "post.social-search")
		}
	}
	if err := t.CheckPalette(nil); err != nil {
		return t, err
	}
	return t, nil
}
func Builtins() map[string]string {
	dirs, err := builtins.ReadDir(".")
	if err != nil {
		panic(err)
	}
	m := make(map[string]string, len(dirs))
	for _, dir := range dirs {
		id := dir.Name()
		p := builtinPath(id)
		b, err := builtins.ReadFile(p)
		if err != nil {
			panic(err)
		}
		source := string(b)
		t, err := Compile(source)
		if err != nil {
			panic(p + ": " + err.Error())
		}
		if t.ID != id {
			panic(p + ": theme ID must match directory name, got " + t.ID)
		}
		for _, o := range t.Options {
			if o.Labels["en"] == "" || o.Labels["tr"] == "" {
				panic("missing built-in option translation: " + o.Key)
			}
		}
		m[id] = source
	}
	return m
}
func (t Theme) Render(view string, parts map[string]string) string {
	return t.RenderLocale(view, parts, "en", nil)
}
func (t Theme) RenderLocale(view string, parts map[string]string, lang string, flags map[string]bool) string {
	layout := t.Layouts[view]
	if view == "item" && (flags["article"] || flags["short"]) {
		variant := "item-short"
		if flags["article"] {
			variant = "item-article"
		}
		if v := t.Layouts[variant]; v != "" {
			layout = v
		}
		if v := t.Layouts[variant+"-detail"]; flags["detail"] && v != "" {
			layout = v
		}
	}
	if layout == "" {
		for _, s := range slots[view] {
			layout += "[[" + s + "]]"

		}
	}
	if strings.Contains(layout, "[[?") {
		var out strings.Builder
		stack := []bool{true}
		for len(layout) > 0 {
			prefix, tokens, ok := strings.Cut(layout, "[[")
			if stack[len(stack)-1] {
				out.WriteString(prefix)
			}
			if !ok {
				break
			}
			tok, rest, ok := strings.Cut(tokens, "]]")
			if !ok {
				break
			}
			layout = rest
			if key, ok := strings.CutPrefix(tok, "?"); ok {
				stack = append(stack, stack[len(stack)-1] && (flags[key] || lang == key))
			} else if tok == "/" {
				stack = stack[:len(stack)-1]
			} else if stack[len(stack)-1] {
				out.WriteString("[[" + tok + "]]")
			}
		}
		layout = out.String()
	}
	pairs := []string{}
	if strings.Contains(layout, "[[motion]]") {
		pairs = append(pairs, "[[motion]]", parts["motion"])
	}

	for _, k := range slots[view] {
		pairs = append(pairs, "[["+k+"]]", parts[k])
	}
	if view == "feed" {
		for _, k := range searchSlots {
			if strings.Contains(layout, "[["+k+"]]") {
				pairs = append(pairs, "[["+k+"]]", parts[k])
			}
		}
	}
	if view == "feed" || view == "post" {
		for _, k := range timelineSlots {
			if strings.Contains(layout, "[["+k+"]]") {
				pairs = append(pairs, "[["+k+"]]", parts[k])
			}
		}
	}
	if view == "item" {
		for _, k := range itemSlots {
			pairs = append(pairs, "[["+k+"]]", parts[k])
		}
	}
	return strings.NewReplacer(pairs...).Replace(layout)
}
