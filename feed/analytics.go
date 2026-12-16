package feed

import (
	_ "embed"
	"encoding/json"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// AnalyticsSettings is optional so older clients can still publish settings.
type AnalyticsSettings struct {
	Enabled       bool                `json:"enabled"`
	Immediate     bool                `json:"immediate,omitempty"`
	IncludeSearch bool                `json:"includeSearch,omitempty"`
	Scope         string              `json:"scope,omitempty"`
	Providers     []AnalyticsProvider `json:"providers"`
}

type AnalyticsProvider struct {
	Provider   string               `json:"provider"`
	Enabled    bool                 `json:"enabled"`
	ID         string               `json:"id,omitempty"`
	Host       string               `json:"host,omitempty"`
	Script     string               `json:"script,omitempty"`
	Flags      map[string]bool      `json:"flags,omitempty"`
	Attributes []AnalyticsAttribute `json:"attributes,omitempty"`
	Connect    string               `json:"connect,omitempty"`
}
type AnalyticsAttribute struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

// The editor imports the same catalog. Only built-in presets may specify
// wildcard destinations, script dependencies or non-data attributes.
//
//go:embed analytics.json
var analyticsCatalog []byte

type preset struct {
	Name, ID, Pattern, Src  string
	Host                    *string
	Attrs                   map[string]string
	Flags, Connect, Scripts []string
	idPattern               *regexp.Regexp
}

var presets = func() map[string]preset {
	var entries map[string]preset
	if err := json.Unmarshal(analyticsCatalog, &entries); err != nil {
		panic(err)
	}
	for key, p := range entries {
		if p.Pattern == "" {
			p.Pattern = "[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}"
		}
		p.idPattern = regexp.MustCompile("^" + p.Pattern + "$")
		entries[key] = p
	}
	return entries
}()

var analyticsHost = regexp.MustCompile(`^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$`)
var dataName = regexp.MustCompile(`^data-[a-z0-9][a-z0-9_-]{0,58}$`)

// Never concatenate unchecked CSP sources from settings or archives.
func analyticsOrigin(raw string) string {
	if len(raw) > 1024 || !strings.HasPrefix(raw, "https://") || strings.ContainsAny(raw, " \t\r\n#\\<>\"") {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.User != nil || !analyticsHost.MatchString(u.Hostname()) || strings.HasSuffix(u.Host, ":") {
		return ""
	}
	if port := u.Port(); port != "" {
		if n, err := strconv.ParseUint(port, 10, 16); err != nil || n == 0 {
			return ""
		}
	}
	return "https://" + u.Host
}

func (a *AnalyticsSettings) valid() bool {
	if a == nil {
		return true
	}
	if len(a.Providers) > 32 || a.Scope != "" && a.Scope != "feed" && a.Scope != "post" {
		return false
	}
	seen := map[string]bool{}
	for _, p := range a.Providers {
		key := p.Provider
		if key == "custom" {
			key += ":" + p.Script
		}
		if seen[key] {
			return false
		}
		seen[key] = true
		if _, ok := p.Tracker(); !ok {
			return false
		}
	}
	return true
}

// Tracker contains the public bootstrap data for one enabled provider.
type Tracker struct {
	Name     string            `json:"name"`
	Provider string            `json:"provider"`
	ID       string            `json:"id,omitempty"`
	Host     string            `json:"host,omitempty"`
	Src      string            `json:"src"`
	Attrs    map[string]string `json:"attrs"`
	Flags    map[string]bool   `json:"flags,omitempty"`
	Scripts  []string          `json:"-"`
	Connect  []string          `json:"-"`
	Frame    string            `json:"-"`
}

func (p AnalyticsProvider) Tracker() (Tracker, bool) {
	var bad Tracker
	c, ok := presets[p.Provider]
	if !ok || c.ID != "" && !c.idPattern.MatchString(p.ID) || c.ID == "" && p.ID != "" {
		return bad, false
	}
	t := Tracker{Name: c.Name, Provider: p.Provider, ID: p.ID, Flags: p.Flags, Attrs: map[string]string{}}
	if c.Host != nil {
		t.Host = strings.TrimRight(p.Host, "/")
		if p.Host == "" {
			t.Host = *c.Host
		}
		origin := analyticsOrigin(t.Host)
		if origin == "" || strings.Contains(t.Host, "?") {
			return bad, false
		}
		t.Connect = append(t.Connect, origin)
		if p.Provider == "offen" {
			t.Frame = origin
		}
	} else if p.Host != "" {
		return bad, false
	}
	assets := strings.Replace(t.Host, ".i.posthog.com", "-assets.i.posthog.com", 1)
	expand := strings.NewReplacer("{host}", t.Host, "{assets}", assets, "{id}", p.ID)
	t.Src = p.Script
	if t.Src == "" {
		t.Src = expand.Replace(c.Src)
	}
	origin := analyticsOrigin(t.Src)
	if origin == "" {
		return bad, false
	}
	t.Scripts = append([]string{origin}, c.Scripts...)
	t.Connect = append(t.Connect, origin)
	t.Connect = append(t.Connect, c.Connect...)
	if p.Provider == "custom" {
		t.Name = origin
	}
	for k, v := range c.Attrs {
		t.Attrs[k] = expand.Replace(v)
	}
	if p.Provider == "umami" && t.Host == *c.Host {
		delete(t.Attrs, "data-host-url")
		t.Connect = append(t.Connect, "https://gateway.umami.is")
	}
	for k := range p.Flags {
		if !slices.Contains(c.Flags, k) {
			return bad, false
		}
	}
	if len(p.Attributes) > 16 || len(p.Connect) > 512 || len(strings.Fields(p.Connect)) > 4 {
		return bad, false
	}
	for _, attr := range p.Attributes {
		_, exists := t.Attrs[attr.Name]
		if exists || c.Attrs[attr.Name] != "" || !dataName.MatchString(attr.Name) || len(attr.Value) > 512 || strings.ContainsAny(attr.Value, "\x00\r\n") {
			return bad, false
		}
		t.Attrs[attr.Name] = attr.Value
	}
	for _, v := range strings.Fields(p.Connect) {
		if analyticsOrigin(v) != v || len(v) > 128 {
			return bad, false
		}
		t.Connect = append(t.Connect, v)
	}
	return t, true
}
