//go:build !js

package server

import (
	"net"
	"net/http"
	"net/url"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
	"github.com/sametcn99/th0ughts/feed"
)

func (s *Server) passkey(w http.ResponseWriter, r *http.Request, op string, user feed.Actor) {
	register := op == "passkey-register" || op == "register-finish"
	if register && !user.Recent() || !register && !s.allowedAttempt(r) {
		fail(w, feed.Denied)
		return
	}
	u, e := s.A.Account(r.Context())
	if e != nil {
		fail(w, feed.Denied)
		return
	}
	origin := s.origin(r)
	o, e := url.Parse(origin)
	if e != nil {
		fail(w, feed.Invalid)
		return
	}
	if net.ParseIP(o.Hostname()) != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(400)
		w.Write([]byte(`{"error":"passkey_domain"}`))
		return
	}
	wa, e := webauthn.New(&webauthn.Config{RPDisplayName: "th0ughts", RPID: o.Hostname(), RPOrigins: []string{origin}, AuthenticatorSelection: protocol.AuthenticatorSelection{UserVerification: protocol.VerificationRequired}})
	if e != nil {
		fail(w, e)
		return
	}
	binding := "passkey-login:" + u.ID
	if register {
		binding = "passkey-register:" + user.Session
	}
	if op == "passkey-login" || op == "passkey-register" {
		var data *webauthn.SessionData
		var opt any
		if register {
			opt, data, e = wa.BeginRegistration(u)
		} else {
			opt, data, e = wa.BeginLogin(u, webauthn.WithUserVerification(protocol.VerificationRequired))
		}
		if e != nil {
			fail(w, feed.Denied)
			return
		}
		s.setCookie(w, r, "ceremony", s.issueTicket(data, binding), 300)
		respond(w, opt)
		return
	}
	v, ok := s.ticket(cookie(r, "ceremony"), binding, true)
	if !ok {
		fail(w, feed.Denied)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var cred *webauthn.Credential
	if register {
		cred, e = wa.FinishRegistration(u, *v.(*webauthn.SessionData), r)
	} else {
		cred, e = wa.FinishLogin(u, *v.(*webauthn.SessionData), r)
	}
	if e != nil || cred.Authenticator.CloneWarning {
		fail(w, feed.Denied)
		return
	}
	if e = s.A.Credential(r.Context(), *cred, u.ID); e != nil {
		fail(w, e)
		return
	}
	if register {
		respond(w, true)
	} else {
		s.login(w, r)
	}
}
