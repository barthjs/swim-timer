package api

import (
	"net/http"
	"regexp"

	"github.com/go-playground/validator/v10"

	"github.com/barthjs/swim-timer/internal/domain"
)

// layoutListHandler lists every stored layout.
//
//	@Summary		List layouts
//	@Description	Lists every stored overlay layout with its reference resolution.
//	@Tags			layouts
//	@Produce		json
//	@Success		200	{array}		LayoutResponse
//	@Failure		500	{object}	ErrorResponse
//	@Router			/layouts [get]
func (a *API) layoutListHandler(w http.ResponseWriter, r *http.Request) {
	layouts, err := a.layoutService.List(r.Context())
	if err != nil {
		a.respondError(w, r, err)
		return
	}

	response := make([]LayoutResponse, 0, len(layouts))
	for _, l := range layouts {
		response = append(response, toLayoutResponse(l))
	}

	a.writeJSON(w, r, http.StatusOK, response, nil)
}

type LayoutResponse struct {
	Name        string              `json:"name"`
	Description *string             `json:"description"`
	Frame       LayoutFrameResponse `json:"frame"`
}

type LayoutFrameResponse struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

// toLayoutResponse maps a layout to its summary response.
func toLayoutResponse(l domain.Layout) LayoutResponse {
	return LayoutResponse{
		Name:        l.Name,
		Description: l.Description,
		Frame: LayoutFrameResponse{
			Width:  l.Frame.Width,
			Height: l.Frame.Height,
		},
	}
}

// layoutGetHandler returns a single layout with its lanes and elements.
//
//	@Summary		Get layout
//	@Description	Returns the overlay layout with the given name, with its lanes and elements.
//	@Tags			layouts
//	@Produce		json
//	@Param			name	path		string	true	"Layout name"
//	@Success		200		{object}	LayoutDetailResponse
//	@Failure		404		{object}	ErrorResponse
//	@Failure		500		{object}	ErrorResponse
//	@Router			/layouts/{name} [get]
func (a *API) layoutGetHandler(w http.ResponseWriter, r *http.Request) {
	layout, err := a.layoutService.Get(r.Context(), pathParam(r, "name"))
	if err != nil {
		a.respondError(w, r, err)
		return
	}

	a.writeJSON(w, r, http.StatusOK, toLayoutDetailResponse(*layout), nil)
}

type LayoutDetailResponse struct {
	Name        string                   `json:"name"`
	Description *string                  `json:"description"`
	Frame       LayoutFrameResponse      `json:"frame"`
	Background  LayoutBackgroundResponse `json:"background"`
	Palette     LayoutPaletteResponse    `json:"palette"`
	Format      LayoutFormatResponse     `json:"format"`
	// Lanes are drawn below the elements, in the order of their numbers.
	Lanes []LayoutLaneElementResponse `json:"lanes"`
	// Elements are in stacking order, the last one on top.
	Elements []LayoutElementResponse `json:"elements"`
}

type LayoutBackgroundResponse struct {
	Enabled bool    `json:"enabled"`
	Color   string  `json:"color"`
	Opacity float64 `json:"opacity"`
}

type LayoutPaletteResponse struct {
	Primary string `json:"primary"`
	Accent  string `json:"accent"`
	Text    string `json:"text"`
	Ink     string `json:"ink"`
	Surface string `json:"surface"`
	Row     string `json:"row"`
}

type LayoutFormatResponse struct {
	Minutes          string `json:"minutes" enums:"auto,always"`
	Decimals         int    `json:"decimals"`
	DecimalSeparator string `json:"decimalSeparator" enums:"point,comma"`
	Name             string `json:"name" enums:"full,short,lastFirst"`
}

type LayoutVisibilityResponse struct {
	Show      string `json:"show" enums:"always,heat,beforeStart,running,notRunning,finished,official,record,recordNew,recordEqualled"`
	Animation string `json:"animation" enums:"none,fade,slideLeft,slideRight,slideUp,slideDown,fold"`
}

type LayoutStyleResponse struct {
	Font string `json:"font"`
	// TextSize is the height of the text in percent of the height of a row.
	TextSize int    `json:"textSize"`
	TextCase string `json:"textCase" enums:"none,upper,lower"`
	// Colors overrides the palette of the layout, an empty role takes its color from there.
	Colors LayoutPaletteResponse `json:"colors"`
	// CornerRadius rounds the rows and the badges in percent of the height of a row.
	CornerRadius int `json:"cornerRadius"`
}

