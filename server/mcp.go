//go:build !js

package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/sametcn99/th0ughts/feed"
	theme "github.com/sametcn99/th0ughts/themes"
)

func MCP(list []Command, labels map[string]string, call func(context.Context, string, json.RawMessage) (any, error)) *mcp.Server {
	srv := mcp.NewServer(&mcp.Implementation{Name: "th0ughts", Version: "1"}, nil)
	for _, op := range list {
		srv.AddTool(&mcp.Tool{Name: op.Name, Description: labels[op.Name], InputSchema: op.Schema}, func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
			v, e := call(ctx, op.Name, req.Params.Arguments)
			if e != nil {
				_, code := errorStatus(e)
				message := labels[code]
				var d *theme.Diagnostic
				if errors.As(e, &d) {
					message = d.Localize(labels)
				}
				return &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: message}}}, nil
			}
			b, e := json.Marshal(v)
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: string(b)}}}, e
		})
	}
	return srv
}
func (s *Server) mcpHTTP(w http.ResponseWriter, r *http.Request) {
	a := s.actor(r)
	if r.Header.Get("Authorization") != "" && a.Session == "" {
		fail(w, feed.Denied)
		return
	}
	l := r.URL.Query().Get("lang")
	if !feed.Locale(l) {
		l = "en"
	}
	allowed := []Command{}
	for _, op := range commands {
		if visible(a, op) {
			allowed = append(allowed, op)
		}
	}
	srv := MCP(allowed, s.catalog[l], func(ctx context.Context, name string, b json.RawMessage) (any, error) {
		for _, op := range allowed {
			if op.Name == name {
				return op.Run(ctx, s, a, b)
			}
		}
		return nil, feed.Denied
	})
	mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return srv }, &mcp.StreamableHTTPOptions{Stateless: true, JSONResponse: true, MaxRequestBodyBytes: 1 << 20}).ServeHTTP(w, r)
}
func RemoteMCP(lang string, names map[string]bool, call func(context.Context, string, json.RawMessage) (any, error)) *mcp.Server {
	list := []Command{}
	for _, op := range commands {
		if names[op.Name] {
			list = append(list, op)
		}
	}
	return MCP(list, Labels(lang), call)
}
