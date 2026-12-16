//go:build !js

package feed

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
	"github.com/sametcn99/th0ughts/storage"
)

func (l *Library) Configure(ctx context.Context, a Actor, c S3) error {
	if !a.Recent() {
		return Denied
	}
	id := "disk"
	if c.Endpoint != "" {
		client, e := s3client(c)
		if e != nil {
			return Invalid
		}
		ok, e := client.BucketExists(ctx, c.Bucket)
		if e != nil || !ok {
			return Invalid
		}
		id = ID(12)
		b, _ := json.Marshal(c)
		if e = Write(ctx, l.Service.DB, "location", id, l.Vault.Seal("s3", b), 0, false); e != nil {
			return e
		}
	}
	return Write(ctx, l.Service.DB, "config", "media", id, 0, false)
}
func s3client(c S3) (*minio.Client, error) {
	return minio.New(c.Endpoint, &minio.Options{Creds: credentials.NewStaticV4(c.Access, c.Secret, ""), Secure: c.TLS})
}
func (l *Library) remote(ctx context.Context, id string) (*minio.Client, S3, error) {
	var c S3
	b, e := Read[[]byte](ctx, l.Service.DB, "location", id)
	if e != nil {
		return nil, c, e
	}
	raw, e := l.Vault.Open("s3", b)
	if e != nil {
		return nil, c, e
	}
	if e = json.Unmarshal(raw, &c); e != nil {
		return nil, c, e
	}
	m, e := s3client(c)
	return m, c, e
}
func (l *Library) stageUpload() (*os.File, func(), error) {
	if e := os.MkdirAll(l.Dir, 0700); e != nil {
		return nil, nil, e
	}
	f, e := os.CreateTemp(l.Dir, ".upload-")
	if e != nil {
		return nil, nil, e
	}
	return f, func() { f.Close(); os.Remove(f.Name()) }, nil
}
func (l *Library) storeObject(ctx context.Context, m Media, f *os.File) error {
	if m.Location == "disk" {
		if e := f.Sync(); e != nil {
			return e
		}
		return os.Rename(f.Name(), filepath.Join(l.Dir, m.objectKey()))
	}
	client, c, e := l.remote(ctx, m.Location)
	if e != nil {
		return e
	}
	_, e = client.PutObject(ctx, c.Bucket, m.objectKey(), f, m.Size, minio.PutObjectOptions{ContentType: m.Type})
	return e
}
func (l *Library) openObject(ctx context.Context, m Media) (ReadSeekCloser, error) {
	if m.Location == "disk" {
		return os.Open(filepath.Join(l.Dir, m.objectKey()))
	}
	client, c, e := l.remote(ctx, m.Location)
	if e != nil {
		return nil, e
	}
	return client.GetObject(ctx, c.Bucket, m.objectKey(), minio.GetObjectOptions{})
}

func (l *Library) discard(ctx context.Context, m Media) error {
	key := m.objectKey()
	if !storage.ValidKey(key) {
		return Invalid
	}
	if m.Location == "disk" {
		e := os.Remove(filepath.Join(l.Dir, key))
		if errors.Is(e, os.ErrNotExist) {
			return nil
		}
		return e
	}
	client, config, e := l.remote(ctx, m.Location)
	if e != nil {
		return e
	}
	return client.RemoveObject(ctx, config.Bucket, key, minio.RemoveObjectOptions{})
}
