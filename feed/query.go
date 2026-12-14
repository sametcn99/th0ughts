package feed

import (
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/cases"
)

// Bound both the number of comparisons per post and the size of chip links.
var ErrSearch = fmt.Errorf("search too long: %w", Invalid)

type searchTerm struct {
	raw, kind, value string
	date             int64
	negative         bool
}

// SearchQuery keeps the spelling of individual terms for theme links. Each
// group is a conjunction. OR starts a new group, and sorting applies globally.
type SearchQuery struct {
	groups    [][]searchTerm
	order     string
	sortRaw   string
	needsText bool
}

func searchColumn(lang string) int {
	if lang == "tr" {
		return 1
	}
	return 0
}

func ParseSearch(input, lang string) (SearchQuery, error) {
	var q SearchQuery
	if len(input) > 4096 {
		return q, ErrSearch
	}
	if input == "" {
		return q, nil
	}
	lower := newIndexWriter()[searchColumn(lang)]
	var tokens []string
	start := -1
	quoted := false
	for i, r := range input {
		if !quoted && unicode.IsSpace(r) {
			if start >= 0 {
				tokens = append(tokens, input[start:i])
				start = -1
			}
			continue
		}
		if start < 0 {
			start = i
		}
		if r == '"' && (quoted || strings.ContainsRune(input[i+1:], '"')) {
			quoted = !quoted
		}
	}
	if start >= 0 {
		tokens = append(tokens, input[start:])
	}
	if len(tokens) > 64 {
		return q, ErrSearch
	}
	var group []searchTerm
	for _, raw := range tokens {
		if raw == "OR" {
			if len(group) > 0 {
				q.groups = append(q.groups, group)
				group = nil
			}
			continue
		}
		t := parseTerm(raw, lower)
		if t.kind == "sort" {
			q.order, q.sortRaw = t.value, raw
		} else {
			if t.kind == "text" || t.kind == "has" && t.value == "links" {
				q.needsText = true
			}
			group = append(group, t)
		}
	}
	if len(group) > 0 {
		q.groups = append(q.groups, group)
	}
	return q, nil
}

func unquote(s string) string {
	if len(s) >= 2 && s[0] == '"' && s[len(s)-1] == '"' {
		return s[1 : len(s)-1]
	}
	return s
}

func parseTerm(raw string, lower cases.Caser) searchTerm {
	t := searchTerm{raw: raw}
	s := raw
	if len(s) > 1 && s[0] == '-' {
		t.negative, s = true, s[1:]
	}
	key, value, _ := strings.Cut(s, ":")
	key = strings.ToLower(key)
	if strings.HasPrefix(s, "#") {
		key, value = "tag", s[1:]
	}
	value = unquote(value)
	t.kind, t.value = key, strings.ToLower(value)
	switch key {
	case "since", "until", "on":
		if date, err := time.Parse(time.DateOnly, value); err == nil {
			t.date = date.UnixMilli()
			return t
		}
	case "tag":
		if value != "" {
			t.value = value
			return t
		}
	case "lang":
		if Locale(t.value) {
			return t
		}
	case "has", "filter":
		switch t.value {
		case "media", "links", "title", "tags":
			t.kind = "has"
			return t
		}
	case "is":
		switch t.value {
		case "pinned", "draft", "published", "edited":
			return t
		}
	case "sort":
		if !t.negative {
			switch t.value {
			case "latest", "oldest", "updated":
				return t
			case "newest":
				t.value = "latest"
				return t
			}
		}
	}
	// Preserve URLs, unknown operators and quoted operator names as text.
	t.kind, t.value = "text", lower.String(unquote(s))
	return t
}

func (t searchTerm) matches(r *searchEntry, text *searchText) bool {
	switch t.kind {
	case "since":
		return r.created >= t.date
	case "until":
		return r.created < t.date
	case "on":
		return r.created >= t.date && r.created < t.date+(24*time.Hour).Milliseconds()
	case "tag":
		return slices.ContainsFunc(r.tags, func(tag string) bool { return strings.EqualFold(tag, t.value) })
	case "lang":
		return text.lang == t.value
	case "has":
		switch t.value {
		case "media":
			return text.media
		case "title":
			return text.title
		case "links":
			return text.links
		case "tags":
			return len(r.tags) > 0
		}
	case "is":
		switch t.value {
		case "pinned":
			return r.pinned
		case "draft":
			return text.draft
		case "published":
			return !text.draft
		case "edited":
			return r.edited
		}
	case "text":
		return strings.Contains(text.terms, t.value)
	}
	return false
}

func (q SearchQuery) matches(f Filter, r *searchEntry) bool {
	text := &r.text[searchColumn(f.Lang)]
	if f.MediaOnly && !text.media || f.Tag != "" && !slices.Contains(r.tags, f.Tag) {
		return false
	}
groups:
	for _, group := range q.groups {
		for _, term := range group {
			if term.matches(r, text) == term.negative {
				continue groups
			}
		}
		return true
	}
	return len(q.groups) == 0
}

func (q SearchQuery) Sort() string { return q.order }

// rewrite drops empty groups so removing a chip never leaves a dangling OR.
func (q SearchQuery) rewrite(skip *searchTerm, order string) string {
	var fields []string
	for _, group := range q.groups {
		first := true
		for i := range group {
			if &group[i] == skip {
				continue
			}
			if first && len(fields) > 0 {
				fields = append(fields, "OR")
			}
			first = false
			fields = append(fields, group[i].raw)
		}
	}
	if order != "" {
		fields = append(fields, order)
	}
	return strings.Join(fields, " ")
}

func (q SearchQuery) WithSort(order string) string {
	if order != "" {
		order = "sort:" + order
	}
	return q.rewrite(nil, order)
}

type SearchChip struct {
	Label, Without    string
	StartsAlternative bool
}

func (q SearchQuery) Chips() []SearchChip {
	var chips []SearchChip
	for n, group := range q.groups {
		for i := range group {
			chips = append(chips, SearchChip{Label: group[i].raw, Without: q.rewrite(&group[i], q.sortRaw), StartsAlternative: n > 0 && i == 0})
		}
	}
	if q.sortRaw != "" {
		chips = append(chips, SearchChip{Label: q.sortRaw, Without: q.WithSort("")})
	}
	return chips
}
