package store

import (
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/apperr"
	"github.com/barthjs/swim-timer/internal/domain"
)

func TestLayoutStore_List(t *testing.T) {
	t.Parallel()

	t.Run("returns the layouts sorted by name", func(t *testing.T) {
		t.Parallel()

		ctx := t.Context()
		st := NewLayoutStore(newTestStorage(t))
		require.NoError(t, st.Save(ctx, "b", testLayout("b")))
		require.NoError(t, st.Save(ctx, "a", testLayout("a")))

		names, err := st.List(ctx)

		require.NoError(t, err)
		assert.Equal(t, []string{"a", "b"}, names)
	})

	t.Run("skips other files", func(t *testing.T) {
		t.Parallel()

		ctx := t.Context()
		storage, root := newTestStorageWithRoot(t)
		st := NewLayoutStore(storage)
		require.NoError(t, st.Save(ctx, "valid", testLayout("valid")))
		writeFile(t, filepath.Join(root, layoutsFolder, "notes.txt"), "")
		writeFile(t, filepath.Join(root, layoutsFolder, "nested", "deep.json"), "{}")
		writeFile(t, filepath.Join(root, "other.json"), "{}")

		names, err := st.List(ctx)

		require.NoError(t, err)
		assert.Equal(t, []string{"valid"}, names)
	})
}

func TestLayoutStore_Get(t *testing.T) {
	t.Parallel()

	t.Run("rejects a broken file", func(t *testing.T) {
		t.Parallel()

		storage, root := newTestStorageWithRoot(t)
		writeFile(t, filepath.Join(root, layoutsFolder, "broken.json"), "{not json")

		_, err := NewLayoutStore(storage).Get(t.Context(), "broken")

		require.Error(t, err)
		assert.NotErrorIs(t, err, apperr.ErrNotFound, "a broken file is a decoding error, not a missing layout")
	})
}

// testLayout returns a layout with two lanes under the given name.
func testLayout(name string) domain.Layout {
	description := "camera on the left"
	return domain.Layout{
		Name:        name,
		Description: &description,
		Frame: domain.LayoutFrame{
			Width:  1920,
			Height: 1080,
		},
		Elements: []domain.LayoutElement{
			{
				ID:   "lane-1",
				Kind: domain.LayoutElementLane,
				TL: domain.Point{
					X: 0.01,
					Y: 0.02,
				},
				TR: domain.Point{
					X: 0.9,
					Y: 0.025,
				},
				BR: domain.Point{
					X: 0.95,
					Y: 0.08,
				},
				BL: domain.Point{
					X: 0.005,
					Y: 0.07,
				},
				Lane: &domain.LayoutLane{
					Number:     1,
					TextSize:   64,
					TextAnchor: domain.TextAnchorRight,
				},
			},
			{
				ID:     "lane-2",
				Kind:   domain.LayoutElementLane,
				Locked: true,
				TL: domain.Point{
					X: 0.005,
					Y: 0.09,
				},
				TR: domain.Point{
					X: 0.95,
					Y: 0.095,
				},
				BR: domain.Point{
					X: 0.99,
					Y: 0.16,
				},
				BL: domain.Point{
					X: 0.001,
					Y: 0.15,
				},
				Lane: &domain.LayoutLane{
					Number:     2,
					TextSize:   64,
					TextAnchor: domain.TextAnchorRight,
				},
			},
		},
	}
}
