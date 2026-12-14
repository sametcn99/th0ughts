package feed

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/sametcn99/th0ughts/storage"
)

type failingPublication struct {
	storage.Store
	fail bool
}

func (s *failingPublication) Put(ctx context.Context, r storage.Record) error {
	if s.fail && r.Kind == "site" {
		return errors.New("publication interrupted")
	}
	return s.Store.Put(ctx, r)
}
func TestAtomicThemePublication(t *testing.T) {
	drivers := []string{"sqlite", "json", "json-dir"}
	if storage.NativeKVEnabled {
		drivers = append(drivers, "redb", "lmdb")
	}
	for _, driver := range drivers {
		t.Run(driver, func(t *testing.T) {
			ctx := context.Background()
			open := func() *failingPublication {
				db, e := storage.Open(ctx, storage.Config{Driver: driver, Address: filepath.Join(t.TempDir(), "db")})
				if e != nil {
					t.Fatal(e)
				}
				t.Cleanup(func() { db.Close() })
				return &failingPublication{Store: db}
			}
			db := open()
			s := New(db)
			a := Actor{Owner: true, Fresh: time.Now()}
			_, layouts, _ := strings.Cut(s.Themes.built["starter"], "<template")
			makeSource := func(name string) string {
				return `<meta name="theme" content="custom" title="` + name + `"><script type="application/json" id="options">[{"key":"gap","type":"range","min":0,"max":2,"step":0.25,"default":"0.5","labels":{"en":"Gap","tr":"Aralık"}}]</script><template` + layouts
			}
			prefs, e := s.Settings(ctx)
			if e != nil {
				t.Fatal(e)
			}
			prefs.Theme = "custom"
			prefs.Options = map[string]map[string]string{"custom": {"gap": "0.75"}}
			publish := func(name string) {
				t.Helper()
				if e := s.Themes.Publish(ctx, a, prefs, makeSource(name)); e != nil {
					t.Fatal(e)
				}
			}
			publish("one")
			snapshot, e := s.Settings(ctx)
			if e != nil {
				t.Fatal(e)
			}
			prefs.Name = "new name"
			db.fail = true
			if s.Themes.Publish(ctx, a, prefs, makeSource("two")) == nil {
				t.Fatal("expected write failure")
			}
			db.fail = false
			// A fresh service reads only the committed preferences and sources.
			restarted := New(db)
			got, e := restarted.Settings(ctx)
			if e != nil || got.Name != snapshot.Name {
				t.Fatal(got, e)
			}
			old, e := restarted.Themes.Load(ctx, "custom")
			if e != nil || old.Name != "one" {
				t.Fatal(old, e)
			}
			prefs.Options["custom"]["gap"] = "0.8"
			if e = s.SaveSettings(ctx, a, prefs); !errors.Is(e, Invalid) {
				t.Fatal("off-step value", e)
			}
			prefs.Options["custom"]["gap"] = "0.75"
			if e = s.Themes.Publish(ctx, Actor{Scopes: []string{"settings"}}, prefs, makeSource("two")); !errors.Is(e, Denied) {
				t.Fatal("missing themes scope", e)
			}
			publish("two")
			publish("three")
			publish("three")
			old, e = s.Themes.LoadAt(ctx, "custom", snapshot)
			if e != nil || old.Name != "one" {
				t.Fatal("mixed reader snapshot", old, e)
			}
			history, e := s.Themes.Source(ctx, "custom")
			if e != nil || history.Previous != makeSource("two") || len(history.History) != 1 || history.History[0] != makeSource("one") {
				t.Fatal(history, e)
			}
			var archive bytes.Buffer
			lib := Library{Service: s, Dir: t.TempDir()}
			if e = lib.Export(ctx, a, &archive); e != nil {
				t.Fatal(e)
			}
			z, e := zip.NewReader(bytes.NewReader(archive.Bytes()), int64(archive.Len()))
			if e != nil {
				t.Fatal(e)
			}
			imported := Library{Service: New(open()), Dir: t.TempDir()}
			if e = imported.Import(ctx, a, z); e != nil {
				t.Fatal(e)
			}
			h, e := imported.Service.Themes.Source(ctx, "custom")
			if e != nil || len(h.History) != 1 || h.History[0] != makeSource("one") {
				t.Fatal(h, e)
			}
			if _, e = s.Themes.Install(ctx, a, history.History[0], ""); e != nil {
				t.Fatal(e)
			}
			if e = s.Themes.Delete(ctx, a, "custom"); !errors.Is(e, Conflict) {
				t.Fatal(e)
			}
			prefs.Theme = "paper"
			if e = s.SaveSettings(ctx, a, prefs); e != nil {
				t.Fatal(e)
			}
			if e = s.Themes.Delete(ctx, a, "paper"); !errors.Is(e, Conflict) {
				t.Fatal(e)
			}
			if e = s.Themes.Delete(ctx, a, "custom"); e != nil {
				t.Fatal(e)
			}
			if _, e = New(db).Themes.Load(ctx, "custom"); !errors.Is(e, storage.ErrMissing) {
				t.Fatal(e)
			}
		})
	}
}

