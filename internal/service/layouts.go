package service

import (
	"context"
	"embed"
	"encoding/json/v2"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"strings"

	"github.com/rs/zerolog"

	"github.com/barthjs/swim-timer/internal/apperr"
	"github.com/barthjs/swim-timer/internal/domain"
	"github.com/barthjs/swim-timer/internal/i18n"
	"github.com/barthjs/swim-timer/internal/store"
)

// defaultLayoutsFS holds the built-in layouts and their texts per locale,
// keyed by the file name of the layout and the ID of the element.
//
//go:embed layouts/defaults/*.yaml layouts/texts/*.json
var defaultLayoutsFS embed.FS

// defaultLayoutExtension is the extension of the built-in layouts, in the format the store writes layouts in.
const defaultLayoutExtension = ".yaml"

const (
	// maxGroupDepth is how deep groups may nest in one another.
	maxGroupDepth = 4
	// boxTolerance lets a box end on the edge of the image despite the rounding of fractions in the browser.
	boxTolerance = 1e-9
)

// LayoutService manages the layouts of the overlays and announces every change, so open overlays show it at once.
type LayoutService struct {
	logger      zerolog.Logger
	broadcaster broadcaster
	store       *store.LayoutStore
	fonts       *store.FontStore
	assets      *store.AssetStore
}

// NewLayoutService creates a LayoutService.
func NewLayoutService(logger zerolog.Logger, broadcaster broadcaster, layouts *store.LayoutStore, fonts *store.FontStore, assets *store.AssetStore) *LayoutService {
	return &LayoutService{
		logger:      logger,
		broadcaster: broadcaster,
		store:       layouts,
		fonts:       fonts,
		assets:      assets,
	}
}

