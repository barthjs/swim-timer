package store

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/domain"
)

func TestLayoutStore_List(t *testing.T) {
	t.Parallel()

	t.Run("reads layouts written as YAML, JSON, and TOML", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/a.yaml", []byte("name: a\nframe:\n  width: 1920\n"))
		putFile(t, storage, "layouts/b.yml", []byte("name: b\n"))
		putFile(t, storage, "layouts/c.json", []byte(`{"name": "c"}`))
		putFile(t, storage, "layouts/d.toml", []byte("name = \"d\"\n[frame]\nheight = 1080\n"))

		layouts, err := NewLayoutStore(storage).List(t.Context())

		require.NoError(t, err)
		names := make([]string, 0, len(layouts))
		for _, layout := range layouts {
			names = append(names, layout.Name)
		}
		assert.Equal(t, []string{"a", "b", "c", "d"}, names)
		assert.Equal(t, 1920, layouts[0].Frame.Width)
		assert.Equal(t, 1080, layouts[3].Frame.Height)
	})

	t.Run("skips other files", func(t *testing.T) {
		t.Parallel()

		ctx := t.Context()
		storage := newTestStorage(t)
		st := NewLayoutStore(storage)
		require.NoError(t, st.Save(ctx, "valid", testLayout("valid")))
		putFile(t, storage, "layouts/notes.txt", []byte{})
		putFile(t, storage, "layouts/nested/deep.json", []byte("{}"))
		putFile(t, storage, "other.json", []byte("{}"))

		layouts, err := st.List(ctx)

		require.NoError(t, err)
		assert.Equal(t, []domain.Layout{
			testLayout("valid"),
		}, layouts)
	})

	t.Run("rejects a broken file", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/broken.json", []byte("{"))

		_, err := NewLayoutStore(storage).List(t.Context())

		assert.ErrorContains(t, err, "decoding layout")
	})

	t.Run("rejects a layout in several formats", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/twice.yaml", []byte("name: twice\n"))
		putFile(t, storage, "layouts/twice.json", []byte(`{"name": "twice"}`))

		layouts, err := NewLayoutStore(storage).List(t.Context())

		assert.ErrorIs(t, err, ErrAmbiguousFile)
		assert.Empty(t, layouts)
	})
}

func TestLayoutStore_Get(t *testing.T) {
	t.Parallel()

	t.Run("rejects a broken file", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/broken.json", []byte("{"))

		_, err := NewLayoutStore(storage).Get(t.Context(), "broken")

		assert.ErrorContains(t, err, `decoding layout "broken"`)
	})
}

func TestLayoutStore_Save(t *testing.T) {
	t.Parallel()

	t.Run("writes YAML and replaces the layout in another format", func(t *testing.T) {
		t.Parallel()

		ctx := t.Context()
		storage := newTestStorage(t)
		st := NewLayoutStore(storage)
		putFile(t, storage, "layouts/info.json", []byte(`{"name": "info"}`))

		err := st.Save(ctx, "info", testLayout("info"))

		require.NoError(t, err)
		assert.Equal(t, []string{"layouts/info.yaml"}, listFiles(t, storage, "layouts/"))
		assert.Contains(t, string(readFile(t, storage, "layouts/info.yaml")), "template: '{{time}}'")
		saved, err := st.Get(ctx, "info")
		require.NoError(t, err)
		assert.Equal(t, testLayout("info"), *saved)
	})
}

func TestLayoutStore_Delete(t *testing.T) {
	t.Parallel()

	t.Run("removes the layout in every format", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/twice.yaml", []byte("name: twice\n"))
		putFile(t, storage, "layouts/twice.toml", []byte("name = \"twice\"\n"))

		err := NewLayoutStore(storage).Delete(t.Context(), "twice")

		require.NoError(t, err)
		assert.Empty(t, listFiles(t, storage, "layouts/"))
	})
}

func TestLayoutStore_Seed(t *testing.T) {
	t.Parallel()

	t.Run("leaves existing layouts alone", func(t *testing.T) {
		t.Parallel()

		storage := newTestStorage(t)
		putFile(t, storage, "layouts/own.json", []byte("{}"))

		err := NewLayoutStore(storage).Seed(t.Context(), []domain.Layout{
			testLayout("a"),
		})

		require.NoError(t, err)
		assert.Equal(t, []string{"layouts/own.json"}, listFiles(t, storage, "layouts/"))
	})
}

// testLayout returns a valid layout with a locked lane and a text.
func testLayout(name string) domain.Layout {
	return domain.Layout{
		Name: name,
		Frame: domain.LayoutFrame{
			Width:  1920,
			Height: 1080,
		},
		Lanes: []domain.LayoutLaneElement{
			{
				ID:     "lane-1",
				Kind:   domain.LayoutElementLane,
				Locked: true,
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
				Lane: domain.LayoutLane{
					Number:     1,
					TextAnchor: domain.TextAnchorRight,
				},
			},
		},
		Elements: []domain.LayoutElement{
			{
				ID:   "text",
				Kind: domain.LayoutElementText,
				W:    0.5,
				H:    0.1,
				Text: &domain.LayoutText{
					Template: "{{time}}",
				},
			},
		},
	}
}
