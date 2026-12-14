package server

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/sametcn99/th0ughts/feed"
)

// Carry only listing parameters across a search change. In particular, a
// cursor from a different order and theme preview tickets must not follow.
func searchParams(f feed.Filter, public bool) url.Values {
	v := url.Values{"lang": {f.Lang}}
	if public {
		v.Set("view", "public")
	}
	if f.MediaOnly {
		v.Set("tab", "media")
	}
	if f.Tag != "" {
		v.Set("tag", f.Tag)
	}
	if f.Search != "" {
		v.Set("q", f.Search)
	}
	return v
}

func searchInputs(f feed.Filter, public bool) string {
	var inputs strings.Builder
	values := searchParams(f, public)
	for _, key := range []string{"tag", "tab", "view"} {
		if values.Has(key) {
			fmt.Fprintf(&inputs, `<input type="hidden" name="%s" value="%s">`, key, esc(values.Get(key)))
		}
	}
	return inputs.String()
}

func searchControls(parts, words map[string]string, layout string, f feed.Filter, public bool) {
	chips := strings.Contains(layout, "[[search-chips]]")
	sorts := strings.Contains(layout, "[[search-sort]]")
	if !chips && !sorts || len(f.Tag) > 80 {
		return
	}
	q, err := feed.ParseSearch(f.Search, f.Lang)
	if err != nil {
		return
	}
	href := func(text string) string {
		next := f
		next.Search = text
		return "/?" + esc(searchParams(next, public).Encode())
	}
	if chips {
		var links strings.Builder
		for _, chip := range q.Chips() {
			if chip.StartsAlternative {
				links.WriteString(`<span class="search-or">OR</span>`)
			}
			fmt.Fprintf(&links, `<a class="search-chip" href="%s" aria-label="%s %s">%s <span aria-hidden="true">×</span></a>`,
				href(chip.Without), esc(words["remove"]), esc(chip.Label), esc(chip.Label))
		}
		if links.Len() > 0 {
			parts["search-chips"] = `<nav class="search-chips" aria-label="` + esc(words["search_filters"]) + `">` + links.String() + "</nav>"
		}
	}
	if sorts {
		var links strings.Builder
		for _, order := range []string{"", "latest", "oldest", "updated"} {
			label := "sort_" + order
			if order == "" {
				label = "sort_default"
			}
			next := q.WithSort(order)
			if _, err := feed.ParseSearch(next, f.Lang); err != nil {
				continue
			}
			fmt.Fprintf(&links, `<a class="search-order" href="%s" aria-current="%t">%s</a>`,
				href(next), order == q.Sort(), esc(words[label]))
		}
		parts["search-sort"] = `<nav class="search-sort" aria-label="` + esc(words["search_sort"]) + `">` + links.String() + "</nav>"
	}
}
