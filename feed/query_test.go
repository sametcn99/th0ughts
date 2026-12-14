package feed_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/sametcn99/th0ughts/feed"
	"github.com/sametcn99/th0ughts/storage"
)

func TestSearchOperators(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, storage.Config{Driver: "json-dir", Address: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := feed.New(db)
	start := time.Date(2024, 2, 29, 0, 0, 0, 0, time.UTC).UnixMilli()
	end := start + 86400000
	for _, p := range []feed.Post{
		{ID: "a", Original: "en", Created: start - 1, Updated: end + 1, Revision: 2, Tags: []string{"Red"}, Text: map[string]feed.Translation{
			"en": {Body: "blue sun and moon", Published: true},
			"tr": {Body: "IĞDIR sabahı", Published: true},
		}},
		{ID: "b", Original: "en", Created: start, Updated: start, Pinned: true, Tags: []string{"red", "night sky"}, Text: map[string]feed.Translation{
			"en": {Body: "blue moon https://example.test", Title: "Sky", Published: true},
			"tr": {Body: "private translation", Media: []string{"hidden"}},
		}},
		{ID: "c", Original: "en", Created: end - 1, Updated: end - 1, Text: map[string]feed.Translation{
			"en": {Body: "blue moon", Media: []string{"photo"}, Published: true},
		}},
		{ID: "d", Original: "en", Created: end, Updated: end, Text: map[string]feed.Translation{
			"en": {Body: "blue moon since:invalid", Published: true},
		}},
		{ID: "e", Original: "en", Created: end, Updated: end, Text: map[string]feed.Translation{
			"en": {Body: "draft only"},
		}},
	} {
		rank := p.Created
		if p.Pinned {
			rank += 1 << 54
		}
		if err := feed.Write(ctx, db, "post", p.ID, p, rank, p.Visible()); err != nil {
			t.Fatal(err)
		}
	}
	check := func(f feed.Filter, want string) {
		t.Helper()
		f.Limit = 1
		var got string
		for {
			page, err := s.List(ctx, feed.Actor{Owner: f.Private}, f)
			if err != nil || len(page.Posts) > 1 {
				t.Fatal(f, err, page)
			}
			for _, p := range page.Posts {
				got += p.ID
			}
			if page.Next == "" {
				break
			}
			if len(got) > 5 || len(page.Posts) == 0 {
				t.Fatal("pagination did not advance", f)
			}
			f.Cursor = page.Next
		}
		if got != want {
			t.Errorf("%+v got %q want %q", f, got, want)
		}
	}
	for _, private := range []bool{false, true} {
		for query, want := range map[string]string{
			"blue moon":                                        "bdca",
			`"blue moon" -#red`:                                "dc",
			"blue -sun -filter:links":                          "dc",
			"since:2024-02-29 until:2024-03-01":                "bc",
			"on:2024-02-29 sort:newest":                        "cb",
			"-on:2024-02-29 blue":                              "da",
			"since:invalid":                                    "d",
			`tag:"night sky" has:title filter:links is:pinned`: "b",
			"#RED -is:pinned":                                  "a",
			"filter:media OR is:edited sort:oldest":            "ac",
			"blue sort:latest":                                 "dcba",
			"blue sort:updated":                                "adcb",
			"blue sort:latest sort:oldest":                     "abcd",
			"blue -has:tags":                                   "dc",
			"blue is:published -has:media":                     "bda",
			"https://example.test":                             "b",
			"on:2024-02-29 -has:title":                         "c",
		} {
			check(feed.Filter{Search: query, Lang: "en", Private: private}, want)
		}
		check(feed.Filter{Lang: "tr", Private: private, Search: "ığdır lang:tr"}, "a")
		check(feed.Filter{Lang: "en", Private: private, Search: "is:pinned OR moon", Tag: "red", MediaOnly: true}, "")
	}
	check(feed.Filter{Lang: "tr", Search: "lang:en filter:links"}, "b")
	check(feed.Filter{Lang: "tr", Search: "is:draft OR private OR lang:tr has:media"}, "")
	check(feed.Filter{Lang: "tr", Search: "is:draft has:media", Private: true}, "b")
	check(feed.Filter{Lang: "en", Search: "is:draft", Private: true}, "e")
	check(feed.Filter{Lang: "en", Search: "sort:oldest", Private: true}, "abced")
	check(feed.Filter{Lang: "en", Search: "sort:latest", Private: true}, "edcba")
	check(feed.Filter{Lang: "en", Search: "sort:latest"}, "dcba")
	if _, err = s.List(ctx, feed.Actor{}, feed.Filter{Private: true, Search: "is:draft"}); !errors.Is(err, feed.Denied) {
		t.Fatal(err)
	}
}

func TestSearchRewrite(t *testing.T) {
	q, err := feed.ParseSearch(`"sort:oldest" OR #city -tag:"night sky" sort:updated`, "en")
	if err != nil {
		t.Fatal(err)
	}
	want := []string{`#city -tag:"night sky" sort:updated`, `"sort:oldest" OR -tag:"night sky" sort:updated`, `"sort:oldest" OR #city sort:updated`, `"sort:oldest" OR #city -tag:"night sky"`}
	chips := q.Chips()
	if len(chips) != len(want) {
		t.Fatal(chips)
	}
	for i, c := range chips {
		if c.Without != want[i] {
			t.Errorf("got %q want %q", c.Without, want[i])
		}
	}
	if q.WithSort("latest") != want[3]+" sort:latest" {
		t.Fatal(q.WithSort("latest"))
	}
	for _, s := range []string{strings.Repeat("a ", 65), strings.Repeat("a", 4097)} {
		if _, err := feed.ParseSearch(s, "tr"); !errors.Is(err, feed.Invalid) {
			t.Fatal(err)
		}
	}
}