type LayoutLaneElementResponse struct {
	ID     string `json:"id"`
	Kind   string `json:"kind" enums:"lane"`
	Name   string `json:"name"`
	Locked bool   `json:"locked"`
	// TL, TR, BR, and BL are the corners of the lane in the output image.
	TL         LayoutPointResponse      `json:"tl"`
	TR         LayoutPointResponse      `json:"tr"`
	BR         LayoutPointResponse      `json:"br"`
	BL         LayoutPointResponse      `json:"bl"`
	Visibility LayoutVisibilityResponse `json:"visibility"`
	Lane       LayoutLaneResponse       `json:"lane"`
}

type LayoutPointResponse struct {
	// X is the horizontal position in the output image as a fraction of its width.
	X float64 `json:"x"`
	// Y is the vertical position in the output image as a fraction of its height.
	Y float64 `json:"y"`
}

type LayoutLaneResponse struct {
	// Number counts the lanes of the layout from 1, the overlay starts at the first lane of the heat.
	Number      int                 `json:"number"`
	TextAnchor  domain.TextAnchor   `json:"textAnchor" enums:"left,right"`
	Style       LayoutStyleResponse `json:"style"`
	RecordBadge string              `json:"recordBadge"`
}

type LayoutElementResponse struct {
	ID   string `json:"id"`
	Kind string `json:"kind" enums:"text,image,splits,startList,heading,laneRow,group"`
	Name string `json:"name"`
	// X, Y, W, and H place the box relative to the output image. A group has no box of its own.
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
	// RotationDeg turns the box clockwise around its center.
	RotationDeg float64 `json:"rotationDeg"`
	// Locked only keeps the element in place in the editor, the overlay ignores it.
	Locked     bool                     `json:"locked"`
	Visibility LayoutVisibilityResponse `json:"visibility"`
	Text       *LayoutTextResponse      `json:"text,omitempty"`
	Image      *LayoutImageResponse     `json:"image,omitempty"`
	Splits     *LayoutSplitsResponse    `json:"splits,omitempty"`
	StartList  *LayoutStartListResponse `json:"startList,omitempty"`
	Heading    *LayoutHeadingResponse   `json:"heading,omitempty"`
	LaneRow    *LayoutLaneRowResponse   `json:"laneRow,omitempty"`
	Group      *LayoutGroupResponse     `json:"group,omitempty"`
}

type LayoutTextResponse struct {
	Template string `json:"template"`
	Font     string `json:"font"`
	// FontSizePt is a size in points of the reference resolution, which has 96 pixels per inch.
	FontSizePt float64 `json:"fontSizePt"`
	FitToBox   bool    `json:"fitToBox"`
	Color      string  `json:"color"`
	AlignX     string  `json:"alignX" enums:"left,center,right"`
	AlignY     string  `json:"alignY" enums:"top,middle,bottom"`
	// LineHeight is the distance of two baselines as a multiple of the font size.
	LineHeight float64                  `json:"lineHeight"`
	Background LayoutBackgroundResponse `json:"background"`
	TextCase   string                   `json:"textCase" enums:"none,upper,lower"`
	// CornerRadius rounds the background in pixels of the reference resolution.
	CornerRadius float64 `json:"cornerRadius"`
	// Lane is the lane the placeholders of a lane show when the address of the overlay names none.
	Lane int `json:"lane"`
}

type LayoutImageResponse struct {
	Asset   string  `json:"asset"`
	Fit     string  `json:"fit" enums:"contain,cover"`
	Opacity float64 `json:"opacity"`
}

type LayoutSplitsResponse struct {
	Style LayoutStyleResponse `json:"style"`
	Rows  int                 `json:"rows"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap"`
	// DurationS is how many seconds a time stays.
	DurationS int `json:"durationS"`
}

type LayoutStartListResponse struct {
	Style LayoutStyleResponse `json:"style"`
	Rows  int                 `json:"rows"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap"`
	// ShowHeading draws the event and the heat above the rows, at the height of a row.
	ShowHeading   bool   `json:"showHeading"`
	ShowBirthYear bool   `json:"showBirthYear"`
	ShowClub      bool   `json:"showClub"`
	RecordBadge   string `json:"recordBadge"`
}

type LayoutHeadingResponse struct {
	Style LayoutStyleResponse `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align string `json:"align" enums:"left,center,right"`
	// Background fills the width of the line in the surface color.
	Background bool `json:"background"`
	// ShowPhase names the phase of a final after the name of the event.
	ShowPhase bool `json:"showPhase"`
}

type LayoutLaneRowResponse struct {
	Style LayoutStyleResponse `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align string `json:"align" enums:"left,center,right"`
	// Lane is the lane the row shows when the address of the overlay names none.
	Lane          int  `json:"lane"`
	ShowBirthYear bool `json:"showBirthYear"`
	ShowClub      bool `json:"showClub"`
}

