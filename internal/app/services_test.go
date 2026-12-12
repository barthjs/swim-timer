package app_test

import (
	"testing"

	"github.com/rs/zerolog"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/app"
)

func TestNewStores(t *testing.T) {
	t.Parallel()

	t.Run("builds the stores on the storage", func(t *testing.T) {
		t.Parallel()

		cfg := testConfig(t)
		storage, err := app.NewStorage(zerolog.Nop(), cfg)
		require.NoError(t, err)

		stores := app.NewStores(t.Context(), zerolog.Nop(), storage, nil, nil)

		require.NotNil(t, stores.Meet)
		require.NotNil(t, stores.Layout)
		layouts, err := stores.Layout.List(t.Context())
		require.NoError(t, err)
		assert.Empty(t, layouts, "a fresh storage holds no layouts")
		assert.Empty(t, stores.Meet.Snapshot().Events, "missing meet files leave the meet data empty")
		webhooks, err := stores.Webhook.List(t.Context())
		require.NoError(t, err)
		assert.Empty(t, webhooks, "a fresh storage holds no webhooks")
	})
}
