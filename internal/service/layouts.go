package service

import (
	"context"
	"errors"
	"fmt"

	"github.com/rs/zerolog"

	"github.com/barthjs/swim-timer/internal/apperr"
	"github.com/barthjs/swim-timer/internal/domain"
	"github.com/barthjs/swim-timer/internal/store"
)

// LayoutService manages the layouts of the overlays and announces every change, so open overlays show it at once.
type LayoutService struct {
	logger      zerolog.Logger
	broadcaster broadcaster
	store       *store.LayoutStore
}

// NewLayoutService creates a LayoutService.
func NewLayoutService(logger zerolog.Logger, broadcaster broadcaster, layouts *store.LayoutStore) *LayoutService {
	return &LayoutService{
		logger:      logger,
		broadcaster: broadcaster,
		store:       layouts,
	}
}

// List returns the names of all layouts.
func (s *LayoutService) List(ctx context.Context) ([]string, error) {
	return s.store.List(ctx)
}

// Get returns the layout with the given name, or apperr.ErrNotFound if it does not exist
// or name cannot address a layout file.
func (s *LayoutService) Get(ctx context.Context, name string) (*domain.Layout, error) {
	layout, err := s.store.Get(ctx, name)
	if errors.Is(err, store.ErrInvalidName) {
		return nil, apperr.ErrNotFound
	}
	return layout, err
}

// Save creates or replaces the layout with the given name, which has to match the layout's own name,
// so a stored layout always carries its file name. The rules are described on the Layouts page of the documentation.
func (s *LayoutService) Save(ctx context.Context, name string, layout domain.Layout) error {
	if layout.Name != name {
		return apperr.NewValidationError("name", "invalid")
	}
	if err := validateLayout(layout); err != nil {
		return err
	}

	err := s.store.Save(ctx, name, layout)
	if errors.Is(err, store.ErrInvalidName) {
		return apperr.NewValidationError("name", "invalid")
	}
	if err != nil {
		return err
	}

	announceChange(s.logger, s.broadcaster, domain.ResourceLayout, name)
	return nil
}

// Delete removes the layout with the given name, or returns apperr.ErrNotFound if it does not exist
// or name cannot address a layout file.
func (s *LayoutService) Delete(ctx context.Context, name string) error {
	err := s.store.Delete(ctx, name)
	if errors.Is(err, store.ErrInvalidName) {
		return apperr.ErrNotFound
	}
	if err != nil {
		return err
	}

	announceChange(s.logger, s.broadcaster, domain.ResourceLayout, name)
	return nil
}

// validateLayout checks the rules of a layout that span more than one field:
// the IDs of the elements are unique, and the lanes number themselves from 1 without gaps.
func validateLayout(layout domain.Layout) error {
	fields := apperr.FieldErrors{}
	fail := func(field, tag string) {
		fields[field] = append(fields[field], apperr.FieldError{
			Tag: tag,
		})
	}

	ids := map[string]struct{}{}
	numbers := map[int]string{}
	for i, element := range layout.Elements {
		field := fmt.Sprintf("elements[%d]", i)
		if _, taken := ids[element.ID]; taken {
			fail(field+".id", "unique")
		}
		ids[element.ID] = struct{}{}

		switch element.Kind {
		case domain.LayoutElementLane:
			if _, taken := numbers[element.Lane.Number]; taken {
				fail(field+".lane.number", "unique")
			}
			numbers[element.Lane.Number] = field + ".lane.number"
		}
	}

	// Unique numbers from 1 run without a gap exactly when none exceeds their count
	for number, field := range numbers {
		if number > len(numbers) {
			fail(field, "lane_number_gap")
		}
	}

	if len(fields) > 0 {
		return &apperr.ValidationError{
			Fields: fields,
		}
	}
	return nil
}