type LayoutGroupResponse struct {
	Children []LayoutElementResponse `json:"children"`
}

type LayoutSaveRequest struct {
	// Name matches the name in the path and names the file, so 60 characters of up to 4 bytes
	// stay within the 255 bytes a file name may have.
	Name        string                  `json:"name" validate:"required,min=1,max=60"`
	Description *string                 `json:"description" validate:"omitempty,min=1,max=1000"`
	Frame       LayoutFrameRequest      `json:"frame"`
	Background  LayoutBackgroundRequest `json:"background"`
	Palette     LayoutPaletteRequest    `json:"palette"`
	Format      LayoutFormatRequest     `json:"format"`
	// Lanes holds at most 10 lanes, as many as a timing device reports.
	Lanes []LayoutLaneElementRequest `json:"lanes" validate:"max=10,dive"`
	// Elements are in stacking order, the last one on top.
	Elements []LayoutElementRequest `json:"elements" validate:"max=50,dive"`
}

type LayoutFrameRequest struct {
	Width  int `json:"width" validate:"min=1,max=100000"`
	Height int `json:"height" validate:"min=1,max=100000"`
}

type LayoutBackgroundRequest struct {
	Enabled bool    `json:"enabled"`
	Color   string  `json:"color" validate:"layoutcolor"`
	Opacity float64 `json:"opacity" validate:"gte=0,lte=1"`
}

type LayoutPaletteRequest struct {
	Primary string `json:"primary" validate:"rgbacolor"`
	Accent  string `json:"accent" validate:"rgbacolor"`
	Text    string `json:"text" validate:"rgbacolor"`
	Ink     string `json:"ink" validate:"rgbacolor"`
	Surface string `json:"surface" validate:"rgbacolor"`
	Row     string `json:"row" validate:"rgbacolor"`
}

type LayoutFormatRequest struct {
	Minutes          string `json:"minutes" validate:"oneof=auto always" enums:"auto,always"`
	Decimals         int    `json:"decimals" validate:"min=1,max=2"`
	DecimalSeparator string `json:"decimalSeparator" validate:"oneof=point comma" enums:"point,comma"`
	Name             string `json:"name" validate:"oneof=full short lastFirst" enums:"full,short,lastFirst"`
}

type LayoutVisibilityRequest struct {
	Show      string `json:"show" validate:"oneof=always heat beforeStart running notRunning finished official record recordNew recordEqualled" enums:"always,heat,beforeStart,running,notRunning,finished,official,record,recordNew,recordEqualled"`
	Animation string `json:"animation" validate:"oneof=none fade slideLeft slideRight slideUp slideDown fold" enums:"none,fade,slideLeft,slideRight,slideUp,slideDown,fold"`
}

type LayoutStyleRequest struct {
	// Font names a font of the font list. A missing font, also an empty name, shows the default font of the browser.
	Font string `json:"font" validate:"max=255"`
	// TextSize is the height of the text in percent of the height of a row.
	TextSize int    `json:"textSize" validate:"min=10,max=100"`
	TextCase string `json:"textCase" validate:"oneof=none upper lower" enums:"none,upper,lower"`
	// Colors overrides the palette of the layout, an empty role takes its color from there.
	Colors LayoutColorsRequest `json:"colors"`
	// CornerRadius rounds the rows and the badges in percent of the height of a row.
	CornerRadius int `json:"cornerRadius" validate:"min=0,max=50"`
}

type LayoutColorsRequest struct {
	Primary string `json:"primary" validate:"omitempty,layoutcolor"`
	Accent  string `json:"accent" validate:"omitempty,layoutcolor"`
	Text    string `json:"text" validate:"omitempty,layoutcolor"`
	Ink     string `json:"ink" validate:"omitempty,layoutcolor"`
	Surface string `json:"surface" validate:"omitempty,layoutcolor"`
	Row     string `json:"row" validate:"omitempty,layoutcolor"`
}

type LayoutLaneElementRequest struct {
	ID     string `json:"id" validate:"required,elementid"`
	Kind   string `json:"kind" validate:"required,oneof=lane" enums:"lane"`
	Name   string `json:"name" validate:"max=60"`
	Locked bool   `json:"locked"`
	// TL, TR, BR, and BL are the corners of the lane in the output image.
	TL         LayoutPointRequest      `json:"tl"`
	TR         LayoutPointRequest      `json:"tr"`
	BR         LayoutPointRequest      `json:"br"`
	BL         LayoutPointRequest      `json:"bl"`
	Visibility LayoutVisibilityRequest `json:"visibility"`
	Lane       LayoutLaneRequest       `json:"lane"`
}

