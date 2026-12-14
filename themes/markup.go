package theme

import (
	"io"
	"regexp"
	"strings"
	"unicode/utf8"

	"golang.org/x/net/html"
)

// The tokenizer drops repeated attributes. Count the original fields too,
// requiring whitespace and an explicit value before accepting a start tag.
var field = regexp.MustCompile(`^\s+[A-Za-z][A-Za-z0-9-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>\x60]+)`)

func validStart(raw, tag string, count int) bool {
	if len(raw) < len(tag)+2 {
		return false
	}
	rest := raw[len(tag)+1 : len(raw)-1]
	for count > 0 {
		attr := field.FindString(rest)
		if attr == "" {
			return false
		}
		rest = rest[len(attr):]
		count--
	}
	rest = strings.TrimSpace(rest)
	return rest == "" || tag == "meta" && rest == "/"
}

// Build only the small tree the compiler consumes. A browser HTML parser
// silently repairs unclosed tags, moves nodes and discards attributes.
func parseMarkup(src string) (*html.Node, map[*html.Node]int, error) {
	if !utf8.ValidString(src) || strings.ContainsRune(src, 0) {
		return nil, nil, problem(1, "markup", "UTF-8")
	}
	z := html.NewTokenizer(strings.NewReader(strings.TrimPrefix(src, "\ufeff")))
	root := &html.Node{Type: html.DocumentNode}
	parent := root
	lines := map[*html.Node]int{}
	line, depth, count := 1, 0, 0
	doctype := false
	for {
		kind := z.Next()
		raw := string(z.Raw())
		at := line
		line += strings.Count(raw, "\n")
		if kind == html.ErrorToken {
			if z.Err() != io.EOF || raw != "" || parent != root {
				return nil, nil, problem(at, "markup", parent.Data+" "+raw)
			}
			return root, lines, nil
		}
		token := z.Token()
		tag := token.Data
		switch kind {
		case html.CommentToken:
			if !strings.HasPrefix(raw, "<!--") || !strings.HasSuffix(raw, "-->") {
				return nil, nil, problem(at, "markup", "comment")
			}
		case html.DoctypeToken:
			if doctype || root.FirstChild != nil || parent != root || !strings.EqualFold(strings.TrimSpace(tag), "html") {
				return nil, nil, problem(at, "markup", "doctype")
			}
			doctype = true
		case html.TextToken:
			if parent.Data == "style" || parent.Data == "script" {
				parent.AppendChild(&html.Node{Type: html.TextNode, Data: tag})
			} else if strings.TrimSpace(tag) != "" {
				return nil, nil, problem(at, "markup", "text")
			}
		case html.EndTagToken:
			if parent == root || tag != parent.Data || !strings.EqualFold(strings.TrimSpace(raw[2:len(raw)-1]), tag) {
				return nil, nil, problem(at, "markup", raw)
			}
			parent = parent.Parent
			depth--
		case html.StartTagToken, html.SelfClosingTagToken:
			count++
			if count > 1024 || depth >= 18 || kind == html.SelfClosingTagToken && tag != "meta" {
				return nil, nil, problem(at, "markup", tag)
			}
			attrs, ok := permittedAttributes[tag]
			if !ok {
				return nil, nil, problem(at, "element", tag)
			}
			if !validStart(raw, tag, len(token.Attr)) {
				return nil, nil, problem(at, "attribute", tag)
			}
			for _, a := range token.Attr {
				if !strings.Contains(" "+attrs+" ", " "+a.Key+" ") || a.Key == "" || strings.TrimSpace(a.Val) == "" {
					return nil, nil, problem(at, "attribute", tag+"."+a.Key)
				}
			}
			if parent.Data == "slot" || parent.Data == "theme-text" ||
				(tag == "head" || tag == "body") && parent.Data != "html" || tag == "html" && parent != root {
				return nil, nil, problem(at, "markup", tag)
			}
			if tag == "html" || tag == "head" || tag == "body" {
				for prev := parent.FirstChild; prev != nil; prev = prev.NextSibling {
					if prev.Data == tag || prev.Data == "body" || tag == "html" {
						return nil, nil, problem(at, "markup", tag)
					}
				}
			} else if parent.Data == "html" || parent == root && root.FirstChild != nil && root.FirstChild.Data == "html" {
				return nil, nil, problem(at, "markup", tag)
			}
			n := &html.Node{Type: html.ElementNode, Data: tag, Attr: token.Attr}
			lines[n] = at
			parent.AppendChild(n)
			if tag != "meta" {
				parent = n
				depth++
			}
		}
	}
}

var permittedAttributes = map[string]string{
	"html": "lang", "head": "", "body": "",
	"meta": "name content title data-version", "style": "media", "script": "id type", "template": "id",
	"slot": "name data-if", "theme-text": "en tr data-if",
	"div": "class data-if", "section": "class data-if", "aside": "class data-if",
	"header": "class data-if", "main": "class data-if", "footer": "class data-if", "article": "class data-if",
}

// Every ancestor must be reachable whenever the host supplies this slot.
func reachable(n *html.Node, view, slot string) bool {
	for ; n != nil && n.Data != "template"; n = n.Parent {
		cond := attr(n, "data-if")
		switch cond {
		case "":
			continue
		case "owner":
			if slot == "composer" || slot == "settings" {
				continue
			}
		case "media", "tags":
			if cond == slot {
				continue
			}
		case "article", "short":
			if strings.HasPrefix(view, "item-"+cond) || cond == "article" && slot == "readmore" {
				continue
			}
		case "detail":
			if view == "post" || strings.HasSuffix(view, "-detail") {
				continue
			}
		case "list":
			if view == "feed" || slot == "readmore" {
				continue
			}
		}
		return false
	}
	return true
}
