package app

import (
	"path/filepath"
	"testing"

	"github.com/rs/zerolog"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/config"
	"github.com/barthjs/swim-timer/internal/media"
)

func TestMemoryTasks(t *testing.T) {
	t.Parallel()

	t.Run("cleans up the rate limits and the sessions", func(t *testing.T) {
		t.Parallel()
		cfg, err := config.Defaults()
		require.NoError(t, err)
		cfg.Storage.Driver = media.DriverLocal
		cfg.Storage.Path = filepath.Join(t.TempDir(), "data")
		in, err := newInfra(zerolog.Nop(), cfg, Deps{})
		require.NoError(t, err)

		tasks := memoryTasks(in)

		names := make([]string, 0, len(tasks))
		for _, task := range tasks {
			names = append(names, task.Name)
		}
		assert.Equal(t, []string{"ratelimit-cleanup", "session-cleanup"}, names)
	})
}