type LayoutPointRequest struct {
	// X is the horizontal position in the output image as a fraction of its width.
	X float64 `json:"x" validate:"min=0,max=1"`
	// Y is the vertical position in the output image as a fraction of its height.
	Y float64 `json:"y" validate:"min=0,max=1"`
}

type LayoutLaneRequest struct {
	// Number counts the lanes of the layout from 1 without gaps.
	Number      int                `json:"number" validate:"min=1,max=10"`
	TextAnchor  domain.TextAnchor  `json:"textAnchor" validate:"oneof=left right" enums:"left,right"`
	Style       LayoutStyleRequest `json:"style"`
	RecordBadge string             `json:"recordBadge" validate:"max=60"`
}

type LayoutElementRequest struct {
	ID   string `json:"id" validate:"required,elementid"`
	Kind string `json:"kind" validate:"required,oneof=text image splits startList heading laneRow group" enums:"text,image,splits,startList,heading,laneRow,group"`
	Name string `json:"name" validate:"max=60"`
	// X, Y, W, and H place the box relative to the output image, which it may not leave. A group has no box of its own.
	X float64 `json:"x" validate:"gte=0,lte=1"`
	Y float64 `json:"y" validate:"gte=0,lte=1"`
	W float64 `json:"w" validate:"required_unless=Kind group,gte=0,lte=1"`
	H float64 `json:"h" validate:"required_unless=Kind group,gte=0,lte=1"`
	// RotationDeg turns the box clockwise around its center, a group does not turn.
	RotationDeg float64 `json:"rotationDeg" validate:"gte=-180,lte=180"`
	// Locked only keeps the element in place in the editor, the overlay ignores it.
	Locked     bool                    `json:"locked"`
	Visibility LayoutVisibilityRequest `json:"visibility"`
	Text       *LayoutTextRequest      `json:"text" validate:"required_if=Kind text,excluded_unless=Kind text"`
	Image      *LayoutImageRequest     `json:"image" validate:"required_if=Kind image,excluded_unless=Kind image"`
	Splits     *LayoutSplitsRequest    `json:"splits" validate:"required_if=Kind splits,excluded_unless=Kind splits"`
	StartList  *LayoutStartListRequest `json:"startList" validate:"required_if=Kind startList,excluded_unless=Kind startList"`
	Heading    *LayoutHeadingRequest   `json:"heading" validate:"required_if=Kind heading,excluded_unless=Kind heading"`
	LaneRow    *LayoutLaneRowRequest   `json:"laneRow" validate:"required_if=Kind laneRow,excluded_unless=Kind laneRow"`
	Group      *LayoutGroupRequest     `json:"group" validate:"required_if=Kind group,excluded_unless=Kind group"`
}

type LayoutTextRequest struct {
	// Template may hold the placeholders the Texts page of the reference lists.
	Template string `json:"template" validate:"max=1024"`
	// Font names a font of the font list. A missing font, also an empty name, shows the default font of the browser.
	Font string `json:"font" validate:"max=255"`
	// FontSizePt is a size in points of the reference resolution, which has 96 pixels per inch.
	FontSizePt float64 `json:"fontSizePt" validate:"gte=6,lte=1000"`
	// FitToBox shrinks the font down to 6 pt until the text fits its box.
	FitToBox bool   `json:"fitToBox"`
	Color    string `json:"color" validate:"layoutcolor"`
	AlignX   string `json:"alignX" validate:"oneof=left center right" enums:"left,center,right"`
	AlignY   string `json:"alignY" validate:"oneof=top middle bottom" enums:"top,middle,bottom"`
	// LineHeight is the distance of two baselines as a multiple of the font size.
	LineHeight float64                 `json:"lineHeight" validate:"gte=0.5,lte=3"`
	Background LayoutBackgroundRequest `json:"background"`
	TextCase   string                  `json:"textCase" validate:"oneof=none upper lower" enums:"none,upper,lower"`
	// CornerRadius rounds the background in pixels of the reference resolution.
	CornerRadius float64 `json:"cornerRadius" validate:"gte=0,lte=1000"`
	// Lane is the lane the placeholders of a lane show when the address of the overlay names none.
	Lane int `json:"lane" validate:"min=0,max=10"`
}

type LayoutImageRequest struct {
	// Asset names an image of the asset list.
	Asset   string  `json:"asset" validate:"required,max=255"`
	Fit     string  `json:"fit" validate:"oneof=contain cover" enums:"contain,cover"`
	Opacity float64 `json:"opacity" validate:"gte=0,lte=1"`
}

type LayoutSplitsRequest struct {
	Style LayoutStyleRequest `json:"style"`
	// Rows is the number of rows the box is divided into, the most times it shows at once.
	Rows int `json:"rows" validate:"min=1,max=10"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap" validate:"min=0,max=100"`
	// DurationS is how many seconds a time stays.
	DurationS int `json:"durationS" validate:"min=1,max=60"`
}

