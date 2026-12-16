package feed

import (
	"strings"
	"testing"
)

func TestAnalyticsPresets(t *testing.T) {
	for key, c := range presets {
		p := AnalyticsProvider{Provider: key, Enabled: true}
		if c.ID != "" {
			p.ID = "12345678"
		}
		switch key {
		case "ga4":
			p.ID = "G-1234567890"
		case "gtm":
			p.ID = "GTM-ABC1234"
		case "cloudflare":
			p.ID = strings.Repeat("a", 32)
		case "posthog":
			p.ID = "phc_example"
		}
		if c.Host != nil && *c.Host == "" {
			p.Host = "https://example.org/analytics/"
		}
		if c.Src == "" {
			p.Script = "https://example.org/script.js"
		}
		v, ok := p.Tracker()
		if !ok || strings.Contains(v.Src, "{") || !strings.HasPrefix(v.Src, "https://") {
			t.Errorf("preset %s: %+v", key, v)
		}
		for _, attr := range v.Attrs {
			if strings.Contains(attr, "{id}") || strings.Contains(attr, "{host}") {
				t.Errorf("unresolved %s", key)
			}
		}
	}
}

func TestAnalyticsValidation(t *testing.T) {
	valid := AnalyticsProvider{Provider: "custom", Script: "https://example.org/stats.js?a=1&b=2", Connect: "https://stats.example.org:8000", Attributes: []AnalyticsAttribute{{"data-site", "demo"}}}
	if _, ok := valid.Tracker(); !ok {
		t.Fatal("custom provider")
	}
	for _, p := range []AnalyticsProvider{
		{Provider: "unknown"}, {Provider: "ga4", ID: "UA-1234"}, {Provider: "umami"}, {Provider: "matomo", ID: "3"},
		{Provider: "custom", Script: "javascript:alert(1)"}, {Provider: "custom", Script: "https://a@b.test/s.js"},
		{Provider: "custom", Script: "https://*.test/s.js"}, {Provider: "umami", ID: "a", Host: "https://x;script-src"},
		{Provider: "custom", Script: valid.Script, Connect: "https://x.test; default-src *"},
		{Provider: "custom", Script: valid.Script, Connect: "https://x.test/path"},
		{Provider: "custom", Script: valid.Script, Attributes: []AnalyticsAttribute{{"onload", "a"}}},
		{Provider: "umami", ID: "x", Attributes: []AnalyticsAttribute{{"data-website-id", "y"}}},
		{Provider: "ga4", ID: "G-12345678", Flags: map[string]bool{"unknown": true}},
	} {
		if _, ok := p.Tracker(); ok {
			t.Errorf("accepted %+v", p)
		}
	}
	if (&AnalyticsSettings{Providers: []AnalyticsProvider{valid, valid}}).valid() {
		t.Fatal("duplicate")
	}
}
