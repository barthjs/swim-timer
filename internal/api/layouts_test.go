package api_test

import (
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/brianvoe/gofakeit/v7"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/image/font/gofont/goregular"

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

	t.Run("returns the layouts sorted by name with their resolution", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		layout := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) { r.Name = "zz-" + r.Name })
		h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()

		layouts := h.Client.GET("/api/layouts").AssertOK().Decode[[]api.LayoutResponse]()

		names := make([]string, 0, len(layouts))
		for _, listed := range layouts {
			names = append(names, listed.Name)
		}
		assert.Equal(t, append(slices.Clone(defaultLayoutNames), layout.Name), names)
		assert.Equal(t, api.LayoutResponse{
			Name:        layout.Name,
			Description: layout.Description,
			Frame: api.LayoutFrameResponse{
				Width:  layout.Frame.Width,
				Height: layout.Frame.Height,
			},
		}, layouts[len(layouts)-1])
	})
}

func TestLayoutGetHandler(t *testing.T) {
	t.Parallel()

	t.Run("returns a built-in layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)

		response := h.Client.GET(layoutPath("Timer"))

		response.AssertOK().
			AssertJSONPath("name", "Timer").
			AssertJSONPath("elements.0.text.template", "{{time}}").
			AssertJSONPath("elements.0.text.font", "system:Barlow-ExtraBold")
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
		client := h.asAdmin()
		request := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) { r.Lanes[0].Locked = true })

		saved := client.PUT(layoutPath(request.Name), request).AssertOK().Decode[api.LayoutDetailResponse]()

		assert.Equal(t, request.Name, saved.Name)
		assert.Equal(t, request.Description, saved.Description)
		assert.Equal(t, request.Palette.Surface, saved.Palette.Surface)
		assert.Equal(t, request.Format.Name, saved.Format.Name)
		require.Len(t, saved.Lanes, len(request.Lanes))
		assert.True(t, saved.Lanes[0].Locked)
		assert.Equal(t, request.Lanes[0].Lane.Style.Colors.Accent, saved.Lanes[0].Lane.Style.Colors.Accent)
		assert.InDelta(t, request.Lanes[0].BR.X, saved.Lanes[0].BR.X, 1e-12)
		require.Len(t, saved.Elements, len(request.Elements))
		assert.Equal(t, request.Elements[0].Text.Template, saved.Elements[0].Text.Template)
		assert.Equal(t, request.Elements[0].Text.Color, saved.Elements[0].Text.Color)
		assert.Equal(t, request.Elements[0].Text.Lane, saved.Elements[0].Text.Lane)
		assert.Equal(t, request.Elements[1].Splits.Rows, saved.Elements[1].Splits.Rows)
		assert.Equal(t, request.Elements[1].Visibility.Show, saved.Elements[1].Visibility.Show)
		exists, err := h.Storage.Exists(t.Context(), "layouts/"+request.Name+".yaml")
		require.NoError(t, err)
		assert.True(t, exists, "the layout is stored as a file named after it")
		h.Client.GET(layoutPath(request.Name)).AssertOK().AssertJSON(saved)
		h.Client.GET("/api/layouts").AssertJSONCount("", len(defaultLayoutNames)+1)
	})

	t.Run("replaces the layout", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		client := h.asAdmin()
		layout := newLayoutSaveRequest(h.Faker)
		client.PUT(layoutPath(layout.Name), layout).AssertOK()
		replaced := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) { r.Name = layout.Name })

		saved := client.PUT(layoutPath(layout.Name), replaced).AssertOK().Decode[api.LayoutDetailResponse]()

		assert.Equal(t, replaced.Description, saved.Description)
		h.Client.GET(layoutPath(layout.Name)).AssertOK().AssertJSON(saved)
		h.Client.GET("/api/layouts").AssertJSONCount("", len(defaultLayoutNames)+1)
	})

	t.Run("keeps a copy of a system font a layout uses among the fonts, listed once", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		request := newLayoutSaveRequest(h.Faker)

		h.asAdmin().PUT(layoutPath(request.Name), request).AssertOK()

		stored, err := h.Storage.Exists(t.Context(), "fonts/GoRegular.ttf")
		require.NoError(t, err)
		assert.True(t, stored)
		h.Client.GET("/api/fonts").AssertOK().AssertJSONCount("", systemFontCount)
	})

	t.Run("stores a text whose font is missing, which shows the default font of the browser", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		font := "system:" + h.Faker.LetterN(8)
		request := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) { r.Elements[0].Text.Font = font })

		saved := h.asAdmin().PUT(layoutPath(request.Name), request).AssertOK().Decode[api.LayoutDetailResponse]()

		assert.Equal(t, font, saved.Elements[0].Text.Font)
	})

	t.Run("stores groups, images, start lists, headings, lane rows, and uploaded fonts", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		client := h.asAdmin()
		font := client.POST("/api/fonts", newUpload(h.Faker, "ttf", goregular.TTF)).AssertCreated().Decode[api.FontResponse]()
		asset := client.POST("/api/assets", newUpload(h.Faker, "png", newPNG(t, h.Faker))).AssertCreated().Decode[api.AssetResponse]()
		request := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) {
			r.Elements[0].Text.Font = font.Name
			image := newLayoutElementRequest(h.Faker, "image")
			image.Image = &api.LayoutImageRequest{
				Asset:   asset.Name,
				Fit:     "cover",
				Opacity: h.Faker.Float64Range(0, 1),
			}
			startList := newLayoutElementRequest(h.Faker, "startList")
			startList.StartList = &api.LayoutStartListRequest{
				Style:         newLayoutStyleRequest(h.Faker),
				Rows:          h.Faker.IntRange(1, 10),
				Gap:           h.Faker.IntRange(0, 100),
				ShowHeading:   h.Faker.Bool(),
				ShowBirthYear: h.Faker.Bool(),
				ShowClub:      h.Faker.Bool(),
				RecordBadge:   h.Faker.Word(),
			}
			heading := newLayoutElementRequest(h.Faker, "heading")
			heading.Heading = &api.LayoutHeadingRequest{
				Style:      newLayoutStyleRequest(h.Faker),
				Align:      h.Faker.RandomString([]string{"left", "center", "right"}),
				Background: h.Faker.Bool(),
				ShowPhase:  h.Faker.Bool(),
			}
			laneRow := newLayoutElementRequest(h.Faker, "laneRow")
			laneRow.LaneRow = &api.LayoutLaneRowRequest{
				Style:         newLayoutStyleRequest(h.Faker),
				Align:         h.Faker.RandomString([]string{"left", "center", "right"}),
				Lane:          h.Faker.IntRange(0, 10),
				ShowBirthYear: h.Faker.Bool(),
				ShowClub:      h.Faker.Bool(),
			}
			group := newLayoutElementRequest(h.Faker, "group")
			group.Group = &api.LayoutGroupRequest{
				Children: append(r.Elements, image, startList, heading, laneRow),
			}
			r.Elements = []api.LayoutElementRequest{
				group,
			}
		})

		saved := client.PUT(layoutPath(request.Name), request).AssertOK().Decode[api.LayoutDetailResponse]()

		require.Len(t, saved.Elements, 1)
		group := saved.Elements[0]
		assert.Zero(t, group.W, "a group has no box of its own")
		require.NotNil(t, group.Group)
		require.Len(t, group.Group.Children, len(request.Elements[0].Group.Children))
		assert.Equal(t, asset.Name, group.Group.Children[2].Image.Asset)
		assert.Equal(t, request.Elements[0].Group.Children[3].StartList.RecordBadge, group.Group.Children[3].StartList.RecordBadge)
		assert.Equal(t, request.Elements[0].Group.Children[4].Heading.Align, group.Group.Children[4].Heading.Align)
		assert.Equal(t, request.Elements[0].Group.Children[5].LaneRow.Lane, group.Group.Children[5].LaneRow.Lane)
		h.Client.GET(layoutPath(request.Name)).AssertOK().AssertJSON(saved)
	})

	t.Run("stores a layout without lanes and elements", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		request := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) {
			r.Lanes = nil
			r.Elements = nil
		})

		saved := h.asAdmin().PUT(layoutPath(request.Name), request).AssertOK().Decode[api.LayoutDetailResponse]()

		assert.Empty(t, saved.Lanes)
		assert.Empty(t, saved.Elements)
	})

	t.Run("stores the longest name of wide characters", func(t *testing.T) {
		t.Parallel()
		h := newHarness(t)
		// Characters of 4 bytes each give the longest file name the name limit allows
		name := make([]rune, 60)
		for i := range name {
			name[i] = rune(h.Faker.IntRange(0x1F600, 0x1F64F))
		}
		layout := newLayoutSaveRequest(h.Faker, func(r *api.LayoutSaveRequest) { r.Name = string(name) })

		h.asAdmin().PUT(layoutPath(layout.Name), layout).AssertOK()

		h.Client.GET(layoutPath(layout.Name)).AssertOK().AssertJSONPath("name", layout.Name)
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
				name:   "empty description",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { empty := ""; r.Description = &empty },
				field:  "description",
				tag:    "min",
			},
			{
				name:   "missing frame width",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Frame.Width = 0 },
				field:  "frame.width",
				tag:    "min",
			},
			{
				name:   "palette color without its hash",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) { r.Palette.Accent = f.HexColor()[1:] },
				field:  "palette.accent",
				tag:    "rgbacolor",
			},
			{
				name:   "palette color that refers to the palette",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Palette.Text = "$ink" },
				field:  "palette.text",
				tag:    "rgbacolor",
			},
			{
				name:   "reference to an unknown role",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) { r.Elements[0].Text.Color = "$" + f.LetterN(8) },
				field:  "elements[0].text.color",
				tag:    "layoutcolor",
			},
			{
				name:   "unknown decimal separator",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Format.DecimalSeparator = "," },
				field:  "format.decimalSeparator",
				tag:    "oneof",
			},
			{
				name:   "more decimals than hundredths",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Format.Decimals = 3 },
				field:  "format.decimals",
				tag:    "max",
			},
			{
				name: "more lanes than a timing device reports",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					for len(r.Lanes) <= 10 {
						extra := r.Lanes[0]
						extra.ID = f.LetterN(16)
						r.Lanes = append(r.Lanes, extra)
					}
				},
				field: "lanes",
				tag:   "max",
			},
			{
				name:   "lane number zero",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[0].Lane.Number = 0 },
				field:  "lanes[0].lane.number",
				tag:    "min",
			},
			{
				name:   "unknown text anchor",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[0].Lane.TextAnchor = "middle" },
				field:  "lanes[0].lane.textAnchor",
				tag:    "oneof",
			},
			{
				name:   "text larger than a row",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[0].Lane.Style.TextSize = 101 },
				field:  "lanes[0].lane.style.textSize",
				tag:    "max",
			},
			{
				name:   "corner outside the image",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[0].TL.X = 1.5 },
				field:  "lanes[0].tl.x",
				tag:    "max",
			},
			{
				name:   "lane of another kind",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[0].Kind = "text" },
				field:  "lanes[0].kind",
				tag:    "oneof",
			},
			{
				name:   "invalid element ID",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].ID = "a b" },
				field:  "elements[0].id",
				tag:    "elementid",
			},
			{
				name:   "unknown element kind",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Kind = "lane" },
				field:  "elements[0].kind",
				tag:    "oneof",
			},
			{
				name:   "unknown visibility",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Visibility.Show = "sometimes" },
				field:  "elements[0].visibility.show",
				tag:    "oneof",
			},
			{
				name:   "text without its data",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Text = nil },
				field:  "elements[0].text",
				tag:    "required_if",
			},
			{
				name: "text with the data of a list",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) {
					r.Elements[0].Splits = r.Elements[1].Splits
				},
				field: "elements[0].splits",
				tag:   "excluded_unless",
			},
			{
				name:   "element without a width",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].W = 0 },
				field:  "elements[0].w",
				tag:    "required_unless",
			},
			{
				name:   "fallback lane beyond the pool",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].Text.Lane = 11 },
				field:  "elements[0].text.lane",
				tag:    "max",
			},
			{
				name:   "list without rows",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[1].Splits.Rows = 0 },
				field:  "elements[1].splits.rows",
				tag:    "min",
			},
			{
				name:   "name too long",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Name = strings.Repeat(r.Name[:1], 61) },
				field:  "name",
				tag:    "max",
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
				h.Client.GET("/api/layouts").AssertJSONCount("", len(defaultLayoutNames))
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

	t.Run("rejects a layout that breaks the rules of layouts", func(t *testing.T) {
		t.Parallel()

		tests := []struct {
			name   string
			change func(*api.LayoutSaveRequest, *gofakeit.Faker)
			field  string
			tag    string
		}{
			{
				name: "box past the right edge",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					r.Elements[0].X = f.Float64Range(0.6, 1)
					r.Elements[0].W = 0.5
				},
				field: "elements[0].w",
				tag:   "on_image",
			},
			{
				name: "box past the bottom edge",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					r.Elements[0].Y = f.Float64Range(0.6, 1)
					r.Elements[0].H = 0.5
				},
				field: "elements[0].h",
				tag:   "on_image",
			},
			{
				name:   "element ID of a lane",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Elements[0].ID = r.Lanes[0].ID },
				field:  "elements[0].id",
				tag:    "unique",
			},
			{
				name:   "lane number used twice",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) { r.Lanes[1].Lane.Number = 1 },
				field:  "lanes[1].lane.number",
				tag:    "unique",
			},
			{
				name: "gap in the lane numbers",
				change: func(r *api.LayoutSaveRequest, _ *gofakeit.Faker) {
					r.Lanes = r.Lanes[:2]
					r.Lanes[1].Lane.Number = 3
				},
				field: "lanes[1].lane.number",
				tag:   "lane_number_gap",
			},
			{
				name: "turned group",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					group := newLayoutElementRequest(f, "group")
					group.RotationDeg = f.Float64Range(1, 180)
					group.Group = &api.LayoutGroupRequest{
						Children: r.Elements,
					}
					r.Elements = []api.LayoutElementRequest{
						group,
					}
				},
				field: "elements[0].rotationDeg",
				tag:   "not_rotatable",
			},
			{
				name: "unknown asset",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					image := newLayoutElementRequest(f, "image")
					image.Image = &api.LayoutImageRequest{
						Asset: f.LetterN(8) + ".png",
						Fit:   "contain",
					}
					r.Elements = append(r.Elements, image)
				},
				field: "elements[2].image.asset",
				tag:   "exists",
			},
			{
				name: "groups nested too deep",
				change: func(r *api.LayoutSaveRequest, f *gofakeit.Faker) {
					inner := r.Elements[0]
					for range 5 {
						group := newLayoutElementRequest(f, "group")
						group.Group = &api.LayoutGroupRequest{
							Children: []api.LayoutElementRequest{
								inner,
							},
						}
						inner = group
					}
					r.Elements = []api.LayoutElementRequest{
						inner,
					}
				},
				field: "elements[0].group.children[0].group.children[0].group.children[0].group.children[0].group",
				tag:   "max_depth",
			},
		}

		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				t.Parallel()
				h := newHarness(t)
				request := newLayoutSaveRequest(h.Faker)
				tt.change(&request, h.Faker)

				response := h.asAdmin().PUT(layoutPath(request.Name), request)

				assertFieldError(t, response, tt.field, tt.tag)
				h.Client.GET(layoutPath(request.Name)).AssertNotFound()
			})
		}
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
		exists, err := h.Storage.Exists(t.Context(), "layouts/"+layout.Name+".yaml")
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

		response := h.asAdmin().DELETE(layoutPath(".."))

		response.AssertNotFound().AssertJSONPath("code", "not_found")
		h.Client.GET("/api/layouts").AssertJSONCount("", len(defaultLayoutNames))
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