type LayoutStartListRequest struct {
	Style LayoutStyleRequest `json:"style"`
	// Rows is the number of rows the box is divided into, the most lanes it shows.
	Rows int `json:"rows" validate:"min=1,max=10"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap" validate:"min=0,max=100"`
	// ShowHeading draws the event and the heat above the rows, at the height of a row.
	ShowHeading   bool   `json:"showHeading"`
	ShowBirthYear bool   `json:"showBirthYear"`
	ShowClub      bool   `json:"showClub"`
	RecordBadge   string `json:"recordBadge" validate:"max=60"`
}

type LayoutHeadingRequest struct {
	// Style takes its text size and its corners in percent of the height of the box.
	Style LayoutStyleRequest `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align string `json:"align" validate:"oneof=left center right" enums:"left,center,right"`
	// Background fills the width of the line in the surface color.
	Background bool `json:"background"`
	// ShowPhase names the phase of a final after the name of the event.
	ShowPhase bool `json:"showPhase"`
}

type LayoutLaneRowRequest struct {
	// Style takes its text size and its corners in percent of the height of the box.
	Style LayoutStyleRequest `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align string `json:"align" validate:"oneof=left center right" enums:"left,center,right"`
	// Lane is the lane the row shows when the address of the overlay names none.
	Lane          int  `json:"lane" validate:"min=0,max=10"`
	ShowBirthYear bool `json:"showBirthYear"`
	ShowClub      bool `json:"showClub"`
}

type LayoutGroupRequest struct {
	// Children are in stacking order. Groups nest at most four deep.
	Children []LayoutElementRequest `json:"children" validate:"required,min=1,max=50,dive"`
}

// layoutSaveHandler creates or replaces a layout.
//
//	@Summary		Save layout
//	@Description	Creates or replaces the overlay layout with the given name, which has to match the name in the body (Admin only).
//	@Tags			layouts
//	@Accept			json
//	@Produce		json
//	@Param			name	path		string				true	"Layout name"
//	@Param			request	body		LayoutSaveRequest	true	"Layout"
//	@Success		200		{object}	LayoutDetailResponse
//	@Failure		400		{object}	ErrorResponse
//	@Failure		401		{object}	ErrorResponse
//	@Failure		422		{object}	ValidationErrorResponse
//	@Failure		500		{object}	ErrorResponse
//	@Security		SessionAuth
//	@Router			/layouts/{name} [put]
func (a *API) layoutSaveHandler(w http.ResponseWriter, r *http.Request) {
	req, ok := a.decodeJSON[LayoutSaveRequest](w, r)
	if !ok {
		return
	}

	layout := req.toLayout()
	if err := a.layoutService.Save(r.Context(), pathParam(r, "name"), layout); err != nil {
		a.respondError(w, r, err)
		return
	}

	a.writeJSON(w, r, http.StatusOK, toLayoutDetailResponse(layout), nil)
}

// toLayout maps the request to the layout it stores.
func (r LayoutSaveRequest) toLayout() domain.Layout {
	lanes := make([]domain.LayoutLaneElement, 0, len(r.Lanes))
	for _, lane := range r.Lanes {
		lanes = append(lanes, domain.LayoutLaneElement{
			ID:         lane.ID,
			Kind:       domain.LayoutElementKind(lane.Kind),
			Name:       lane.Name,
			Locked:     lane.Locked,
			TL:         lane.TL.toPoint(),
			TR:         lane.TR.toPoint(),
			BR:         lane.BR.toPoint(),
			BL:         lane.BL.toPoint(),
			Visibility: lane.Visibility.toVisibility(),
			Lane: domain.LayoutLane{
				Number:      lane.Lane.Number,
				TextAnchor:  lane.Lane.TextAnchor,
				Style:       lane.Lane.Style.toStyle(),
				RecordBadge: lane.Lane.RecordBadge,
			},
		})
	}

	return domain.Layout{
		Name:        r.Name,
		Description: r.Description,
		Frame: domain.LayoutFrame{
			Width:  r.Frame.Width,
			Height: r.Frame.Height,
		},
		Background: r.Background.toBackground(),
		Palette:    r.Palette.toPalette(),
		Format: domain.LayoutFormat{
			Minutes:          domain.LayoutMinutes(r.Format.Minutes),
			Decimals:         r.Format.Decimals,
			DecimalSeparator: domain.LayoutDecimalSeparator(r.Format.DecimalSeparator),
			Name:             domain.LayoutNameFormat(r.Format.Name),
		},
		Lanes:    lanes,
		Elements: toLayoutElements(r.Elements),
	}
}