// List returns all layouts, sorted by name.
func (s *LayoutService) List(ctx context.Context) ([]domain.Layout, error) {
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
// so a stored layout always carries its file name. The Layouts page of the reference describes
// the rules it checks, and a violation fails with a validation error of the field.
// Every font of the operating system the layout uses that the system has is kept as a copy among the uploaded fonts.
func (s *LayoutService) Save(ctx context.Context, name string, layout domain.Layout) error {
	if layout.Name != name {
		return apperr.NewValidationError("name", "invalid")
	}
	if err := s.validate(ctx, layout); err != nil {
		return err
	}
	for _, font := range layout.Fonts() {
		if err := s.fonts.SaveCopy(ctx, font); err != nil {
			return err
		}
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

// EnsureDefaults stores the built-in layouts if no layout is stored yet,
// with their names, their texts, and their decimal separator in locale.
func (s *LayoutService) EnsureDefaults(ctx context.Context, translator *i18n.Bundle, locale string) error {
	entries, err := defaultLayoutsFS.ReadDir("layouts/defaults")
	if err != nil {
		return fmt.Errorf("service: reading embedded default layouts: %w", err)
	}
	templates, err := defaultTemplates(locale)
	if err != nil {
		return err
	}

	layouts := make([]domain.Layout, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || path.Ext(entry.Name()) != defaultLayoutExtension {
			continue
		}

		data, err := defaultLayoutsFS.ReadFile(path.Join("layouts/defaults", entry.Name()))
		if err != nil {
			return fmt.Errorf("service: reading embedded default layout %q: %w", entry.Name(), err)
		}

		var layout domain.Layout
		if err := store.DecodeFile(defaultLayoutExtension, data, &layout); err != nil {
			return fmt.Errorf("service: parsing embedded default layout %q: %w", entry.Name(), err)
		}

		file := strings.TrimSuffix(entry.Name(), defaultLayoutExtension)
		// T returns the key itself when no translation exists, the embedded English name then stays
		key := "layout." + file
		if translated := translator.T(locale, key, nil); translated != key {
			layout.Name = translated
		}
		localizeLayout(&layout, file, templates)
		layouts = append(layouts, layout)
	}

	if err := s.store.Seed(ctx, layouts); err != nil {
		return fmt.Errorf("service: seeding default layouts: %w", err)
	}

	return nil
}

// defaultTemplates returns the texts of the built-in layouts in locale, keyed by the file name of the layout
// and the ID of the element, and their decimal separator, or those in English for a locale without them.
// They are not part of the locales of the i18n package, which would read their placeholders as its own.
func defaultTemplates(locale string) (map[string]string, error) {
	data, err := defaultLayoutsFS.ReadFile(path.Join("layouts/texts", locale+".json"))
	if errors.Is(err, fs.ErrNotExist) {
		data, err = defaultLayoutsFS.ReadFile(path.Join("layouts/texts", i18n.DefaultLocale+".json"))
	}
	if err != nil {
		return nil, fmt.Errorf("service: reading the texts of the default layouts: %w", err)
	}

	var templates map[string]string
	if err := json.Unmarshal(data, &templates); err != nil {
		return nil, fmt.Errorf("service: parsing the texts of the default layouts: %w", err)
	}
	return templates, nil
}

// localizeLayout gives a built-in layout the decimal separator and the texts of templates.
func localizeLayout(layout *domain.Layout, file string, templates map[string]string) {
	if separator, ok := templates["format.decimalSeparator"]; ok {
		layout.Format.DecimalSeparator = domain.LayoutDecimalSeparator(separator)
	}
	for i := range layout.Lanes {
		lane := &layout.Lanes[i].Lane
		if badge, ok := templates[file+"."+layout.Lanes[i].ID]; ok {
			lane.RecordBadge = badge
		}
	}
	localizeElements(layout.Elements, file, templates)
}

// localizeElements does the work of localizeLayout for a list of elements and their groups.
func localizeElements(elements []domain.LayoutElement, file string, templates map[string]string) {
	for i := range elements {
		element := &elements[i]
		template, translated := templates[file+"."+element.ID]
		switch element.Kind {
		case domain.LayoutElementText:
			if translated {
				element.Text.Template = template
			}
		case domain.LayoutElementStartList:
			if translated {
				element.StartList.RecordBadge = template
			}
		case domain.LayoutElementGroup:
			localizeElements(element.Group.Children, file, templates)
		case domain.LayoutElementSplits, domain.LayoutElementHeading, domain.LayoutElementLaneRow, domain.LayoutElementImage, domain.LayoutElementLane:
			// Splits, a heading, a lane row, and an image have no text, and a lane is no element of this list
		}
	}
}

// validate checks the rules of a layout that span more than one field: the IDs are unique,
// the lanes number themselves from 1 without gaps, groups nest at most maxGroupDepth deep,
// boxes stay on the image, groups do not turn, and images name existing files.
// A font may be missing, the overlay then shows the default font of the browser.
func (s *LayoutService) validate(ctx context.Context, layout domain.Layout) error {
	v := layoutValidator{
		ids:    map[string]struct{}{},
		fields: apperr.FieldErrors{},
		assets: map[string][]string{},
	}

	numbers := map[int]string{}
	for i, lane := range layout.Lanes {
		field := fmt.Sprintf("lanes[%d]", i)
		v.id(field, lane.ID)
		if _, taken := numbers[lane.Lane.Number]; taken {
			v.fail(field+".lane.number", "unique")
		}
		numbers[lane.Lane.Number] = field + ".lane.number"
	}
	// Unique numbers from 1 run without a gap exactly when none exceeds their count
	for number, field := range numbers {
		if number > len(numbers) {
			v.fail(field, "lane_number_gap")
		}
	}

	v.elements("elements", layout.Elements)

	if err := v.references(ctx, v.assets, func(ctx context.Context, name string) (bool, error) {
		exists, err := s.assets.Exists(ctx, name)
		if errors.Is(err, store.ErrInvalidName) {
			return false, nil
		}
		return exists, err
	}); err != nil {
		return err
	}

	if len(v.fields) > 0 {
		return &apperr.ValidationError{
			Fields: v.fields,
		}
	}
	return nil
}

// layoutValidator collects the violations of the rules of a layout.
type layoutValidator struct {
	ids    map[string]struct{}
	fields apperr.FieldErrors
	// assets maps every referenced image to the fields that name it.
	assets  map[string][]string
	inGroup int
}

// elements checks a list of elements and their groups.
func (v *layoutValidator) elements(field string, elements []domain.LayoutElement) {
	for i, element := range elements {
		elementField := fmt.Sprintf("%s[%d]", field, i)
		v.id(elementField, element.ID)

		if element.Kind == domain.LayoutElementGroup {
			// A group turns its children instead of itself
			if element.RotationDeg != 0 {
				v.fail(elementField+".rotationDeg", "not_rotatable")
			}
			if v.inGroup >= maxGroupDepth {
				v.fail(elementField+".group", "max_depth")
				continue
			}
			v.inGroup++
			v.elements(elementField+".group.children", element.Group.Children)
			v.inGroup--
			continue
		}

		if element.X+element.W > 1+boxTolerance {
			v.fail(elementField+".w", "on_image")
		}
		if element.Y+element.H > 1+boxTolerance {
			v.fail(elementField+".h", "on_image")
		}
		if element.Kind == domain.LayoutElementImage {
			v.assets[element.Image.Asset] = append(v.assets[element.Image.Asset], elementField+".image.asset")
		}
	}
}

// id records the ID of an element, and a violation if another element has it.
func (v *layoutValidator) id(field, id string) {
	if _, taken := v.ids[id]; taken {
		v.fail(field+".id", "unique")
	}
	v.ids[id] = struct{}{}
}

// references records a violation at every field that names a file exists does not find.
func (v *layoutValidator) references(ctx context.Context, files map[string][]string, exists func(context.Context, string) (bool, error)) error {
	for name, fields := range files {
		found, err := exists(ctx, name)
		if err != nil {
			return fmt.Errorf("service: checking file %q of a layout: %w", name, err)
		}
		if found {
			continue
		}
		for _, field := range fields {
			v.fail(field, "exists")
		}
	}
	return nil
}

// fail records a violation of a field.
func (v *layoutValidator) fail(field, tag string) {
	v.fields[field] = append(v.fields[field], apperr.FieldError{
		Tag: tag,
	})
}
