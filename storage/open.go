//go:build !js

package storage

import (
	"context"
	"fmt"
)

func Open(ctx context.Context, c Config) (Store, error) {
	switch c.Driver {
	case "redb", "lmdb":
		return openNative(c)
	case "json", "json-dir":
		return openFiles(c)
	case "sqlite", "postgres", "mysql", "mariadb":
		return openSQL(ctx, c)
	case "mongodb":
		return openMongo(ctx, c)
	}
	return nil, fmt.Errorf("unsupported driver %q", c.Driver)
}
