//go:build browserfixture

package server

import (
	"context"
	"fmt"
	"net"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/sametcn99/th0ughts/storage"
)

// Only the browser test executable uses this isolated DNS fixture.
func TestCommentBrowser(t *testing.T) {
	dir := os.Getenv("TEST_COMMENT_DIR")
	if dir == "" {
		t.Skip("started by the browser tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	s, err := Open(ctx, dir, os.Getenv("TH0UGHTS_MASTER_KEY"), storage.Config{})
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	s.guest.resolver = &testMailDNS{mx: []*net.MX{{Host: "mail.example.test."}}}
	srv := httptest.NewServer(s)
	defer srv.Close()
	fmt.Fprintln(os.Stderr, "Listening on", srv.Listener.Addr())
	s.RunCommentWebhooks(ctx)
}
