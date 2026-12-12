package domain

// LayoutElementKind names what a layout element shows.
type LayoutElementKind string

const (
	// LayoutElementLane shows the live data of one lane of the heat in perspective.
	LayoutElementLane LayoutElementKind = "lane"
	// LayoutElementText shows a text with placeholders.
	LayoutElementText LayoutElementKind = "text"
	// LayoutElementImage shows a stored asset.
	LayoutElementImage LayoutElementKind = "image"
	// LayoutElementSplits lists the times of the lanes as they touch.
	LayoutElementSplits LayoutElementKind = "splits"
	// LayoutElementStartList lists the lanes of the heat, by lane until the result is official and by rank after.
	LayoutElementStartList LayoutElementKind = "startList"
	// LayoutElementHeading names the event and the heat in one line as wide as its content.
	LayoutElementHeading LayoutElementKind = "heading"
	// LayoutElementLaneRow shows the number, the swimmer, and the club of one lane in one line as wide as its content.
	LayoutElementLaneRow LayoutElementKind = "laneRow"
	// LayoutElementGroup holds other elements, which move and scale as one.
	LayoutElementGroup LayoutElementKind = "group"
)

// TextAnchor aligns the text of a lane.
type TextAnchor string

const (
	TextAnchorLeft  TextAnchor = "left"
	TextAnchorRight TextAnchor = "right"
)

// LayoutTextAlignX places the lines of a text horizontally in its box.
type LayoutTextAlignX string

const (
	LayoutTextAlignLeft   LayoutTextAlignX = "left"
	LayoutTextAlignCenter LayoutTextAlignX = "center"
	LayoutTextAlignRight  LayoutTextAlignX = "right"
)

// LayoutTextAlignY places the lines of a text vertically in its box.
type LayoutTextAlignY string

const (
	LayoutTextAlignTop    LayoutTextAlignY = "top"
	LayoutTextAlignMiddle LayoutTextAlignY = "middle"
	LayoutTextAlignBottom LayoutTextAlignY = "bottom"
)

// LayoutTextCase changes the letters of a text before it is shown.
type LayoutTextCase string

const (
	LayoutTextCaseNone  LayoutTextCase = "none"
	LayoutTextCaseUpper LayoutTextCase = "upper"
	LayoutTextCaseLower LayoutTextCase = "lower"
)

// LayoutImageFit says how an image fills its box.
type LayoutImageFit string

const (
	// LayoutImageContain shows the whole image and leaves the rest of the box empty.
	LayoutImageContain LayoutImageFit = "contain"
	// LayoutImageCover fills the box and crops the image from its center.
	LayoutImageCover LayoutImageFit = "cover"
)

// LayoutShow names the state of the live heat in which an element appears.
// The rules are described on the Layouts page of the reference.
type LayoutShow string

const (
	LayoutShowAlways         LayoutShow = "always"
	LayoutShowHeat           LayoutShow = "heat"
	LayoutShowBeforeStart    LayoutShow = "beforeStart"
	LayoutShowRunning        LayoutShow = "running"
	LayoutShowNotRunning     LayoutShow = "notRunning"
	LayoutShowFinished       LayoutShow = "finished"
	LayoutShowOfficial       LayoutShow = "official"
	LayoutShowRecord         LayoutShow = "record"
	LayoutShowRecordNew      LayoutShow = "recordNew"
	LayoutShowRecordEqualled LayoutShow = "recordEqualled"
)

// LayoutAnimation names how an element appears and disappears.
type LayoutAnimation string

const (
	LayoutAnimationNone       LayoutAnimation = "none"
	LayoutAnimationFade       LayoutAnimation = "fade"
	LayoutAnimationSlideLeft  LayoutAnimation = "slideLeft"
	LayoutAnimationSlideRight LayoutAnimation = "slideRight"
	LayoutAnimationSlideUp    LayoutAnimation = "slideUp"
	LayoutAnimationSlideDown  LayoutAnimation = "slideDown"
	LayoutAnimationFold       LayoutAnimation = "fold"
)