// toPoint maps the request to the point of a corner.
func (r LayoutPointRequest) toPoint() domain.Point {
	return domain.Point{
		X: r.X,
		Y: r.Y,
	}
}

// toPalette maps the request to the palette of a layout.
func (r LayoutPaletteRequest) toPalette() domain.LayoutPalette {
	return domain.LayoutPalette{
		Primary: r.Primary,
		Accent:  r.Accent,
		Text:    r.Text,
		Ink:     r.Ink,
		Surface: r.Surface,
		Row:     r.Row,
	}
}

// toLayoutElements maps requested elements and their groups to the elements a layout stores.
func toLayoutElements(requests []LayoutElementRequest) []domain.LayoutElement {
	elements := make([]domain.LayoutElement, 0, len(requests))
	for _, e := range requests {
		element := domain.LayoutElement{
			ID:          e.ID,
			Kind:        domain.LayoutElementKind(e.Kind),
			Name:        e.Name,
			X:           e.X,
			Y:           e.Y,
			W:           e.W,
			H:           e.H,
			RotationDeg: e.RotationDeg,
			Locked:      e.Locked,
			Visibility:  e.Visibility.toVisibility(),
		}
		if e.Text != nil {
			element.Text = &domain.LayoutText{
				Template:     e.Text.Template,
				Font:         e.Text.Font,
				FontSizePt:   e.Text.FontSizePt,
				FitToBox:     e.Text.FitToBox,
				Color:        e.Text.Color,
				AlignX:       domain.LayoutTextAlignX(e.Text.AlignX),
				AlignY:       domain.LayoutTextAlignY(e.Text.AlignY),
				LineHeight:   e.Text.LineHeight,
				Background:   e.Text.Background.toBackground(),
				TextCase:     domain.LayoutTextCase(e.Text.TextCase),
				CornerRadius: e.Text.CornerRadius,
				Lane:         e.Text.Lane,
			}
		}
		if e.Image != nil {
			element.Image = &domain.LayoutImage{
				Asset:   e.Image.Asset,
				Fit:     domain.LayoutImageFit(e.Image.Fit),
				Opacity: e.Image.Opacity,
			}
		}
		if e.Splits != nil {
			element.Splits = &domain.LayoutSplits{
				Style:     e.Splits.Style.toStyle(),
				Rows:      e.Splits.Rows,
				Gap:       e.Splits.Gap,
				DurationS: e.Splits.DurationS,
			}
		}
		if e.StartList != nil {
			element.StartList = &domain.LayoutStartList{
				Style:         e.StartList.Style.toStyle(),
				Rows:          e.StartList.Rows,
				Gap:           e.StartList.Gap,
				ShowHeading:   e.StartList.ShowHeading,
				ShowBirthYear: e.StartList.ShowBirthYear,
				ShowClub:      e.StartList.ShowClub,
				RecordBadge:   e.StartList.RecordBadge,
			}
		}
		if e.Heading != nil {
			element.Heading = &domain.LayoutHeading{
				Style:      e.Heading.Style.toStyle(),
				Align:      domain.LayoutTextAlignX(e.Heading.Align),
				Background: e.Heading.Background,
				ShowPhase:  e.Heading.ShowPhase,
			}
		}
		if e.LaneRow != nil {
			element.LaneRow = &domain.LayoutLaneRow{
				Style:         e.LaneRow.Style.toStyle(),
				Align:         domain.LayoutTextAlignX(e.LaneRow.Align),
				Lane:          e.LaneRow.Lane,
				ShowBirthYear: e.LaneRow.ShowBirthYear,
				ShowClub:      e.LaneRow.ShowClub,
			}
		}
		if e.Group != nil {
			// A group spans its children, so a box sent along is dropped
			element.X, element.Y, element.W, element.H = 0, 0, 0, 0
			element.Group = &domain.LayoutGroup{
				Children: toLayoutElements(e.Group.Children),
			}
		}
		elements = append(elements, element)
	}
	return elements
}

// toVisibility maps the request to the visibility of an element.
func (r LayoutVisibilityRequest) toVisibility() domain.LayoutVisibility {
	return domain.LayoutVisibility{
		Show:      domain.LayoutShow(r.Show),
		Animation: domain.LayoutAnimation(r.Animation),
	}
}

// toBackground maps the request to a background.
func (r LayoutBackgroundRequest) toBackground() domain.LayoutBackground {
	return domain.LayoutBackground{
		Enabled: r.Enabled,
		Color:   r.Color,
		Opacity: r.Opacity,
	}
}

