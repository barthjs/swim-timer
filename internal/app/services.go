package app

import (
	"context"
	"io/fs"

	"github.com/rs/zerolog"

	"github.com/barthjs/swim-timer/internal/media"
	"github.com/barthjs/swim-timer/internal/store"
)

// Stores holds the stores of the application, all reading from the same file storage.
type Stores struct {
	Asset       *store.AssetStore
	Font        *store.FontStore
	Meet        *store.MeetStore
	Layout      *store.LayoutStore
	RecordBreak *store.RecordBreakStore
	RecordTable *store.RecordTableStore
	Recording   *store.RecordingStore
	Webhook     *store.WebhookStore
}

// NewStores builds the stores on storage, with the fonts of the application in bundledFonts
// and those of the operating system in systemFontDirs, and loads their data.
// A store whose data fails to load stays empty, so the application still starts and the files can be replaced.
func NewStores(ctx context.Context, logger zerolog.Logger, storage media.Storage, bundledFonts fs.FS, systemFontDirs []string) Stores {
	meetStore := store.NewMeetStore(storage)
	if err := meetStore.LoadAll(ctx); err != nil {
		logger.Warn().Err(err).Msg("failed to load meet data")
	}
	recordTableStore := store.NewRecordTableStore(storage)
	if err := recordTableStore.LoadAll(ctx); err != nil {
		logger.Warn().Err(err).Msg("failed to load record tables")
	}
	return Stores{
		Asset:       store.NewAssetStore(storage),
		Font:        store.NewFontStore(storage, bundledFonts, systemFontDirs),
		Meet:        meetStore,
		Layout:      store.NewLayoutStore(storage),
		RecordBreak: store.NewRecordBreakStore(storage),
		RecordTable: recordTableStore,
		Recording:   store.NewRecordingStore(storage),
		Webhook:     store.NewWebhookStore(storage),
	}
}
