package theme

import (
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

var length = regexp.MustCompile(`^([0-9]*\.?[0-9]+)(px|rem|em|%)?$`)
var dimension = regexp.MustCompile(`(?i)(-?[0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?)(px|rem|em|vw|vh|%)`)
var fontClamp = regexp.MustCompile(`^clamp\(([0-9.]+px), *[0-9.]+vw, *([0-9.]+px)\)$`)

func safeDeclaration(key, val string, embedded bool) bool {
	depth := 0
	for _, r := range val {
		switch r {
		case '(':
			depth++
		case ')':
			depth--
		}
		if depth < 0 || depth > 8 {
			return false
		}
	}
	if depth != 0 {
		return false
	}
	v := strings.ToLower(val)
	// Bundled responsive layouts hide redundant decorative elements.
	if embedded && (key == "display" && v == "none" || key == "margin") {
		return true
	}
	for _, m := range dimension.FindAllStringSubmatch(v, -1) {
		n, err := strconv.ParseFloat(m[1], 64)
		if key == "letter-spacing" && m[2] == "em" && n >= -0.08 && n <= 0.5 {
			continue
		}
		if err != nil || n < 0 || n > 4096 || m[2] != "px" && n > 100 {
			return false
		}
	}
	switch key {
	case "display":
		return slices.Contains([]string{"block", "inline", "inline-block", "flex", "inline-flex", "grid", "inline-grid", "flow-root"}, v)
	case "opacity":
		n, err := strconv.ParseFloat(v, 64)
		return err == nil && n == 1
	case "font-size", "line-height", "max-width", "width":
		if key == "font-size" {
			if clamp := fontClamp.FindStringSubmatch(v); clamp != nil {
				return safeDeclaration(key, clamp[1], false) && safeDeclaration(key, clamp[2], false)
			}
		}
		if key == "width" && v == "auto" || key == "line-height" && v == "normal" {
			return true
		}
		m := length.FindStringSubmatch(v)
		if m == nil {
			return false
		}
		n, _ := strconv.ParseFloat(m[1], 64)
		switch m[2] {
		case "px":
			return n >= 12
		case "em", "rem":
			return n >= 0.75
		case "%":
			return n >= 40 && (key == "width" || key == "max-width" || n >= 75)
		default:
			return key == "line-height" && n >= 1 && n <= 4
		}
	case "outline":
		fields := strings.Fields(v)
		return len(fields) == 3 && (fields[0] == "2px" || fields[0] == "3px") && fields[1] == "solid" && safeDeclaration("outline-color", fields[2], false)
	case "outline-offset":
		return v == "0" || v == "1px" || v == "2px" || v == "3px" || v == "4px"
	case "color", "outline-color":
		return Color(v) || customColor.MatchString(v) || v == "inherit" || v == "currentcolor"
	}
	return true
}

var customColor = regexp.MustCompile(`^var\(--[a-z][a-z0-9_-]*\)$`)
var paletteBlocks = regexp.MustCompile(`:root\{([^{}]*)\}`)

func luminance(hex string) float64 {
	var result float64
	for i, weight := range []float64{0.2126, 0.7152, 0.0722} {
		channel, _ := strconv.ParseUint(hex[i*2+1:i*2+3], 16, 8)
		c := float64(channel) / 255
		if c <= 0.04045 {
			c /= 12.92
		} else {
			c = math.Pow((c+0.055)/1.055, 2.4)
		}
		result += weight * c
	}
	return result
}

func contrast(a, b string) float64 {
	x, y := luminance(a), luminance(b)
	return (max(x, y) + 0.05) / (min(x, y) + 0.05)
}

// Check the shared reader and shadow-root colors after option overrides.
// Browser checks additionally inspect rendered elements in their actual layout.
func (t Theme) CheckPalette(values map[string]string) error {
	base := map[string]string{"ink": "#182129", "surface": "#ffffff", "canvas": "#f5f7f8", "accent": "#295b99", "on-accent": "#ffffff", "focus": "#8b6120"}
	check := func() error {
		for _, o := range t.Options {
			if _, ok := base[o.Key]; ok {
				base[o.Key] = o.CSS(values[o.Key])
			}
		}
		for _, pair := range [][2]string{{"ink", "surface"}, {"ink", "canvas"}, {"accent", "on-accent"}, {"focus", "surface"}} {
			a, b := base[pair[0]], base[pair[1]]
			if !Color(a) || !Color(b) {
				return problem(1, "contrast", pair[0]+" / "+pair[1])
			}
			minimum := 4.5
			if pair[0] == "focus" {
				minimum = 3
			}
			if contrast(a, b) < minimum {
				return problem(1, "contrast", pair[0]+" / "+pair[1])
			}
		}
		return nil
	}
	for _, rule := range paletteBlocks.FindAllStringSubmatch(t.Styles, -1) {
		for _, decl := range strings.Split(rule[1], ";") {
			k, v, _ := strings.Cut(decl, ":")
			if key := strings.TrimPrefix(k, "--"); key != "" {
				if _, ok := base[key]; ok {
					base[key] = v
				}
			}
		}
		if e := check(); e != nil {
			return e
		}
	}
	return check()
}
