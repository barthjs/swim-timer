package api_test

import (
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/brianvoe/gofakeit/v7"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/barthjs/swim-timer/internal/api"
)

func TestLayoutAccess(t *testing.T) {
	t.Parallel()

	testAccess(t, []accessRoute{
		{
			method: http.MethodGet,
			path:   "/api/layouts",
			statuses: map[*clientKind]int{
				clientGuest: http.StatusOK,
				clientAdmin: http.StatusOK,
			},
		},
		{
			method: http.MethodGet,
			path:   "/api/layouts/{name}",
			arrange: func(h *harness) (string, any) {
				layout := newLayoutSaveRequest(h.Faker)
				h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()
				return layoutPath(layout.Name), nil
			},
			statuses: map[*clientKind]int{
				clientGuest: http.StatusOK,
				clientAdmin: http.StatusOK,
			},
		},
		{
			method: http.MethodPut,
			path:   "/api/layouts/{name}",
			arrange: func(h *harness) (string, any) {
				layout := newLayoutSaveRequest(h.Faker)
				return layoutPath(layout.Name), layout
			},
			statuses: map[*clientKind]int{
				clientGuest: http.StatusUnauthorized,
				clientAdmin: http.StatusOK,
			},
		},
		{
			method: http.MethodDelete,
			path:   "/api/layouts/{name}",
			arrange: func(h *harness) (string, any) {
				layout := newLayoutSaveRequest(h.Faker)
				h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()
				return layoutPath(layout.Name), nil
			},
			statuses: map[*clientKind]int{
				clientGuest: http.StatusUnauthorized,
				clientAdmin: http.StatusNoContent,
			},
		},
	})
}

func TestLayoutListHandler(t *testing.T) {
	t.Parallel()

	t.Run("returns the layouts", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		admin := h.asAdmin()
		names := make([]string, 0, 3)
		for range 3 {
			layout := newLayoutSaveRequest(h.Faker)
			admin.PUT(layoutPath(layout.Name), layout).AssertOK()
			names = append(names, layout.Name)
		}

		listed := h.Client.GET("/api/layouts").AssertOK().Decode[[]string]()

		slices.Sort(names)
		slices.Sort(listed)
		assert.Equal(t, names, listed)
	})

	t.Run("returns an empty list without layouts", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)

		response := h.Client.GET("/api/layouts")

		response.AssertOK().AssertJSON([]string{})
	})
}

func TestLayoutGetHandler(t *testing.T) {
	t.Parallel()

	t.Run("returns the layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker)
		h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()

		response := h.Client.GET(layoutPath(layout.Name))

		response.AssertOK().AssertJSON(layout)
	})

	t.Run("returns not found for an unknown layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)

		response := h.Client.GET(layoutPath(layoutName(h.Faker)))

		response.AssertNotFound().AssertJSONPath("code", "not_found")
	})

	t.Run("returns not found for a malformed name", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)

		response := h.Client.GET(layoutPath(".."))

		response.AssertNotFound().AssertJSONPath("code", "not_found")
	})
}

