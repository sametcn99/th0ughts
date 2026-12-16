package feed

import (
	"context"
	"errors"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync"

	"github.com/sametcn99/th0ughts/storage"
	_ "golang.org/x/image/webp"
)

const MaxMedia = 32 << 20

type Media struct {
	Comment  string `json:"comment,omitempty"`
	Object   string `json:"object,omitempty"`
	Width    int    `json:"width,omitempty"`
	Height   int    `json:"height,omitempty"`
	ID       string `json:"id"`
	Type     string `json:"type"`
	Size     int64  `json:"size"`
	Post     string `json:"post"`
	Location string `json:"location"`
}
type S3 struct {
	Endpoint string `json:"endpoint"`
	Bucket   string `json:"bucket"`
	Access   string `json:"access"`
	Secret   string `json:"secret"`
	TLS      bool   `json:"tls"`
}
type Library struct {
	Service *Service
	Dir     string
	Vault   Vault
}

func (l *Library) Upload(ctx context.Context, a Actor, r io.Reader) (Media, error) {
	return l.upload(ctx, a, r, ID(16))
}
func (l *Library) upload(ctx context.Context, a Actor, r io.Reader, id string) (Media, error) {
	return l.uploadBound(ctx, a, r, id, "", "")
}
func (l *Library) uploadBound(ctx context.Context, a Actor, r io.Reader, id, post, comment string) (Media, error) {
	var m Media
	if !a.Can("media") {
		return m, Denied
	}
	if !storage.ValidKey(id) {
		return m, Invalid
	}
	f, cleanup, e := l.stageUpload()
	if e != nil {
		return m, e
	}
	defer cleanup()
	n, e := io.Copy(f, io.LimitReader(r, MaxMedia+1))
	if e != nil {
		return m, e
	}
	if n < 1 || n > MaxMedia {
		return m, Invalid
	}
	head := make([]byte, 512)
	k, _ := f.ReadAt(head, 0)
	typ := http.DetectContentType(head[:k])
	if !slices.Contains([]string{"image/jpeg", "image/webp", "image/png", "image/gif", "video/mp4", "video/webm"}, typ) {
		return m, Invalid
	}
	if _, e = f.Seek(0, 0); e != nil {
		return m, e
	}
	loc, e := Read[string](ctx, l.Service.DB, "config", "media")
	if errors.Is(e, storage.ErrMissing) {
		loc = "disk"
	} else if e != nil {
		return m, e
	}
	m = Media{Comment: comment, Post: post, ID: id, Object: ID(16), Type: typ, Size: n, Location: loc}
	if strings.HasPrefix(typ, "image/") {
		cfg, _, e := image.DecodeConfig(f)
		if e != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 16384 || cfg.Height > 16384 || int64(cfg.Width)*int64(cfg.Height) > 64000000 {
			return m, Invalid
		}
		m.Width = cfg.Width
		m.Height = cfg.Height
		if _, e = f.Seek(0, 0); e != nil {
			return m, e
		}
	}
	if e = Write(ctx, l.Service.DB, "pending_media", m.ID, m, 0, false); e != nil {
		return m, e
	}
	if e = l.storeObject(ctx, m, f); e != nil {
		return m, e
	}
	if e = Write(ctx, l.Service.DB, "media", id, m, 0, false); e != nil {
		return m, e
	}
	return m, l.Service.DB.Delete(ctx, "pending_media", id)
}

type ReadSeekCloser interface {
	io.Reader
	io.Seeker
	io.Closer
}

// Public post attachments can reuse their visibility check until a publishing
// change. Comment moderation and privileged access always use the live records.
type publicMediaCache struct {
	mu      sync.RWMutex
	version uint64
	items   map[string]Media
}

func (c *publicMediaCache) get(id string, version uint64) (Media, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	m, ok := c.items[id]
	return m, ok && c.version == version
}
func (c *publicMediaCache) put(m Media, version uint64) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if version < c.version {
		return
	}
	if version != c.version || len(c.items) >= 512 || c.items == nil {
		c.items = make(map[string]Media)
		c.version = version
	}
	c.items[m.ID] = m
}

func (l *Library) Open(ctx context.Context, a Actor, id string) (Media, ReadSeekCloser, error) {
	m, open, e := l.Access(ctx, a, id)
	if e != nil {
		return m, nil, e
	}
	f, e := open()
	return m, f, e
}

// Access checks current visibility and returns an opener for this version of the object.
// Callers serving a validated derivative need not contact the original store.
func (l *Library) Access(ctx context.Context, a Actor, id string) (Media, func() (ReadSeekCloser, error), error) {
	public := !a.Owner && !a.Can("media") && !a.Can("posts:read")
	version := l.Service.Version.Load()
	if public {
		if m, ok := l.Service.publicMedia.get(id, version); ok {
			return m, func() (ReadSeekCloser, error) { return l.openObject(ctx, m) }, nil
		}
	}
	m, e := Read[Media](ctx, l.Service.DB, "media", id)
	if e != nil {
		return m, nil, e
	}
	if m.Comment != "" && !a.Owner {
		c, e := Read[Comment](ctx, l.Service.DB, "comment", m.Comment)
		if e != nil || c.Status != "approved" || !slices.Contains(c.Images, id) || c.Post != m.Post {
			return m, nil, storage.ErrMissing
		}
		if _, e = l.Service.CommentPolicy(ctx, c.Post, false); e != nil {
			return m, nil, storage.ErrMissing
		}
	} else if m.Comment == "" && !a.Can("media") && !a.Can("posts:read") {
		p, e := l.Service.Get(ctx, Actor{}, m.Post, false)
		if e != nil || !slices.Contains(p.AllMedia(), id) {
			return m, nil, storage.ErrMissing
		}
	}
	if !storage.ValidKey(id) || !storage.ValidKey(m.objectKey()) {
		return m, nil, Invalid
	}
	if public && m.Comment == "" && m.Object != "" {
		l.Service.publicMedia.put(m, version)
	}
	return m, func() (ReadSeekCloser, error) { return l.openObject(ctx, m) }, nil
}

func (m Media) Video() bool { return strings.HasPrefix(m.Type, "video/") }
