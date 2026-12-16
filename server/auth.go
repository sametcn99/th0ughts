package server

import (
	"context"
	"errors"
	"net/http"

	"github.com/pquerna/otp/totp"
	"github.com/sametcn99/th0ughts/feed"
	"github.com/sametcn99/th0ughts/storage"
)

func cookie(r *http.Request, name string) string {
	c, e := r.Cookie(cookieName(r, name))
	if e != nil {
		return ""
	}
	return c.Value
}
func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	token, e := s.A.Session(r.Context())
	if e != nil {
		fail(w, e)
		return
	}
	if raw := cookie(r, "session"); raw != "" {
		if e = s.S.DB.Delete(r.Context(), "session", feed.Digest(raw)); e != nil {
			fail(w, e)
			return
		}
	}
	s.setCookie(w, r, "session", token, 43200)
	respond(w, map[string]bool{"ok": true})
}
func (s *Server) auth(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	op := r.PathValue("op")
	actor := s.actor(r)
	if op == "logout" {
		if actor.Owner {
			if e := s.S.DB.Delete(ctx, "session", actor.Session); e != nil {
				fail(w, e)
				return
			}
		}
		s.setCookie(w, r, "session", "", -1)
		respond(w, true)
		return
	}
	if op == "passkey-register" || op == "passkey-login" || op == "register-finish" || op == "login-finish" {
		s.passkey(w, r, op, actor)
		return
	}
	if op == "otp-begin" {
		if !actor.Recent() {
			fail(w, feed.Denied)
			return
		}
		k, e := totp.Generate(totp.GenerateOpts{Issuer: "th0ughts", AccountName: "owner"})
		if e != nil {
			fail(w, e)
			return
		}
		s.setCookie(w, r, "otp", s.issueTicket(k.Secret(), actor.Session), 300)
		respond(w, map[string]string{"secret": k.Secret(), "url": k.URL()})
		return
	}
	var in struct{ Password, Code, Master, Driver, Address string }
	if e := decode(w, r, &in); e != nil {
		fail(w, e)
		return
	}
	switch op {
	case "bootstrap":
		if !s.allowedAttempt(r) {
			fail(w, feed.Denied)
			return
		}
		_, e := s.A.Account(ctx)
		if !errors.Is(e, storage.ErrMissing) || !s.masterOK(in.Master) {
			fail(w, feed.Denied)
			return
		}
		s.setCookie(w, r, "bootstrap", s.issueTicket(true, "setup"), 300)
		respond(w, true)
	case "setup":
		if _, ok := s.ticket(cookie(r, "bootstrap"), "setup", false); !ok {
			fail(w, feed.Denied)
			return
		}
		if _, e := s.A.Account(ctx); !errors.Is(e, storage.ErrMissing) {
			fail(w, feed.Conflict)
			return
		}
		if len(in.Password) < 12 || len(in.Password) > 256 {
			fail(w, feed.Invalid)
			return
		}
		if in.Driver != "" && in.Driver != s.cfg.Driver || in.Address != "" && in.Address != s.cfg.Address {
			addr := in.Address
			if local := storage.LocalAddress(s.dir, in.Driver); local != "" {
				addr = local
			}
			if e := s.connect(ctx, storage.Config{Driver: in.Driver, Address: addr}); e != nil {
				fail(w, feed.Invalid)
				return
			}
		}
		if e := s.A.Setup(ctx, in.Password, false); e != nil {
			fail(w, e)
			return
		}
		s.ticket(cookie(r, "bootstrap"), "setup", true)
		s.setCookie(w, r, "bootstrap", "", -1)
		s.login(w, r)
	case "login":
		if !s.allowedAttempt(r) {
			fail(w, feed.Denied)
			return
		}
		if e := s.A.Check(ctx, in.Password, in.Code); e != nil {
			fail(w, e)
			return
		}
		s.login(w, r)
	case "otp-finish":
		v, ok := s.ticket(cookie(r, "otp"), actor.Session, true)
		if !ok {
			fail(w, feed.Denied)
			return
		}
		codes, e := s.A.EnableOTP(ctx, actor, v.(string), in.Code)
		if e != nil {
			fail(w, e)
			return
		}
		respond(w, codes)
	default:
		fail(w, storage.ErrMissing)
	}
}
func (s *Server) Recover(ctx context.Context, password string) error {
	return s.A.Setup(ctx, password, true)
}
