package server

import (
	"strconv"
	"strings"
	"unicode"

	"golang.org/x/net/html"
)

// Keep long names and URLs readable on narrow screens. A soft break
// doesn't alter the text when copied or the URL in the link attribute.
func breakWords(text string) string {
	var out strings.Builder
	start, length := 0, 0
	for i, r := range text {
		if unicode.IsSpace(r) {
			length = 0
			continue
		}
		if length == 14 {
			out.WriteString(esc(text[start:i]))
			out.WriteString("<wbr>")
			start, length = i, 0
		}
		length++
	}
	if start == 0 {
		return esc(text)
	}
	out.WriteString(esc(text[start:]))
	return out.String()
}

// Only process already sanitized Markdown. Keep markup and URL attributes intact.
func plainProse(body string) string {
	z := html.NewTokenizer(strings.NewReader(body))
	var out strings.Builder
	for {
		switch z.Next() {
		case html.ErrorToken:
			return out.String()
		case html.TextToken:
			out.WriteString(breakWords(string(z.Text())))
		case html.StartTagToken, html.SelfClosingTagToken:
			if !strings.HasPrefix(string(z.Raw()), "<img ") {
				out.Write(z.Raw())
				continue
			}
			token := z.Token()
			attrs := token.Attr[:0]
			for _, a := range token.Attr {
				if a.Key != "width" && a.Key != "height" {
					attrs = append(attrs, a)
				}
			}
			token.Attr = append(attrs, html.Attribute{Key: "width", Val: strconv.Itoa(plainMediaWidth)})
			out.WriteString(token.String())
		default:
			out.Write(z.Raw())
		}
	}
}

const plainMediaWidth = 280

// The shared sign-in form normally stacks labels using the panel stylesheet.
// These controls come from the embedded sign-in and bootstrap templates.
var plainLogin = strings.NewReplacer(
	"<label>", "<p><label>",
	"<input ", "<br><input ",
	"</label>", "</label></p>",
)

func paragraph(content string) string {
	if content == "" {
		return ""
	}
	return "<p>" + content + "</p>"
}
