package server

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"regexp"
	"time"

	"github.com/pquerna/otp/totp"
	"github.com/sametcn99/th0ughts/feed"
	"github.com/sametcn99/th0ughts/storage"
	theme "github.com/sametcn99/th0ughts/themes"
	"github.com/sametcn99/th0ughts/updates"
)

const commentFormMemory = 4*commentImageLimit + 65536

// Mermaid is served as a separate static asset. There is no MCP listener.
func serveDiagramLibrary(w http.ResponseWriter, r *http.Request) { http.NotFound(w, r) }
func (s *Server) mcpHTTP(w http.ResponseWriter, r *http.Request) { http.NotFound(w, r) }

func (s *Server) passkey(w http.ResponseWriter, r *http.Request, op string, a feed.Actor) {
	ctx := r.Context()
	switch op {
	case "passkey-register":
		if !a.Recent() {
			fail(w, feed.Denied)
			return
		}
		if e := feed.Write(ctx, s.S.DB, "demo", "passkey", true, 0, false); e != nil {
			fail(w, e)
			return
		}
		respond(w, true)
	case "passkey-login":
		if _, e := s.S.DB.Get(ctx, "demo", "passkey"); e != nil {
			fail(w, feed.Denied)
			return
		}
		s.login(w, r)
	default:
		fail(w, feed.Invalid)
	}
}
func (s *Server) backup(w http.ResponseWriter, r *http.Request) {
	var b bytes.Buffer
	if err := s.L.Export(r.Context(), s.actor(r), &b); err != nil {
		fail(w, err)
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", "attachment; filename=th0ughts-demo.zip")
	w.Write(b.Bytes())
}
func (s *Server) restore(w http.ResponseWriter, r *http.Request) {
	if !s.actor(r).Recent() {
		fail(w, feed.Denied)
		return
	}
	b, e := io.ReadAll(r.Body)
	if e != nil {
		fail(w, feed.Invalid)
		return
	}
	z, e := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if e != nil {
		fail(w, feed.Invalid)
		return
	}
	var size uint64
	for _, f := range z.File {
		if f.UncompressedSize64 > (128<<20)-size {
			fail(w, feed.Invalid)
			return
		}
		size += f.UncompressedSize64
	}
	if e = s.L.Import(r.Context(), s.actor(r), z); e != nil {
		fail(w, e)
		return
	}
	s.cache = &pageCache{}
	s.S = feed.New(s.S.DB)
	s.L.Service = s.S
	s.T = s.S.Themes
	respond(w, true)
}

// Browser runs the regular HTTP handlers without opening sockets or files.
type Browser struct {
	*Server
	MailCode string
}

type localDNS struct{}

func (localDNS) LookupMX(context.Context, string) ([]*net.MX, error) {
	return []*net.MX{{Host: "mail.invalid."}}, nil
}
func (localDNS) LookupIPAddr(context.Context, string) ([]net.IPAddr, error) { return nil, nil }

type localReceiver struct{}

func (localReceiver) RoundTrip(r *http.Request) (*http.Response, error) {
	r.Body.Close()
	return &http.Response{StatusCode: 204, Body: http.NoBody, Header: http.Header{}}, nil
}

func (s *Server) connect(ctx context.Context, c storage.Config) error {
	// Preserve only the selected driver. A pasted connection string is never used.
	s.cfg.Driver = c.Driver
	return feed.Write(ctx, s.S.DB, "demo", "driver", c.Driver, 0, false)
}

func NewBrowser(db *storage.Browser) *Browser {
	ctx := context.Background()
	v, _ := feed.NewVault("th0ughts-disposable-browser-demo-key")
	s := &Server{
		v: v, master: feed.Digest("th0ughts-demo"), S: feed.New(db), A: feed.NewAuth(db, v),
		cache: &pageCache{}, tickets: map[string]ticket{}, attempts: map[string]time.Time{},
		catalog: map[string]map[string]string{"en": Labels("en"), "tr": Labels("tr")},
	}
	s.T = s.S.Themes
	s.L = &feed.Library{Service: s.S, Vault: v}
	s.cfg.Driver, _ = feed.Read[string](ctx, db, "demo", "driver")
	if s.cfg.Driver == "" {
		s.cfg.Driver = "sqlite"
	}
	b := &Browser{Server: s}
	s.guest.resolver = localDNS{}
	s.guest.send = func(_ context.Context, _ mailRelay, _, _, body string) error {
		b.MailCode = regexp.MustCompile("[0-9]{6}").FindString(body)
		return nil
	}
	s.routes()
	s.mux.HandleFunc("GET /demo/code", s.demoCode)
	s.mux.HandleFunc("GET /demo/media", func(w http.ResponseWriter, r *http.Request) {
		if !s.actor(r).Owner {
			fail(w, feed.Denied)
			return
		}
		kind, _ := feed.Read[string](r.Context(), db, "config", "media")
		bucket, _ := feed.Read[feed.S3](r.Context(), db, "demo", "bucket")
		respond(w, map[string]any{"kind": kind, "bucket": bucket})
	})
	for _, op := range []string{"update_status", "check_update", "install_update"} {
		for _, method := range []string{"GET", "POST"} {
			s.mux.HandleFunc(method+" /api/v1/"+op, func(w http.ResponseWriter, r *http.Request) { b.update(w, r, op) })
		}
	}
	return b
}

func (b *Browser) update(w http.ResponseWriter, r *http.Request, op string) {
	a := b.actor(r)
	if !a.Owner {
		fail(w, feed.Denied)
		return
	}
	ctx := r.Context()
	current, _ := feed.Read[string](ctx, b.S.DB, "demo", "version")
	latest := updates.Version()
	if current == "" {
		current = latest + "-demo"
	}
	if op == "install_update" {
		var in struct{ Version string }
		if !a.Recent() || r.Method != "POST" {
			fail(w, feed.Denied)
			return
		}
		if decode(w, r, &in) != nil || in.Version != latest {
			fail(w, feed.Invalid)
			return
		}
		if err := feed.Write(ctx, b.S.DB, "demo", "version", latest, 0, false); err != nil {
			fail(w, err)
			return
		}
		respond(w, true)
		return
	}
	info := updates.Status{Current: current, Managed: true}
	if op == "check_update" {
		info.Latest = latest
		info.Available = current != latest
		info.Installable = info.Available
	}
	respond(w, info)
}

// Preserve short-lived challenges if the browser suspends the service worker.
// Theme tickets contain compiled layouts and are reissued on upload and save.
type challenge struct {
	Post, Digest string
	Until        time.Time
	Tries        int
}
type checks struct {
	Tickets map[string]ticket
	Mail    map[string]challenge
}

func (b *Browser) SaveChecks() []byte {
	c := checks{map[string]ticket{}, map[string]challenge{}}
	now := time.Now()
	for id, t := range b.tickets {
		if _, preview := t.Value.(theme.Theme); !preview && now.Before(t.Expires) {
			c.Tickets[id] = t
		}
	}
	for id, m := range b.guest.challenges {
		if now.Before(m.until) {
			c.Mail[id] = challenge{m.post, m.digest, m.until, m.tries}
		}
	}
	raw, _ := json.Marshal(c)
	return raw
}
func (b *Browser) LoadChecks(raw []byte) error {
	var c checks
	if err := json.Unmarshal(raw, &c); err != nil {
		return err
	}
	for id, t := range c.Tickets {
		b.tickets[id] = t
	}
	b.guest.challenges = map[string]*commentChallenge{}
	for id, m := range c.Mail {
		b.guest.challenges[id] = &commentChallenge{post: m.Post, digest: m.Digest, until: m.Until, tries: m.Tries}
	}
	return nil
}

func (b *Browser) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	b.MailCode = ""
	b.Server.ServeHTTP(w, r)
	if r.Method == "POST" {
		b.L.DeliverCommentWebhook(r.Context(), localReceiver{})
	}
}

// Stand in for the authenticator app during setup, sign-in and reauthentication.
// This handler is compiled only for the disposable browser installation.
func (s *Server) demoCode(w http.ResponseWriter, r *http.Request) {
	var secret string
	if t, ok := s.ticket(cookie(r, "otp"), s.actor(r).Session, false); ok {
		secret, _ = t.(string)
	} else if account, err := s.A.Account(r.Context()); err == nil && len(account.TOTP) > 0 {
		raw, _ := s.v.Open("totp", account.TOTP)
		secret = string(raw)
	}
	code := ""
	if secret != "" {
		code, _ = totp.GenerateCode(secret, time.Now())
	}
	respond(w, map[string]string{"code": code})
}
