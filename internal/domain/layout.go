package domain

// LayoutElementKind names what a LayoutElement shows.
type LayoutElementKind string

const (
	// LayoutElementLane shows the live data of one lane of the heat in perspective.
	LayoutElementLane LayoutElementKind = "lane"
)

// TextAnchor aligns the text of a lane.
type TextAnchor string

const (
	TextAnchorLeft  TextAnchor = "left"
	TextAnchorRight TextAnchor = "right"
)

// Point represents a position in the output image of an overlay as a fraction of its width and height,
// from 0 at the top left to 1 at the bottom right, so a layout fits every resolution of its aspect ratio.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// LayoutElement is one object of a layout. A lane is a quad of four free corners,
// so it follows the perspective of the camera. Exactly the field of its kind is set.
// Locked only keeps the element in place in the editor and has no effect on the overlay.
type LayoutElement struct {
	ID     string            `json:"id"`
	Kind   LayoutElementKind `json:"kind"`
	Name   string            `json:"name,omitempty"`
	Locked bool              `json:"locked"`
	TL     Point             `json:"tl"`
	TR     Point             `json:"tr"`
	BR     Point             `json:"br"`
	BL     Point             `json:"bl"`
	Lane   *LayoutLane       `json:"lane,omitempty"`
}

// LayoutLane shows one lane of the heat. Number counts the lanes of a layout from 1 without gaps,
// and the overlay maps it onto the lanes of the pool from the first lane of the heat on.
type LayoutLane struct {
	Number int `json:"number"`
	// TextSize is the height of the text in percent of the height of the lane.
	TextSize   int        `json:"textSize"`
	TextAnchor TextAnchor `json:"textAnchor"`
}

// LayoutFrame is the reference resolution of the output image. It sets the aspect ratio the editor draws
// the layout in and the pixels it shows, while the elements are stored as fractions.
type LayoutFrame struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

// Layout describes what an overlay shows on the camera image and where.
// It carries JSON tags because the layout store persists it as JSON.
type Layout struct {
	Name        string          `json:"name"`
	Description *string         `json:"description"`
	Frame       LayoutFrame     `json:"frame"`
	Elements    []LayoutElement `json:"elements"`
}
