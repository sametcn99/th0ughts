//go:build !js

package feed

import (
	"encoding/base64"

	"golang.org/x/crypto/argon2"
)

func password(p, salt string) string {
	return base64.RawStdEncoding.EncodeToString(argon2.IDKey([]byte(p), []byte(salt), 3, 64*1024, 2, 32))
}