// toStyle maps the request to the style of a widget.
func (r LayoutStyleRequest) toStyle() domain.LayoutStyle {
	return domain.LayoutStyle{
		Font:         r.Font,
		TextSize:     r.TextSize,
		TextCase:     domain.LayoutTextCase(r.TextCase),
		CornerRadius: r.CornerRadius,
		Colors: domain.LayoutPalette{
			Primary: r.Colors.Primary,
			Accent:  r.Colors.Accent,
			Text:    r.Colors.Text,
			Ink:     r.Colors.Ink,
			Surface: r.Colors.Surface,
			Row:     r.Colors.Row,
		},
	}
}

// layoutDeleteHandler deletes a layout.
//
//	@Summary		Delete layout
//	@Description	Deletes the overlay layout with the given name (Admin only).
//	@Tags			layouts
//	@Param			name	path	string	true	"Layout name"
//	@Success		204
//	@Failure		401	{object}	ErrorResponse
//	@Failure		404	{object}	ErrorResponse
//	@Failure		500	{object}	ErrorResponse
//	@Security		SessionAuth
//	@Router			/layouts/{name} [delete]
func (a *API) layoutDeleteHandler(w http.ResponseWriter, r *http.Request) {
	if err := a.layoutService.Delete(r.Context(), pathParam(r, "name")); err != nil {
		a.respondError(w, r, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// toLayoutDetailResponse maps a layout to its detail response.
func toLayoutDetailResponse(l domain.Layout) LayoutDetailResponse {
	lanes := make([]LayoutLaneElementResponse, 0, len(l.Lanes))
	for _, lane := range l.Lanes {
		lanes = append(lanes, LayoutLaneElementResponse{
			ID:         lane.ID,
			Kind:       string(lane.Kind),
			Name:       lane.Name,
			Locked:     lane.Locked,
			TL:         toLayoutPointResponse(lane.TL),
			TR:         toLayoutPointResponse(lane.TR),
			BR:         toLayoutPointResponse(lane.BR),
			BL:         toLayoutPointResponse(lane.BL),
			Visibility: toLayoutVisibilityResponse(lane.Visibility),
			Lane: LayoutLaneResponse{
				Number:      lane.Lane.Number,
				TextAnchor:  lane.Lane.TextAnchor,
				Style:       toLayoutStyleResponse(lane.Lane.Style),
				RecordBadge: lane.Lane.RecordBadge,
			},
		})
	}

	return LayoutDetailResponse{
		Name:        l.Name,
		Description: l.Description,
		Frame: LayoutFrameResponse{
			Width:  l.Frame.Width,
			Height: l.Frame.Height,
		},
		Background: toLayoutBackgroundResponse(l.Background),
		Palette:    toLayoutPaletteResponse(l.Palette),
		Format: LayoutFormatResponse{
			Minutes:          string(l.Format.Minutes),
			Decimals:         l.Format.Decimals,
			DecimalSeparator: string(l.Format.DecimalSeparator),
			Name:             string(l.Format.Name),
		},
		Lanes:    lanes,
		Elements: toLayoutElementResponses(l.Elements),
	}
}

// toLayoutPointResponse maps the point of a corner to its response.
func toLayoutPointResponse(point domain.Point) LayoutPointResponse {
	return LayoutPointResponse{
		X: point.X,
		Y: point.Y,
	}
}

// toLayoutElementResponses maps elements and their groups to their responses.
func toLayoutElementResponses(elements []domain.LayoutElement) []LayoutElementResponse {
	responses := make([]LayoutElementResponse, 0, len(elements))
	for _, e := range elements {
		response := LayoutElementResponse{
			ID:          e.ID,
			Kind:        string(e.Kind),
			Name:        e.Name,
			X:           e.X,
			Y:           e.Y,
			W:           e.W,
			H:           e.H,
			RotationDeg: e.RotationDeg,
			Locked:      e.Locked,
			Visibility:  toLayoutVisibilityResponse(e.Visibility),
		}
		if e.Text != nil {
			response.Text = &LayoutTextResponse{
				Template:     e.Text.Template,
				Font:         e.Text.Font,
				FontSizePt:   e.Text.FontSizePt,
				FitToBox:     e.Text.FitToBox,
				Color:        e.Text.Color,
				AlignX:       string(e.Text.AlignX),
				AlignY:       string(e.Text.AlignY),
				LineHeight:   e.Text.LineHeight,
				Background:   toLayoutBackgroundResponse(e.Text.Background),
				TextCase:     string(e.Text.TextCase),
				CornerRadius: e.Text.CornerRadius,
				Lane:         e.Text.Lane,
			}
		}
		if e.Image != nil {
			response.Image = &LayoutImageResponse{
				Asset:   e.Image.Asset,
				Fit:     string(e.Image.Fit),
				Opacity: e.Image.Opacity,
			}
		}
		if e.Splits != nil {
			response.Splits = &LayoutSplitsResponse{
				Style:     toLayoutStyleResponse(e.Splits.Style),
				Rows:      e.Splits.Rows,
				Gap:       e.Splits.Gap,
				DurationS: e.Splits.DurationS,
			}
		}
		if e.StartList != nil {
			response.StartList = &LayoutStartListResponse{
				Style:         toLayoutStyleResponse(e.StartList.Style),
				Rows:          e.StartList.Rows,
				Gap:           e.StartList.Gap,
				ShowHeading:   e.StartList.ShowHeading,
				ShowBirthYear: e.StartList.ShowBirthYear,
				ShowClub:      e.StartList.ShowClub,
				RecordBadge:   e.StartList.RecordBadge,
			}
		}
		if e.Heading != nil {
			response.Heading = &LayoutHeadingResponse{
				Style:      toLayoutStyleResponse(e.Heading.Style),
				Align:      string(e.Heading.Align),
				Background: e.Heading.Background,
				ShowPhase:  e.Heading.ShowPhase,
			}
		}
		if e.LaneRow != nil {
			response.LaneRow = &LayoutLaneRowResponse{
				Style:         toLayoutStyleResponse(e.LaneRow.Style),
				Align:         string(e.LaneRow.Align),
				Lane:          e.LaneRow.Lane,
				ShowBirthYear: e.LaneRow.ShowBirthYear,
				ShowClub:      e.LaneRow.ShowClub,
			}
		}
		if e.Group != nil {
			response.Group = &LayoutGroupResponse{
				Children: toLayoutElementResponses(e.Group.Children),
			}
		}
		responses = append(responses, response)
	}
	return responses
}

// toLayoutVisibilityResponse maps the visibility of an element to its response.
func toLayoutVisibilityResponse(visibility domain.LayoutVisibility) LayoutVisibilityResponse {
	return LayoutVisibilityResponse{
		Show:      string(visibility.Show),
		Animation: string(visibility.Animation),
	}
}

// toLayoutBackgroundResponse maps a background to its response.
func toLayoutBackgroundResponse(background domain.LayoutBackground) LayoutBackgroundResponse {
	return LayoutBackgroundResponse{
		Enabled: background.Enabled,
		Color:   background.Color,
		Opacity: background.Opacity,
	}
}

// toLayoutStyleResponse maps the style of a widget to its response.
func toLayoutStyleResponse(style domain.LayoutStyle) LayoutStyleResponse {
	return LayoutStyleResponse{
		Font:         style.Font,
		TextSize:     style.TextSize,
		TextCase:     string(style.TextCase),
		CornerRadius: style.CornerRadius,
		Colors:       toLayoutPaletteResponse(style.Colors),
	}
}

// toLayoutPaletteResponse maps a palette to its response.
func toLayoutPaletteResponse(palette domain.LayoutPalette) LayoutPaletteResponse {
	return LayoutPaletteResponse{
		Primary: palette.Primary,
		Accent:  palette.Accent,
		Text:    palette.Text,
		Ink:     palette.Ink,
		Surface: palette.Surface,
		Row:     palette.Row,
	}
}

// init registers the rules of the layout DTOs with the validator.
func init() {
	if err := v.RegisterValidation("rgbacolor", validateRGBAColor); err != nil {
		panic(err)
	}
	if err := v.RegisterValidation("layoutcolor", validateLayoutColor); err != nil {
		panic(err)
	}
	if err := v.RegisterValidation("elementid", validateElementID); err != nil {
		panic(err)
	}
}

// rgbaColorPattern matches a color as #rrggbb or #rrggbbaa, the forms every browser of the overlays reads.
var rgbaColorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$`)

// paletteRefPattern matches a reference to a color of the palette of the layout, such as $accent.
var paletteRefPattern = regexp.MustCompile(`^\$(primary|accent|text|ink|surface|row)$`)

// validateRGBAColor reports whether the field holds a color as #rrggbb or #rrggbbaa.
func validateRGBAColor(fl validator.FieldLevel) bool {
	return rgbaColorPattern.MatchString(fl.Field().String())
}

// validateLayoutColor reports whether the field holds a color as #rrggbb or #rrggbbaa,
// or the reference to a color of the palette.
func validateLayoutColor(fl validator.FieldLevel) bool {
	value := fl.Field().String()
	return rgbaColorPattern.MatchString(value) || paletteRefPattern.MatchString(value)
}

// elementIDPattern matches the ID of a layout element, which the editor creates as random hex characters.
var elementIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,36}$`)

// validateElementID reports whether the field holds the ID of a layout element.
func validateElementID(fl validator.FieldLevel) bool {
	return elementIDPattern.MatchString(fl.Field().String())
}
