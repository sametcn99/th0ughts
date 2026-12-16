package server

import (
	"crypto/sha256"
	"fmt"
	"net/http"
	"runtime"
	"slices"
	"strings"

	"github.com/sametcn99/th0ughts/feed"
)

func privacySignal(r *http.Request) bool {
	return r.Header.Get("DNT") == "1" || r.Header.Get("Sec-GPC") == "1"
}

func analyticsHTML(w http.ResponseWriter, a *feed.AnalyticsSettings, words map[string]string, post, search bool) string {
	// The offline Pages demo never runs third-party code.
	if runtime.GOOS == "js" || a == nil || !a.Enabled || search && !a.IncludeSearch ||
		a.Scope == "feed" && post || a.Scope == "post" && !post {
		return ""
	}
	var trackers []feed.Tracker
	var scripts, connect, frames []string
	for _, p := range a.Providers {
		if !p.Enabled {
			continue
		}
		t, ok := p.Tracker()
		if !ok {
			continue
		}
		trackers = append(trackers, t)
		scripts = append(scripts, t.Scripts...)
		connect = append(connect, t.Connect...)
		if t.Frame != "" {
			frames = append(frames, t.Frame)
		}
	}
	if len(trackers) == 0 {
		return ""
	}
	policy := w.Header().Get("Content-Security-Policy")
	extend := func(key string, values []string) {
		slices.Sort(values)
		source := key + " 'self'"
		policy = strings.Replace(policy, source, source+" "+strings.Join(slices.Compact(values), " "), 1)
	}
	extend("script-src", scripts)
	extend("connect-src", connect)
	extend("img-src", connect)
	if len(frames) > 0 {
		policy += "; frame-src 'self' " + strings.Join(frames, " ")
	}
	w.Header().Set("Content-Security-Policy", policy)

	var controls string
	if !a.Immediate {
		controls = fmt.Sprintf(`<div id="analytics-choice" hidden><button type="button" hidden>%s</button><section hidden aria-label="%s"><p>%s <strong></strong></p><button type="button">%s</button> <button type="button">%s</button></section></div>`,
			esc(words["analytics_choice"]), esc(words["analytics_choice"]), esc(words["analytics_prompt"]), esc(words["analytics_deny"]), esc(words["analytics_accept"]))
	}

	payload := jsonText(trackers)
	// Expanding page coverage also requires a new decision.
	version := sha256.Sum256([]byte(fmt.Sprintf("%s/%t/%s", a.Scope, a.IncludeSearch, payload)))
	return controls + fmt.Sprintf(`<script id="analytics-config" type="application/json" data-version="%x">%s</script><script defer src="%s"></script>`, version, payload, assetURL("analytics.js"))
}
