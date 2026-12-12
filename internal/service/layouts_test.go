package service

import (
	"testing"
	"testing/fstest"

	"github.com/rs/zerolog"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/domain"
	"github.com/barthjs/swim-timer/internal/i18n"
	"github.com/barthjs/swim-timer/internal/media"
	"github.com/barthjs/swim-timer/internal/store"
)

func TestLayoutService_Save(t *testing.T) {
	t.Parallel()

	t.Run("rejects a layout of another name", func(t *testing.T) {
		t.Parallel()

		ctx := t.Context()
		broadcaster := &fakeBroadcaster{}
		svc := newLayoutServiceOn(newTestStorage(t), broadcaster)

		err := svc.Save(ctx, "a", testLayout("b"))

		assertValidation(t, err, "name", "invalid")
		layouts, err := svc.List(ctx)
		require.NoError(t, err)
		assert.Empty(t, layouts, "a layout of another name is not stored")
		assert.Zero(t, broadcaster.count(), "a rejected layout announces no change")
	})
}

func TestLayoutService_EnsureDefaults(t *testing.T) {
	t.Parallel()

	ctx := t.Context()
	bundle, err := i18n.NewFS(fstest.MapFS{
		"locales/en.json": {
			Data: []byte(`{"layout": {"timer": "Clock"}}`),
		},
	})
	require.NoError(t, err)

	t.Run("seeds the built-in layouts with translated names", func(t *testing.T) {
		t.Parallel()

		svc := newLayoutServiceOn(newTestStorage(t), &fakeBroadcaster{})

		err := svc.EnsureDefaults(ctx, bundle, "en")

		require.NoError(t, err)
		layouts, err := svc.List(ctx)
		require.NoError(t, err)
		names := make([]string, 0, len(layouts))
		for _, layout := range layouts {
			names = append(names, layout.Name)
		}
		assert.Equal(t, []string{"AR lanes", "Clock", "Info", "Lane info", "Splits", "Start list"}, names, "without a translation, the embedded name stays")
		clock, err := svc.Get(ctx, "Clock")
		require.NoError(t, err)
		assert.Equal(t, []string{"system:Barlow-ExtraBold"}, clock.Fonts())
		assert.Equal(t, "{{time}}", clock.Elements[0].Text.Template)
		assert.Equal(t, domain.LayoutDecimalPoint, clock.Format.DecimalSeparator)
	})

	t.Run("writes the texts in the locale", func(t *testing.T) {
		t.Parallel()

		svc := newLayoutServiceOn(newTestStorage(t), &fakeBroadcaster{})

		err := svc.EnsureDefaults(ctx, bundle, "de")

		require.NoError(t, err)
		startList, err := svc.Get(ctx, "Start list")
		require.NoError(t, err)
		assert.Equal(t, "Rekord", startList.Elements[1].StartList.RecordBadge)
		assert.Equal(t, domain.LayoutDecimalComma, startList.Format.DecimalSeparator)
	})

	t.Run("writes the texts in English for a locale without them", func(t *testing.T) {
		t.Parallel()

		svc := newLayoutServiceOn(newTestStorage(t), &fakeBroadcaster{})

		err := svc.EnsureDefaults(ctx, bundle, "fr")

		require.NoError(t, err)
		startList, err := svc.Get(ctx, "Start list")
		require.NoError(t, err)
		assert.Equal(t, "Record", startList.Elements[1].StartList.RecordBadge)
	})

	t.Run("leaves existing layouts alone", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/own.json", marshalLayout(t, testLayout("own")))
		svc := newLayoutServiceOn(storage, &fakeBroadcaster{})

		err := svc.EnsureDefaults(ctx, bundle, "en")

		require.NoError(t, err)
		assert.Equal(t, []string{"layouts/own.json"}, listFiles(t, storage, "layouts/"))
	})
}

// newLayoutServiceOn builds a layout service with its stores on storage.
func newLayoutServiceOn(storage media.Storage, broadcaster broadcaster) *LayoutService {
	return NewLayoutService(
		zerolog.Nop(),
		broadcaster,
		store.NewLayoutStore(storage),
		store.NewFontStore(storage, nil, nil),
		store.NewAssetStore(storage),
	)
}

// testLayout returns a valid layout with a lane and a text.
func testLayout(name string) domain.Layout {
	return domain.Layout{
		Name: name,
		Frame: domain.LayoutFrame{
			Width:  1920,
			Height: 1080,
		},
		Lanes: []domain.LayoutLaneElement{
			{
				ID:   "lane-1",
				Kind: domain.LayoutElementLane,
				Lane: domain.LayoutLane{
					Number:     1,
					TextAnchor: domain.TextAnchorLeft,
				},
			},
		},
		Elements: []domain.LayoutElement{
			{
				ID:   "text",
				Kind: domain.LayoutElementText,
				W:    1,
				H:    1,
				Text: &domain.LayoutText{
					Template: "{{time}}",
				},
			},
		},
	}
}