// LayoutMinutes says whether a time below one minute shows its minutes.
type LayoutMinutes string

const (
	LayoutMinutesAuto   LayoutMinutes = "auto"
	LayoutMinutesAlways LayoutMinutes = "always"
)

// LayoutDecimalSeparator names the character between the seconds and their fraction.
type LayoutDecimalSeparator string

const (
	LayoutDecimalPoint LayoutDecimalSeparator = "point"
	LayoutDecimalComma LayoutDecimalSeparator = "comma"
)

// LayoutNameFormat says how the name of a competitor is written.
type LayoutNameFormat string

const (
	// LayoutNameFull writes the first name before the last name.
	LayoutNameFull LayoutNameFormat = "full"
	// LayoutNameShort writes the initial of the first name before the last name.
	LayoutNameShort LayoutNameFormat = "short"
	// LayoutNameLastFirst writes the last name, a comma, and the first name.
	LayoutNameLastFirst LayoutNameFormat = "lastFirst"
)

// Point represents a position in the output image of an overlay as a fraction of its width and height,
// from 0 at the top left to 1 at the bottom right, so a layout fits every resolution of its aspect ratio.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// LayoutFrame is the reference resolution of the output image. It sets the aspect ratio the editor draws
// the layout in and the pixels it shows, while the elements are stored as fractions.
type LayoutFrame struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

// LayoutBackground fills a box, or the whole output image, with a color.
type LayoutBackground struct {
	Enabled bool    `json:"enabled"`
	Color   string  `json:"color"`
	Opacity float64 `json:"opacity"`
}

// LayoutPalette holds the colors the elements of a layout refer to by their role.
// A color is #rrggbb or #rrggbbaa. In the colors of a widget, an empty role takes the color of the layout.
type LayoutPalette struct {
	Primary string `json:"primary"`
	Accent  string `json:"accent"`
	Text    string `json:"text"`
	Ink     string `json:"ink"`
	Surface string `json:"surface"`
	Row     string `json:"row"`
}

// LayoutFormat says how the overlay writes times and names.
type LayoutFormat struct {
	Minutes LayoutMinutes `json:"minutes"`
	// Decimals is the number of digits after the seconds, 1 or 2.
	Decimals         int                    `json:"decimals"`
	DecimalSeparator LayoutDecimalSeparator `json:"decimalSeparator"`
	Name             LayoutNameFormat       `json:"name"`
}

// LayoutVisibility says when an element appears and how it appears and disappears.
type LayoutVisibility struct {
	Show      LayoutShow      `json:"show"`
	Animation LayoutAnimation `json:"animation"`
}

// LayoutStyle is the look of the text of a widget. A widget is made of rows,
// and the sizes of its text follow the height of a row, so it scales with its box.
type LayoutStyle struct {
	// Font names a font of the font list, an empty one shows the default font of the browser.
	Font string `json:"font"`
	// TextSize is the height of the text in percent of the height of a row.
	TextSize int            `json:"textSize"`
	TextCase LayoutTextCase `json:"textCase"`
	Colors   LayoutPalette  `json:"colors"`
	// CornerRadius rounds the rows and the badges in percent of the height of a row.
	CornerRadius int `json:"cornerRadius"`
}

// LayoutLaneElement shows one lane of the heat. It is a quad of four free corners,
// so it follows the perspective of the camera. Locked only keeps it in place in the editor.
type LayoutLaneElement struct {
	ID         string            `json:"id"`
	Kind       LayoutElementKind `json:"kind"`
	Name       string            `json:"name,omitempty"`
	Locked     bool              `json:"locked"`
	TL         Point             `json:"tl"`
	TR         Point             `json:"tr"`
	BR         Point             `json:"br"`
	BL         Point             `json:"bl"`
	Visibility LayoutVisibility  `json:"visibility"`
	Lane       LayoutLane        `json:"lane"`
}

