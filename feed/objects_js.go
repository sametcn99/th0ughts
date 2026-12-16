package feed

import (
	"bytes"
	"context"
	"net/url"
	"strings"

	"github.com/sametcn99/th0ughts/storage"
)

// Demo accounts are disposable. Never run a server password KDF in the worker.
func password(p, salt string) string { return Digest(salt + p) }

type memoryFile struct{ *bytes.Reader }

func (f memoryFile) Close() error { return nil }

type uploadBuffer struct {
	bytes.Buffer
	reader *bytes.Reader
}

func (b *uploadBuffer) ReadAt(p []byte, off int64) (int, error) {
	return bytes.NewReader(b.Bytes()).ReadAt(p, off)
}
func (b *uploadBuffer) Seek(off int64, whence int) (int64, error) {
	if b.reader == nil {
		b.reader = bytes.NewReader(b.Bytes())
	}
	return b.reader.Seek(off, whence)
}
func (b *uploadBuffer) Read(p []byte) (int, error) { return b.reader.Read(p) }
func (l *Library) stageUpload() (*uploadBuffer, func(), error) {
	return &uploadBuffer{}, func() {}, nil
}

func (l *Library) Configure(ctx context.Context, a Actor, c S3) error {
	if !a.Recent() {
		return Denied
	}
	loc := "disk"
	if c != (S3{}) {
		u, e := url.Parse("https://" + c.Endpoint)
		if e != nil || u.Hostname() == "" || u.User != nil || u.Path != "" || strings.TrimSpace(c.Bucket) == "" || c.Access == "" || c.Secret == "" {
			return Invalid
		}
		loc = "S3"
		// Persist the display fields only. Never retain object-store credentials.
		c.Access, c.Secret = "", ""
		if err := Write(ctx, l.Service.DB, "demo", "bucket", c, 0, false); err != nil {
			return err
		}
	}
	return Write(ctx, l.Service.DB, "config", "media", loc, 0, false)
}
func (l *Library) storeObject(_ context.Context, m Media, f *uploadBuffer) error {
	db := l.Service.DB.(*storage.Browser)
	key := "blob/" + m.objectKey()
	db.Objects[key] = f.Bytes()
	db.Changed[key] = true
	return nil
}
func (l *Library) openObject(_ context.Context, m Media) (ReadSeekCloser, error) {
	b, ok := l.Service.DB.(*storage.Browser).Objects["blob/"+m.objectKey()]
	if !ok {
		return nil, storage.ErrMissing
	}
	return memoryFile{bytes.NewReader(b)}, nil
}
func (l *Library) discard(_ context.Context, m Media) error {
	db := l.Service.DB.(*storage.Browser)
	key := "blob/" + m.objectKey()
	delete(db.Objects, key)
	db.Changed[key] = true
	return nil
}
