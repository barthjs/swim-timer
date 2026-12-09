package api

import (
	"net/http"

	"github.com/barthjs/swim-timer/internal/domain"
)

// layoutListHandler returns the names of all layouts.
//
//	@Summary		List layouts
//	@Description	Returns the names of all overlay layouts.
//	@Tags			layouts
//	@Produce		json
//	@Success		200	{array}		string
//	@Failure		500	{object}	ErrorResponse
//	@Router			/layouts [get]
func (a *API) layoutListHandler(w http.ResponseWriter, r *http.Request) {
	names, err := a.layoutService.List(r.Context())
	if err != nil {
		a.respondError(w, r, err)
		return
	}

	a.writeJSON(w, r, http.StatusOK, names, nil)
}

// layoutGetHandler returns a single layout.
//
//	@Summary		Get layout
//	@Description	Returns the overlay layout with the given name.
//	@Tags			layouts
//	@Produce		json
//	@Param			name	path		string	true	"Layout name"
//	@Success		200		{object}	LayoutResponse
//	@Failure		404		{object}	ErrorResponse
//	@Failure		500		{object}	ErrorResponse
//	@Router			/layouts/{name} [get]
func (a *API) layoutGetHandler(w http.ResponseWriter, r *http.Request) {
	layout, err := a.layoutService.Get(r.Context(), pathParam(r, "name"))
	if err != nil {
		a.respondError(w, r, err)
		return
	}

	a.writeJSON(w, r, http.StatusOK, toLayoutResponse(*layout), nil)
}

type LayoutResponse struct {
	Name        string                  `json:"name"`
	Description *string                 `json:"description"`
	Frame       LayoutFrameResponse     `json:"frame"`
	Elements    []LayoutElementResponse `json:"elements"`
}

type LayoutFrameResponse struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

type LayoutElementResponse struct {
	ID     string              `json:"id"`
	Kind   string              `json:"kind" enums:"lane"`
	Name   string              `json:"name"`
	Locked bool                `json:"locked"`
	TL     LayoutPointResponse `json:"tl"`
	TR     LayoutPointResponse `json:"tr"`
	BR     LayoutPointResponse `json:"br"`
	BL     LayoutPointResponse `json:"bl"`
	Lane   *LayoutLaneResponse `json:"lane,omitempty"`
}

type LayoutPointResponse struct {
	// X is the horizontal position in the output image as a fraction of its width.
	X float64 `json:"x"`
	// Y is the vertical position in the output image as a fraction of its height.
	Y float64 `json:"y"`
}

type LayoutLaneResponse struct {
	// Number counts the lanes of the layout from 1, the overlay starts at the first lane of the heat.
	Number int `json:"number"`
	// TextSize is the height of the text in percent of the height of the lane.
	TextSize   int               `json:"textSize"`
	TextAnchor domain.TextAnchor `json:"textAnchor" enums:"left,right"`
}

type LayoutSaveRequest struct {
	// Name matches the name in the path and names the file, so 60 characters of up to 4 bytes
	// stay within the 255 bytes a file name may have.
	Name        string             `json:"name" validate:"required,min=1,max=60"`
	Description *string            `json:"description" validate:"omitempty,min=1,max=1000"`
	Frame       LayoutFrameRequest `json:"frame" validate:"required"`
	// Elements holds at least one and at most 10 lanes, as many as a timing device reports.
	Elements []LayoutElementRequest `json:"elements" validate:"required,min=1,max=10,dive"`
}

type LayoutFrameRequest struct {
	Width  int `json:"width" validate:"required,min=1,max=100000"`
	Height int `json:"height" validate:"required,min=1,max=100000"`
}

type LayoutElementRequest struct {
	ID     string             `json:"id" validate:"required,max=64"`
	Kind   string             `json:"kind" validate:"required,oneof=lane"`
	Name   string             `json:"name" validate:"max=60"`
	Locked bool               `json:"locked"`
	TL     LayoutPointRequest `json:"tl" validate:"required"`
	TR     LayoutPointRequest `json:"tr" validate:"required"`
	BR     LayoutPointRequest `json:"br" validate:"required"`
	BL     LayoutPointRequest `json:"bl" validate:"required"`
	// Lane is set exactly for a lane.
	Lane *LayoutLaneRequest `json:"lane" validate:"required_if=Kind lane,excluded_unless=Kind lane"`
}

type LayoutPointRequest struct {
	// X is the horizontal position in the output image as a fraction of its width.
	X float64 `json:"x" validate:"min=0,max=1"`
	// Y is the vertical position in the output image as a fraction of its height.
	Y float64 `json:"y" validate:"min=0,max=1"`
}

type LayoutLaneRequest struct {
	// Number counts the lanes of the layout from 1 without gaps.
	Number int `json:"number" validate:"required,min=1,max=10"`
	// TextSize is the height of the text in percent of the height of the lane.
	TextSize   int               `json:"textSize" validate:"required,min=10,max=100"`
	TextAnchor domain.TextAnchor `json:"textAnchor" validate:"required,oneof=left right"`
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
//	@Success		200		{object}	LayoutResponse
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

	a.writeJSON(w, r, http.StatusOK, toLayoutResponse(layout), nil)
}

// toLayoutResponse maps a layout to its response.
func toLayoutResponse(l domain.Layout) LayoutResponse {
	point := func(pt domain.Point) LayoutPointResponse {
		return LayoutPointResponse{
			X: pt.X,
			Y: pt.Y,
		}
	}

	elements := make([]LayoutElementResponse, 0, len(l.Elements))
	for _, element := range l.Elements {
		response := LayoutElementResponse{
			ID:     element.ID,
			Kind:   string(element.Kind),
			Name:   element.Name,
			Locked: element.Locked,
			TL:     point(element.TL),
			TR:     point(element.TR),
			BR:     point(element.BR),
			BL:     point(element.BL),
		}
		if element.Lane != nil {
			response.Lane = &LayoutLaneResponse{
				Number:     element.Lane.Number,
				TextSize:   element.Lane.TextSize,
				TextAnchor: element.Lane.TextAnchor,
			}
		}
		elements = append(elements, response)
	}

	return LayoutResponse{
		Name:        l.Name,
		Description: l.Description,
		Frame: LayoutFrameResponse{
			Width:  l.Frame.Width,
			Height: l.Frame.Height,
		},
		Elements: elements,
	}
}

// toLayout maps the request to a layout.
func (r LayoutSaveRequest) toLayout() domain.Layout {
	point := func(pt LayoutPointRequest) domain.Point {
		return domain.Point{
			X: pt.X,
			Y: pt.Y,
		}
	}

	elements := make([]domain.LayoutElement, 0, len(r.Elements))
	for _, element := range r.Elements {
		mapped := domain.LayoutElement{
			ID:     element.ID,
			Kind:   domain.LayoutElementKind(element.Kind),
			Name:   element.Name,
			Locked: element.Locked,
			TL:     point(element.TL),
			TR:     point(element.TR),
			BR:     point(element.BR),
			BL:     point(element.BL),
		}
		if element.Lane != nil {
			mapped.Lane = &domain.LayoutLane{
				Number:     element.Lane.Number,
				TextSize:   element.Lane.TextSize,
				TextAnchor: element.Lane.TextAnchor,
			}
		}
		elements = append(elements, mapped)
	}

	return domain.Layout{
		Name:        r.Name,
		Description: r.Description,
		Frame: domain.LayoutFrame{
			Width:  r.Frame.Width,
			Height: r.Frame.Height,
		},
		Elements: elements,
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
