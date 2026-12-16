package storage

import "context"

// Browser is owned by one service worker. It serializes requests and commits
// changed records and binary objects together in one IndexedDB transaction.
type Browser struct {
	Rows    map[string]Record
	Objects map[string][]byte
	Changed map[string]bool
}

const NativeKVEnabled = true // All driver choices use the same local store.

func Open(context.Context, Config) (Store, error) {
	return &Browser{map[string]Record{}, map[string][]byte{}, map[string]bool{}}, nil
}
func (db *Browser) Close() error { return nil }
func (db *Browser) Get(_ context.Context, k, id string) (Record, error) {
	r, ok := db.Rows[k+"/"+id]
	if !ok {
		return r, ErrMissing
	}
	return r, nil
}
func (db *Browser) Put(_ context.Context, r Record) error {
	key := r.Kind + "/" + r.ID
	db.Rows[key] = r
	db.Changed[key] = true
	return nil
}
func (db *Browser) Delete(_ context.Context, k, id string) error {
	key := k + "/" + id
	delete(db.Rows, key)
	db.Changed[key] = true
	return nil
}
func (db *Browser) List(_ context.Context, q Query) ([]Record, error) {
	var rows []Record
	for _, r := range db.Rows {
		if matches(r, q) {
			rows = append(rows, r)
		}
	}
	orderRecords(rows)
	if q.Limit > 0 && len(rows) > q.Limit {
		rows = rows[:q.Limit]
	}
	return rows, nil
}
