package feed

import (
	"cmp"
	"context"
	"encoding/json"
	"slices"
	"sort"
	"strings"

	"github.com/sametcn99/th0ughts/storage"
	"golang.org/x/text/cases"
	"golang.org/x/text/language"
)

type searchText struct {
	terms, lang                string
	media, title, links, draft bool
}

type searchEntry struct {
	id                     string
	rank, created, updated int64
	pinned, edited         bool
	text                   [2]searchText
	tags                   []string
}

func describePost(p Post) searchEntry {
	r := searchEntry{id: p.ID, rank: p.Created, created: p.Created, updated: p.Updated,
		pinned: p.Pinned, edited: p.Revision > 1, tags: p.Tags}
	if p.Pinned {
		r.rank += 1 << 54
	}
	return r
}

func describeText(p Post, lang string, lower *cases.Caser) searchText {
	l, t := p.Select(lang)
	text := searchText{lang: l, draft: !p.Visible() || !t.Published,
		media: len(p.Media)+len(t.Media) > 0, title: t.Title != ""}
	if lower != nil {
		text.terms = lower.String(t.Body + " " + t.Title)
		text.links = strings.Contains(text.terms, "https://") || strings.Contains(text.terms, "http://")
	}
	return text
}

// Each writer owns its casers. They keep mutable transformer state and
// must not be shared between concurrent searches.
type indexWriter [2]cases.Caser

func newIndexWriter() indexWriter {
	return indexWriter{cases.Lower(language.English), cases.Lower(language.Turkish)}
}

func (lower indexWriter) entry(p Post) searchEntry {
	r := describePost(p)
	r.tags = slices.Clone(p.Tags)
	for i, l := range []string{"en", "tr"} {
		r.text[i] = describeText(p, l, &lower[i])
	}
	if r.text[1].terms == r.text[0].terms {
		r.text[1].terms = r.text[0].terms
	}
	return r
}

type searchIndex struct {
	entries []searchEntry
	ranks   map[string]int64
}

func compareEntries(a, b searchEntry) int {
	if a.rank != b.rank {
		return cmp.Compare(b.rank, a.rank)
	}
	return strings.Compare(b.id, a.id)
}

func (idx *searchIndex) remove(id string) {
	rank, ok := idx.ranks[id]
	if !ok {
		return
	}
	at, _ := slices.BinarySearchFunc(idx.entries, searchEntry{id: id, rank: rank}, compareEntries)
	idx.entries = slices.Delete(idx.entries, at, at+1)
	delete(idx.ranks, id)
}
func (s *Service) updateIndex(p Post) {
	idx := s.index
	if idx == nil {
		return
	}
	pub, e := p.Public()
	if e != nil {
		idx.remove(p.ID)
		return
	}
	entry := newIndexWriter().entry(pub)
	if rank, ok := idx.ranks[p.ID]; ok && rank != entry.rank {
		idx.remove(p.ID)
	}
	at, found := slices.BinarySearchFunc(idx.entries, entry, compareEntries)
	if found {
		idx.entries[at] = entry
	} else {
		idx.entries = slices.Insert(idx.entries, at, entry)
	}
	idx.ranks[p.ID] = entry.rank
}

func (s *Service) buildIndex(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.index != nil {
		return nil
	}
	idx := &searchIndex{ranks: make(map[string]int64)}
	lower := newIndexWriter()
	all := storage.Query{Kind: "post", Public: true, Limit: 256}
	for {
		rows, e := s.DB.List(ctx, all)
		if e != nil {
			return e
		}
		for _, r := range rows {
			var p Post
			if e = json.Unmarshal(r.Data, &p); e != nil {
				return e
			}
			if pub, e := p.Public(); e == nil {
				entry := lower.entry(pub)
				idx.entries = append(idx.entries, entry)
				idx.ranks[p.ID] = entry.rank
			}
		}
		if len(rows) < all.Limit {
			break
		}
		r := rows[len(rows)-1]
		all.Before = &storage.Cursor{Rank: r.Rank, ID: r.ID}
	}
	slices.SortFunc(idx.entries, compareEntries)
	s.index = idx
	return nil
}

// orderedPage keeps at most one page of keys plus a lookahead, independent
// of the number of matches. A sort cursor is in result order, not DB order.
type orderedPage struct {
	order  string
	before *storage.Cursor
	limit  int
	keys   []storage.Cursor
}

func compareKeys(a, b storage.Cursor) int {
	if a.Rank != b.Rank {
		return cmp.Compare(b.Rank, a.Rank)
	}
	return strings.Compare(b.ID, a.ID)
}

func (page *orderedPage) add(r *searchEntry) {
	key := storage.Cursor{ID: r.id, Rank: r.created}
	switch page.order {
	case "oldest":
		key.Rank = -r.created
	case "updated":
		key.Rank = r.updated
	}
	if page.before != nil && compareKeys(key, *page.before) <= 0 {
		return
	}
	n := len(page.keys)
	if n > page.limit && compareKeys(key, page.keys[n-1]) >= 0 {
		return
	}
	at, _ := slices.BinarySearchFunc(page.keys, key, compareKeys)
	if n > page.limit {
		page.keys = page.keys[:n-1]
	}
	page.keys = slices.Insert(page.keys, at, key)
}

func (page orderedPage) load(ctx context.Context, s *Service, actor Actor, private bool) (Page, error) {
	out := Page{Posts: []Post{}}
	if len(page.keys) > page.limit {
		page.keys = page.keys[:page.limit]
		last := page.keys[page.limit-1]
		out.Next = cursor(storage.Record{ID: last.ID, Rank: last.Rank})
	}
	for _, key := range page.keys {
		p, err := s.Get(ctx, actor, key.ID, private)
		if err != nil {
			return out, err
		}
		out.Posts = append(out.Posts, p)
	}
	return out, nil
}

func (s *Service) search(ctx context.Context, f Filter, query SearchQuery, page orderedPage) (Page, error) {
	out := Page{Posts: []Post{}}
	s.mu.RLock()
	for s.index == nil {
		s.mu.RUnlock()
		if err := s.buildIndex(ctx); err != nil {
			return out, err
		}
		s.mu.RLock()
	}
	defer s.mu.RUnlock()
	entries := s.index.entries
	if before := page.before; before != nil && page.order == "" {
		pos := sort.Search(len(entries), func(i int) bool {
			return compareEntries(entries[i], searchEntry{id: before.ID, rank: before.Rank}) > 0
		})
		entries = entries[pos:]
	}
	var last storage.Record
	for i := range entries {
		if i%256 == 0 && ctx.Err() != nil {
			return out, ctx.Err()
		}
		r := &entries[i]
		if !query.matches(f, r) {
			continue
		}
		if page.order != "" {
			page.add(r)
			continue
		}
		if len(out.Posts) == page.limit {
			out.Next = cursor(last)
			break
		}
		p, e := s.Get(ctx, Actor{}, r.id, false)
		if e != nil {
			return out, e
		}
		out.Posts = append(out.Posts, p)
		last = storage.Record{ID: r.id, Rank: r.rank}
	}
	if page.order != "" {
		return page.load(ctx, s, Actor{}, false)
	}
	return out, nil
}
