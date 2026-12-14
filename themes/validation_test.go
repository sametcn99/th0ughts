package theme

import (
	"errors"
	"strings"
	"testing"
)

func TestStrictUpload(t *testing.T) {
	base := strings.Replace(Builtins()["starter"], "starter", "folio", 1)
	if _, err := CompileUpload(base); err != nil {
		t.Fatal(err)
	}
	replace := func(before, after string) string { return strings.Replace(base, before, after, 1) }
	style := func(rule string) string { return base + "<style>" + rule + "</style>" }
	block := func(opts string) string {
		return base + `<script type="application/json" id="options">` + opts + "</script>"
	}
	for name, src := range map[string]string{
		"missing layouts":      `<meta name="theme" content="tiny" title="Tiny">`,
		"missing settings":     replace(`<slot name="settings"></slot>`, ""),
		"missing thread":       replace(`<slot name="comments"></slot>`, ""),
		"missing article link": replace(`<slot name="readmore"></slot>`, ""),
		"bad closing tag":      replace("</slot>", "</section>"),
		"trailing markup":      base + "<template",
		"duplicate meta":       base + `<meta name=theme content=a title=b>`,
		"duplicate attribute":  replace("name=\"body\"", "name=body name=body"),
		"handler":              replace("<slot ", "<slot onclick=bad "),
		"hidden":               replace("<slot ", "<slot hidden=true "),
		"inert":                replace("<slot ", "<slot inert=true "),
		"nested slot":          replace("</slot>", "<slot name=body></slot></slot>"),
		"active child":         replace("</slot>", "<script>bad</script></slot>"),
		"conditional ancestor": replace(`<slot name="login"></slot>`, `<aside data-if="owner"><slot name="login"></slot></aside>`),
		"conditional controls": replace(`name="settings"`, `data-if="tags" name="settings"`),
		"hidden wrapper":       replace(`<slot name="posts"></slot>`, `<div class="visually-hidden"><slot name="posts"></slot></div>`),
		"unreachable variant":  base + `<template id="item-article"><section data-if="short"><slot name="body"></slot></section></template>`,
		"responsive hiding":    style("@media (max-width: 600px){.entry {display:none}}"),
		"invisible":            style(".secure-slot{opacity:0}"),
		"zero font":            style(".prose{font-size:0px}"),
		"focus":                style(".entry a:focus-visible{outline:none}"),
		"color":                style(":root{--ink:#ffffff}"),
		"motion control":       replace(`<slot name="header"></slot>`, `<slot name="header"></slot><slot name="motion"></slot>`),
		"keyframes":            style("@keyframes spin {to {opacity:0}}"),
		"css animation":        style(".entry{animation:spin 1s infinite}"),
		"css network":          style(".entry{background:url(example)}"),
		"external options":     base + `<script src="x" type="application/json" id="options">[]</script>`,
		"missing locale":       block(`[{"key":"test","default":"#000000","labels":{"en":"X"}}]`),
		"unknown option":       block(`[{"key":"test","default":"#000000","labels":{"en":"X","tr":"X"},"url":"x"}]`),
		"duplicate field":      block(`[{"key":"test","key":"bad","default":"#000000","labels":{"en":"X","tr":"X"}}]`),
		"reserved id":          Builtins()["starter"],
		"invalid utf8":         base + "\xff",
		"too large":            base + strings.Repeat(" ", 65536),
	} {
		t.Run(name, func(t *testing.T) {
			_, err := CompileUpload(src)
			var d *Diagnostic
			if !errors.As(err, &d) || d.Line < 1 || d.Kind == "" {
				t.Fatalf("expected diagnostic, got %v", err)
			}
		})
	}
}

func TestEveryLayoutRequiresItsSlots(t *testing.T) {
	source := strings.Replace(Builtins()["starter"], "starter", "custom", 1)
	for view, required := range slots {
		open := `<template id="` + view + `">`
		before, layout, _ := strings.Cut(source, open)
		layout, after, _ := strings.Cut(layout, "</template>")
		if _, err := CompileUpload(before + after); err == nil {
			t.Error("missing template", view)
		}
		for _, name := range required {
			slot := `<slot name="` + name + `"></slot>`
			for _, replacement := range []string{"", slot + slot} {
				if _, err := CompileUpload(before + open + strings.Replace(layout, slot, replacement, 1) + "</template>" + after); err == nil {
					t.Error(view, name)
				}
			}
		}
	}
}