func TestLayoutSaveHandler(t *testing.T) {
	t.Parallel()

	t.Run("stores the layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker)

		response := h.asAdmin().PUT(layoutPath(layout.Name), layout)

		response.AssertOK().AssertJSON(layout)
		exists, err := h.Storage.Exists(t.Context(), "layouts/"+layout.Name+".json")
		require.NoError(t, err)
		assert.True(t, exists, "the layout is stored as a file")
		h.Client.GET(layoutPath(layout.Name)).AssertJSON(layout)
	})

	t.Run("replaces the layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		admin := h.asAdmin()
		layout := newLayoutSaveRequest(h.Faker)
		admin.PUT(layoutPath(layout.Name), layout).AssertOK()
		replaced := newLayoutSaveRequest(h.Faker, func(p *api.LayoutSaveRequest) { p.Name = layout.Name })

		admin.PUT(layoutPath(layout.Name), replaced).AssertOK()

		h.Client.GET(layoutPath(layout.Name)).AssertJSON(replaced)
		h.Client.GET("/api/layouts").AssertJSONCount("", 1)
	})

	t.Run("stores the longest name of wide characters", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		// Characters of 4 bytes each give the longest file name the name limit allows
		name := make([]rune, 60)
		for i := range name {
			name[i] = rune(h.Faker.IntRange(0x1F600, 0x1F64F))
		}
		layout := newLayoutSaveRequest(h.Faker, func(p *api.LayoutSaveRequest) { p.Name = string(name) })

		h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()

		h.Client.GET(layoutPath(layout.Name)).AssertOK().AssertJSON(layout)
	})

	t.Run("rejects invalid input", func(t *testing.T) {
		t.Parallel()

		tests := []struct {
			name   string
			change func(*api.LayoutSaveRequest, *gofakeit.Faker)
			field  string
			tag    string
		}{
			{
				name:   "missing name",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name = "" },
				field:  "name",
				tag:    "required",
			},
			{
				name:   "missing text size",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Lane.TextSize = 0 },
				field:  "elements[0].lane.textSize",
				tag:    "required",
			},
			{
				name:   "text larger than the lane",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Lane.TextSize = 101 },
				field:  "elements[0].lane.textSize",
				tag:    "max",
			},
			{
				name:   "unknown text anchor",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Lane.TextAnchor = "middle" },
				field:  "elements[0].lane.textAnchor",
				tag:    "oneof",
			},
			{
				name:   "empty description",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { empty := ""; r.Description = &empty },
				field:  "description",
				tag:    "min",
			},
			{
				name:   "missing elements",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements = nil },
				field:  "elements",
				tag:    "required",
			},
			{
				name: "more lanes than a timing device reports",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					for len(r.Elements) <= 10 {
						extra := r.Elements[0]
						extra.ID = f.LetterN(16)
						r.Elements = append(r.Elements, extra)
					}
				},
				field: "elements",
				tag:   "max",
			},
			{
				name:   "unknown kind",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Kind = "timer" },
				field:  "elements[0].kind",
				tag:    "oneof",
			},
			{
				name:   "lane without its data",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Lane = nil },
				field:  "elements[0].lane",
				tag:    "required_if",
			},
			{
				name:   "coordinate outside the canvas",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].TL.X = 1.5 },
				field:  "elements[0].tl.x",
				tag:    "max",
			},
			{
				name:   "name too long",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name = strings.Repeat(r.Name[:1], 61) },
				field:  "name",
				tag:    "max",
			},
			{
				name:   "lane number zero",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Lane.Number = 0 },
				field:  "elements[0].lane.number",
				tag:    "required",
			},
			{
				name:   "missing frame width",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Frame.Width = 0 },
				field:  "frame.width",
				tag:    "required",
			},
			{
				name:   "blank name",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name = " " },
				field:  "name",
				tag:    "invalid",
			},
			{
				name:   "name outside the folder",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name = ".." },
				field:  "name",
				tag:    "invalid",
			},
			{
				name:   "name a file system refuses",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name += ":" },
				field:  "name",
				tag:    "invalid",
			},
			{
				name:   "repeated ID",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[1].ID = r.Elements[0].ID },
				field:  "elements[1].id",
				tag:    "unique",
			},
			{
				name:   "repeated lane number",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[1].Lane.Number = 1 },
				field:  "elements[1].lane.number",
				tag:    "unique",
			},
			{
				name: "gap in the lane numbers",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) {
					r.Elements = r.Elements[:2]
					r.Elements[1].Lane.Number = 3
				},
				field: "elements[1].lane.number",
				tag:   "lane_number_gap",
			},
		}

		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				t.Parallel()
				h := newHarness(t)
				request := newLayoutSaveRequest(h.Faker)
				name := request.Name
				tt.change(&request, h.Faker)
				// The path carries the changed name, so the name check of the store sees it.
				// An empty name has no route and keeps the original one.
				if request.Name != "" {
					name = request.Name
				}

				response := h.asAdmin().PUT(layoutPath(name), request)

				assertFieldError(t, response, tt.field, tt.tag)
				h.Client.GET("/api/layouts").AssertJSONCount("", 0)
			})
		}
	})

	t.Run("rejects a name other than the path", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker)
		pathName := layoutName(h.Faker)

		response := h.asAdmin().PUT(layoutPath(pathName), layout)

		assertFieldError(t, response, "name", "invalid")
		h.Client.GET(layoutPath(pathName)).AssertNotFound()
		h.Client.GET(layoutPath(layout.Name)).AssertNotFound()
	})

	t.Run("stores nothing for a guest", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker)

		h.Client.PUT(layoutPath(layout.Name), layout).AssertUnauthorized()

		h.Client.GET(layoutPath(layout.Name)).AssertNotFound()
	})
}

func TestLayoutDeleteHandler(t *testing.T) {
	t.Parallel()

	t.Run("removes the layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		admin := h.asAdmin()
		layout := newLayoutSaveRequest(h.Faker)
		admin.PUT(layoutPath(layout.Name), layout).AssertOK()

		admin.DELETE(layoutPath(layout.Name)).AssertNoContent()

		h.Client.GET(layoutPath(layout.Name)).AssertNotFound()
		exists, err := h.Storage.Exists(t.Context(), "layouts/"+layout.Name+".json")
		require.NoError(t, err)
		assert.False(t, exists)
	})

	t.Run("returns not found for an unknown layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)

		response := h.asAdmin().DELETE(layoutPath(layoutName(h.Faker)))

		response.AssertNotFound()
	})

	t.Run("returns not found for a malformed name", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		admin := h.asAdmin()
		layout := newLayoutSaveRequest(h.Faker)
		admin.PUT(layoutPath(layout.Name), layout).AssertOK()

		response := admin.DELETE(layoutPath(".."))

		response.AssertNotFound().AssertJSONPath("code", "not_found")
		h.Client.GET("/api/layouts").AssertJSON([]string{layout.Name})
	})

	t.Run("keeps the layout for a guest", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker)
		h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()

		h.Client.DELETE(layoutPath(layout.Name)).AssertUnauthorized()

		h.Client.GET(layoutPath(layout.Name)).AssertOK()
	})
}