// LayoutLane is the data of a lane element. Number counts the lanes of a layout from 1 without gaps,
// and the overlay maps it onto the lanes of the pool from the first lane of the heat on.
type LayoutLane struct {
	Number     int         `json:"number"`
	TextAnchor TextAnchor  `json:"textAnchor"`
	Style      LayoutStyle `json:"style"`
	// RecordBadge is the text of the badge of a lane that set a record.
	RecordBadge string `json:"recordBadge"`
}

// LayoutElement is one element of a layout. Its box is relative to the output image,
// and RotationDeg turns it clockwise around the center of the box.
// Exactly the field of its kind is set, and a group has no box of its own, since it spans its children.
// Locked only keeps the element in place in the editor and has no effect on the overlay.
type LayoutElement struct {
	ID          string            `json:"id"`
	Kind        LayoutElementKind `json:"kind"`
	Name        string            `json:"name,omitempty"`
	X           float64           `json:"x"`
	Y           float64           `json:"y"`
	W           float64           `json:"w"`
	H           float64           `json:"h"`
	RotationDeg float64           `json:"rotationDeg,omitzero"`
	Locked      bool              `json:"locked"`
	Visibility  LayoutVisibility  `json:"visibility"`
	Text        *LayoutText       `json:"text,omitempty"`
	Image       *LayoutImage      `json:"image,omitempty"`
	Splits      *LayoutSplits     `json:"splits,omitempty"`
	StartList   *LayoutStartList  `json:"startList,omitempty"`
	Heading     *LayoutHeading    `json:"heading,omitempty"`
	LaneRow     *LayoutLaneRow    `json:"laneRow,omitempty"`
	Group       *LayoutGroup      `json:"group,omitempty"`
}

// LayoutText draws a template whose placeholders the overlay fills with the live heat.
// The text wraps at word boundaries within its box, and FitToBox shrinks the font until the text fits.
// FontSizePt is a size in points of the reference resolution, which has 96 pixels per inch like CSS.
type LayoutText struct {
	Template   string           `json:"template"`
	Font       string           `json:"font"`
	FontSizePt float64          `json:"fontSizePt"`
	FitToBox   bool             `json:"fitToBox"`
	Color      string           `json:"color"`
	AlignX     LayoutTextAlignX `json:"alignX"`
	AlignY     LayoutTextAlignY `json:"alignY"`
	// LineHeight is the distance of two baselines as a multiple of the font size.
	LineHeight float64          `json:"lineHeight"`
	Background LayoutBackground `json:"background"`
	TextCase   LayoutTextCase   `json:"textCase"`
	// CornerRadius rounds the background in pixels of the reference resolution.
	CornerRadius float64 `json:"cornerRadius"`
	// Lane is the lane the placeholders of a lane show when the address of the overlay names none.
	Lane int `json:"lane"`
}

// LayoutImage draws a stored asset, named by its file name.
type LayoutImage struct {
	Asset   string         `json:"asset"`
	Fit     LayoutImageFit `json:"fit"`
	Opacity float64        `json:"opacity"`
}

// LayoutSplits lists the newest time of every lane that touches, each for a while, below each other.
type LayoutSplits struct {
	Style LayoutStyle `json:"style"`
	// Rows is the number of rows the box is divided into, the most times it shows at once.
	Rows int `json:"rows"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap"`
	// DurationS is how many seconds a time stays.
	DurationS int `json:"durationS"`
}

// LayoutStartList lists the lanes of the heat with their competitors, and with their times once the result is official.
type LayoutStartList struct {
	Style LayoutStyle `json:"style"`
	// Rows is the number of rows the box is divided into, the most lanes it shows.
	Rows int `json:"rows"`
	// Gap is the space between two rows in percent of the height of a row.
	Gap int `json:"gap"`
	// ShowHeading draws the event and the heat above the rows, at the height of a row.
	ShowHeading   bool `json:"showHeading"`
	ShowBirthYear bool `json:"showBirthYear"`
	ShowClub      bool `json:"showClub"`
	// RecordBadge is the text of the badge of a lane that set a record.
	RecordBadge string `json:"recordBadge"`
}

