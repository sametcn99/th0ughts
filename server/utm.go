package server

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/sametcn99/th0ughts/feed"
	"golang.org/x/net/html"
	"golang.org/x/net/idna"
)

func linkHost(host string) string {
	name, err := idna.Lookup.ToASCII(host)
	if err != nil {
		return strings.ToLower(host)
	}
	return strings.TrimSuffix(strings.ToLower(name), ".")
}

// Append only missing keys. Preserve the spelling, order, repeated values and
// fragment of the author's URL, including links with an empty trailing '?'.
func taggedLink(raw, requestHost, siteHost string, parameters []feed.LinkParameter) string {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https" && u.Scheme != "") {
		return raw
	}
	host := linkHost(u.Hostname())
	if host == requestHost || host == siteHost {
		return raw
	}
	seen := map[string]bool{}
	for pair := range strings.SplitSeq(u.RawQuery, "&") {
		key, _, _ := strings.Cut(pair, "=")
		key, err = url.QueryUnescape(key)
		if err != nil {
			return raw
		}
		key = strings.ToLower(key)
		switch key {
		case "sig", "signature", "x-amz-signature", "x-goog-signature":
			return raw
		}
		seen[key] = true
	}
	base, fragment, hasFragment := strings.Cut(raw, "#")
	sep := "?"
	if strings.Contains(base, "?") {
		sep = "&"
		if u.RawQuery == "" || strings.HasSuffix(base, "&") {
			sep = ""
		}
	}
	var out strings.Builder
	out.WriteString(base)
	for _, p := range parameters {
		if !p.Enabled || seen[strings.ToLower(p.Key)] {
			continue
		}
		out.WriteString(sep)
		out.WriteString(url.QueryEscape(p.Key))
		out.WriteByte('=')
		out.WriteString(url.QueryEscape(p.Value))
		sep = "&"
	}
	if hasFragment {
		out.WriteByte('#')
		out.WriteString(fragment)
	}
	return out.String()
}

// Only touch links in sanitized post content. The Markdown, attachments,
// comments, host navigation, and other HTML remain independent of this setting.
func postBodyHTML(r *http.Request, site feed.Settings, src string) string {
	body := bodyHTML(src)
	if site.UTM == nil || !site.UTM.Enabled || len(site.UTM.Parameters) == 0 || !strings.Contains(body, "<a ") {
		return body
	}
	requestHost := linkHost((&url.URL{Host: r.Host}).Hostname())
	siteHost := ""
	if site.URL != "" {
		if u, err := url.Parse(site.URL); err == nil {
			siteHost = linkHost(u.Hostname())
		}
	}
	z := html.NewTokenizer(strings.NewReader(body))
	var out strings.Builder
	for {
		kind := z.Next()
		if kind == html.ErrorToken {
			break
		}
		if kind != html.StartTagToken || !strings.HasPrefix(string(z.Raw()), "<a ") {
			out.Write(z.Raw())
			continue
		}
		raw := string(z.Raw())
		token := z.Token()
		for i, attr := range token.Attr {
			if attr.Key != "href" {
				continue
			}
			if href := taggedLink(attr.Val, requestHost, siteHost, site.UTM.Parameters); href != attr.Val {
				token.Attr[i].Val = href
				raw = token.String()
			}
			break
		}
		out.WriteString(raw)
	}
	return out.String()
}
