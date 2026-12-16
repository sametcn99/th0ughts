// Command demo adapts HTTP exchanges to a service worker. No network listener,
// OS credentials, process environment, or host filesystem are exposed.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"syscall/js"

	"github.com/sametcn99/th0ughts/server"
	"github.com/sametcn99/th0ughts/storage"
)

type application struct {
	*server.Browser
	db      *storage.Browser
	cookies map[string]string
}

func fromJS(a js.Value) []byte { b := make([]byte, a.Length()); js.CopyBytesToGo(b, a); return b }
func toJS(b []byte) js.Value {
	a := js.Global().Get("Uint8Array").New(len(b))
	js.CopyBytesToJS(a, b)
	return a
}

func load(entries js.Value) (*application, error) {
	ctx := context.Background()
	store, _ := storage.Open(ctx, storage.Config{})
	db := store.(*storage.Browser)
	a := &application{db: db, cookies: map[string]string{}}
	var checks []byte
	for i := 0; i < entries.Length(); i++ {
		item := entries.Index(i)
		key, b := item.Index(0).String(), fromJS(item.Index(1))
		switch {
		case key == "cookies":
			if e := json.Unmarshal(b, &a.cookies); e != nil {
				return nil, e
			}
		case key == "checks":
			checks = b
		case strings.HasPrefix(key, "blob/"):
			db.Objects[key] = b
		default:
			var r storage.Record
			if e := json.Unmarshal(b, &r); e != nil {
				return nil, e
			}
			db.Rows[key] = r
		}
	}
	a.Browser = server.NewBrowser(db)
	if checks != nil {
		if err := a.LoadChecks(checks); err != nil {
			return nil, err
		}
	}
	return a, nil
}

func (a *application) changes() map[string]any {
	out := map[string]any{}
	for key := range a.db.Changed {
		if r, ok := a.db.Rows[key]; ok {
			// Keep 64-bit pin ranks out of JavaScript's floating-point number type.
			raw, _ := json.Marshal(r)
			out[key] = toJS(raw)
		} else if b, ok := a.db.Objects[key]; ok {
			out[key] = toJS(b)
		} else {
			out[key] = nil
		}
	}
	clear(a.db.Changed)
	cookies, _ := json.Marshal(a.cookies)
	out["cookies"] = toJS(cookies)
	out["checks"] = toJS(a.SaveChecks())
	return out
}

func (a *application) serve(msg js.Value) map[string]any {
	path := msg.Get("path").String()
	r := httptest.NewRequest(msg.Get("method").String(), "https://demo.invalid"+path, bytes.NewReader(fromJS(msg.Get("body"))))
	for _, key := range []string{"accept", "content-type", "range", "authorization", "x-comment-challenge", "x-comment-code", "x-th0ughts-request"} {
		if v := msg.Get("headers").Get(key); v.Type() == js.TypeString {
			r.Header.Set(key, v.String())
		}
	}
	if !msg.Get("reader").Bool() {
		for k, v := range a.cookies {
			r.AddCookie(&http.Cookie{Name: k, Value: v})
		}
	}
	w := httptest.NewRecorder()
	a.ServeHTTP(w, r)
	result := w.Result()
	defer result.Body.Close()
	headers := map[string]any{}
	for _, key := range []string{"Content-Type", "Content-Range", "Content-Disposition", "Accept-Ranges", "Content-Security-Policy", "X-Content-Type-Options"} {
		if v := result.Header.Get(key); v != "" {
			headers[key] = v
		}
	}
	for _, c := range result.Cookies() {
		if c.MaxAge < 0 {
			delete(a.cookies, c.Name)
		} else {
			a.cookies[c.Name] = c.Value
		}
	}
	out := map[string]any{"status": result.StatusCode, "headers": headers, "body": toJS(w.Body.Bytes()), "mail": a.MailCode}
	if len(a.db.Changed) > 0 || r.Method == "POST" || len(result.Cookies()) > 0 {
		out["changes"] = a.changes()
	}
	return out
}

type offline struct{}

func (offline) RoundTrip(*http.Request) (*http.Response, error) {
	return nil, errors.New("offline demo")
}

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(io.Discard, nil)))
	http.DefaultTransport = offline{}
	var app *application
	js.Global().Set("demoRequest", js.FuncOf(func(_ js.Value, args []js.Value) (out any) {
		defer func() {
			if recover() != nil {
				out = nil
			}
		}()
		msg := args[0]
		if rows := msg.Get("rows"); !rows.IsUndefined() {
			var err error
			app, err = load(rows)
			if err != nil {
				return nil
			}
			if rows.Length() == 0 {
				if err = app.seed(msg); err != nil {
					return nil
				}
				return map[string]any{"changes": app.changes()}
			}
			return map[string]any{}
		}
		return app.serve(msg)
	}))
	select {}
}