// LayoutHeading names the event, its name, the phase of a final, and the heat in one line apart by dividers.
// The text size and the corners of its style are in percent of the height of the box, which the line fills.
type LayoutHeading struct {
	Style LayoutStyle `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align LayoutTextAlignX `json:"align"`
	// Background fills the width of the line in the surface color.
	Background bool `json:"background"`
	// ShowPhase names the phase of a final after the name of the event.
	ShowPhase bool `json:"showPhase"`
}

// LayoutLaneRow shows the number of a lane, the name of its swimmer, and the club in one line,
// each part as wide as its content. The name gives way first when the box is too narrow.
// The text size and the corners of its style are in percent of the height of the box, which the line fills.
type LayoutLaneRow struct {
	Style LayoutStyle `json:"style"`
	// Align places the line in its box, which it does not leave.
	Align LayoutTextAlignX `json:"align"`
	// Lane is the lane the row shows when the address of the overlay names none.
	Lane          int  `json:"lane"`
	ShowBirthYear bool `json:"showBirthYear"`
	ShowClub      bool `json:"showClub"`
}

// LayoutGroup holds elements in their stacking order.
type LayoutGroup struct {
	Children []LayoutElement `json:"children"`
}

// Layout describes what an overlay shows and where: the lanes below, in the order of their numbers,
// and the elements above them in stacking order, the last one on top.
// It carries JSON tags because the layout store persists it with their field names in every format.
type Layout struct {
	Name        string              `json:"name"`
	Description *string             `json:"description"`
	Frame       LayoutFrame         `json:"frame"`
	Background  LayoutBackground    `json:"background"`
	Palette     LayoutPalette       `json:"palette"`
	Format      LayoutFormat        `json:"format"`
	Lanes       []LayoutLaneElement `json:"lanes"`
	Elements    []LayoutElement     `json:"elements"`
}

// WalkLayoutElements calls fn for every element of elements and of their groups, parents before their children,
// in stacking order.
func WalkLayoutElements(elements []LayoutElement, fn func(LayoutElement)) {
	for _, element := range elements {
		fn(element)
		if element.Group != nil {
			WalkLayoutElements(element.Group.Children, fn)
		}
	}
}

// Fonts returns the fonts the lanes, texts, and widgets of the layout use, each once, in the order they first appear.
func (l Layout) Fonts() []string {
	var fonts []string
	for _, lane := range l.Lanes {
		fonts = append(fonts, lane.Lane.Style.Font)
	}
	WalkLayoutElements(l.Elements, func(element LayoutElement) {
		switch {
		case element.Text != nil:
			fonts = append(fonts, element.Text.Font)
		case element.Splits != nil:
			fonts = append(fonts, element.Splits.Style.Font)
		case element.StartList != nil:
			fonts = append(fonts, element.StartList.Style.Font)
		case element.Heading != nil:
			fonts = append(fonts, element.Heading.Style.Font)
		case element.LaneRow != nil:
			fonts = append(fonts, element.LaneRow.Style.Font)
		}
	})
	return distinct(fonts)
}

// Assets returns the assets the images of the layout use, each once, in the order they first appear.
func (l Layout) Assets() []string {
	var assets []string
	WalkLayoutElements(l.Elements, func(element LayoutElement) {
		if element.Image != nil {
			assets = append(assets, element.Image.Asset)
		}
	})
	return distinct(assets)
}

// distinct returns the non-empty values, each once, in the order they first appear.
func distinct(values []string) []string {
	seen := map[string]struct{}{}
	var result []string
	for _, value := range values {
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}
