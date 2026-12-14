package feed

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

type UTMSettings struct {
	Enabled    bool            `json:"enabled"`
	Parameters []LinkParameter `json:"parameters"`
}

type LinkParameter struct {
	Key     string `json:"key"`
	Value   string `json:"value"`
	Enabled bool   `json:"enabled"`
}

var parameterName = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.~-]{0,63}$`)

func (u *UTMSettings) valid() bool {
	if u == nil {
		return true
	}
	if len(u.Parameters) > 20 {
		return false
	}
	seen := map[string]bool{}
	for _, p := range u.Parameters {
		k := strings.ToLower(p.Key)
		if !parameterName.MatchString(p.Key) || seen[k] || strings.TrimSpace(p.Value) == "" ||
			!utf8.ValidString(p.Value) || utf8.RuneCountInString(p.Value) > 256 || strings.IndexFunc(p.Value, unicode.IsControl) >= 0 {
			return false
		}
		seen[k] = true
	}
	return true
}