func TestInvalidThemeIsIsolated(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, storage.Config{Driver: "json-dir", Address: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := New(db)
	a := Actor{Owner: true}
	valid := strings.Replace(s.Themes.built["starter"], "starter", "custom", 1)
	bad := strings.Replace(valid, `<slot name="settings"></slot>`, "", 1)
	prefs, err := s.Settings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	prefs.Theme = "custom"
	if err = s.Themes.Publish(ctx, a, prefs, valid); err != nil {
		t.Fatal(err)
	}
	before := s.Themes.Version.Load()
	if err = s.Themes.Publish(ctx, a, prefs, bad); err == nil {
		t.Fatal("published invalid update")
	}
	if _, err = s.Themes.Install(ctx, a, bad, ""); err == nil {
		t.Fatal("installed invalid update")
	}
	if _, err = s.Themes.Install(ctx, a, s.Themes.built["paper"], ""); err == nil {
		t.Fatal("overwrote builtin")
	}
	if err = s.Themes.Publish(ctx, a, prefs, ""); err != nil {
		t.Fatal(err)
	}
	current, err := s.Themes.Source(ctx, "custom")
	if err != nil || current.Source != valid || current.Previous != "" || s.Themes.Version.Load() != before+1 {
		t.Fatal("changed history after rejection", err)
	}
	// A legacy active file is no longer valid. Its stored source must survive
	// recovery, and rolling back to it must fail even after a repair.
	rec, err := s.Themes.record(ctx)
	if err != nil {
		t.Fatal(err)
	}
	h := Digest(bad)
	if err = Write(ctx, db, "theme-source", h, bad, 0, false); err != nil {
		t.Fatal(err)
	}
	rec.Refs["custom"] = []string{h}
	rec.Options = map[string]map[string]string{"custom": {"ink": "#ffffff"}}
	if err = s.Themes.commit(ctx, rec); err != nil {
		t.Fatal(err)
	}
	s = New(db)
	safe, err := s.Settings(ctx)
	if err != nil || safe.Theme != "paper" || safe.Options["custom"] != nil {
		t.Fatal("no fallback", err)
	}
	catalog, err := s.Themes.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	blocked := false
	for _, design := range catalog {
		if design.ID == "custom" {
			blocked = design.Blocked
		}
	}
	if !blocked {
		t.Fatal("no blocked theme in catalog")
	}
	if original, err := s.Themes.Source(ctx, "custom"); err != nil || original.Source != bad {
		t.Fatal("lost old theme", err)
	}
	if err = s.Themes.Publish(ctx, a, prefs, valid); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Themes.Install(ctx, a, "", "custom"); err == nil {
		t.Fatal("invalid rollback")
	}
	if current, err := s.Themes.Source(ctx, "custom"); err != nil || current.Source != valid {
		t.Fatal("lost good revision", err)
	}
	a.Fresh = time.Now()
	lib := Library{Service: s, Dir: t.TempDir()}
	var archive bytes.Buffer
	if err := lib.Export(ctx, a, &archive); err != nil {
		t.Fatal(err)
	}
	z, err := zip.NewReader(bytes.NewReader(archive.Bytes()), int64(archive.Len()))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := z.Open("rejected-themes/custom-1.txt"); err != nil {
		t.Fatal(err)
	}
	dest, err := storage.Open(ctx, storage.Config{Driver: "json-dir", Address: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	defer dest.Close()
	restored := Library{Service: New(dest), Dir: t.TempDir()}
	if err := restored.Import(ctx, a, z); err != nil {
		t.Fatal(err)
	}
	if current, err := restored.Service.Themes.Source(ctx, "custom"); err != nil || current.Source != valid || current.Previous != "" {
		t.Fatal("unsafe theme backup", err)
	}
}
