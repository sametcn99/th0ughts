//go:build !js

package server

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"

	"github.com/gofrs/flock"
	"github.com/sametcn99/th0ughts/feed"
	"github.com/sametcn99/th0ughts/storage"
	"github.com/sametcn99/th0ughts/updates"
)

// Native builds can spool large comment attachments to a temporary file.
const commentFormMemory = 64 << 10

func Open(ctx context.Context, dir, key string, initial storage.Config) (*Server, error) {
	v, e := feed.NewVault(key)
	if e != nil {
		return nil, e
	}
	if e = os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	s := &Server{releases: updates.New(dir, v), updateRequested: make(chan struct{}, 1), dir: dir, master: feed.Digest(key), v: v, tickets: map[string]ticket{}, attempts: map[string]time.Time{}, catalog: map[string]map[string]string{}}
	p := filepath.Join(dir, "connection.enc")
	b, e := os.ReadFile(p)
	if e == nil {
		raw, e := v.Open("database", b)
		if e != nil {
			return nil, e
		}
		if e = json.Unmarshal(raw, &initial); e != nil {
			return nil, e
		}
	} else if !errors.Is(e, os.ErrNotExist) {
		return nil, e
	}
	if initial.Driver == "" {
		initial = storage.Config{Driver: "sqlite", Address: filepath.Join(dir, "feed.db")}
	}
	s.instance = flock.New(filepath.Join(dir, ".instance.lock"))
	ok, e := s.instance.TryLock()
	if e != nil {
		return nil, e
	}
	if !ok {
		return nil, errors.New("data directory is already in use")
	}
	if e = s.connect(ctx, initial); e != nil {
		s.instance.Unlock()
		return nil, e
	}
	for _, l := range []string{"en", "tr"} {
		b, e := assets.ReadFile("locales/" + l + ".json")
		if e != nil {
			s.Close()
			return nil, e
		}
		var m map[string]string
		if e = json.Unmarshal(b, &m); e != nil {
			s.Close()
			return nil, e
		}
		s.catalog[l] = m
	}
	s.routes()
	return s, nil
}
func (s *Server) connect(ctx context.Context, c storage.Config) error {
	db, e := storage.Open(ctx, c)
	if e != nil {
		return e
	}
	if s.S != nil {
		if _, e := db.Get(ctx, "auth", "owner"); !errors.Is(e, storage.ErrMissing) {
			db.Close()
			return feed.Conflict
		}
	}
	b, _ := json.Marshal(c)
	if e = storage.Atomic(filepath.Join(s.dir, "connection.enc"), s.v.Seal("database", b)); e != nil {
		db.Close()
		return e
	}
	if s.S != nil {
		s.S.DB.Close()
	}
	s.cache = &pageCache{}
	s.cfg = c
	s.S = feed.New(db)
	s.T = s.S.Themes
	s.A = feed.NewAuth(db, s.v)
	s.L = &feed.Library{Service: s.S, Dir: filepath.Join(s.dir, "media"), Vault: s.v}
	if e = s.L.RepairUploads(ctx); e != nil {
		return e
	}
	if e = s.L.RollbackImport(ctx); e != nil {
		return e
	}
	if e = s.L.RepairCommentMedia(ctx); e != nil {
		return e
	}
	return s.T.Reclaim(ctx)
}
func (s *Server) Close() error { return errors.Join(s.S.DB.Close(), s.instance.Unlock()) }
