package store

import (
	"context"

	"github.com/barthjs/swim-timer/internal/domain"
	"github.com/barthjs/swim-timer/internal/media"
)

// layoutsFolder is the storage folder the layouts are kept in.
const layoutsFolder = "layouts"

// LayoutStore keeps every layout as a JSON file in the storage, named after the layout.
type LayoutStore struct {
	files *jsonFiles[domain.Layout]
}

// NewLayoutStore creates a LayoutStore.
func NewLayoutStore(storage media.Storage) *LayoutStore {
	return &LayoutStore{
		files: newJSONFiles[domain.Layout](storage, layoutsFolder, "layout"),
	}
}

// List returns the names of all layouts, sorted by name.
func (s *LayoutStore) List(ctx context.Context) ([]string, error) {
	return s.files.names(ctx)
}

// Get returns the layout with the given name, or apperr.ErrNotFound if it does not exist.
// A name that cannot address a layout file fails with ErrInvalidName.
func (s *LayoutStore) Get(ctx context.Context, name string) (*domain.Layout, error) {
	return s.files.get(ctx, name)
}

// Save writes the layout under the given name, replacing an existing one.
// A name that cannot address a layout file fails with ErrInvalidName.
func (s *LayoutStore) Save(ctx context.Context, name string, layout domain.Layout) error {
	return s.files.save(ctx, name, layout)
}

// Delete removes the layout with the given name, or returns apperr.ErrNotFound if it does not exist.
// A name that cannot address a layout file fails with ErrInvalidName.
func (s *LayoutStore) Delete(ctx context.Context, name string) error {
	return s.files.delete(ctx, name)
}
