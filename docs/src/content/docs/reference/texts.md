---
title: Texts
description: The fields of a text and the placeholders it shows.
sidebar:
  order: 9
---

A text draws a template with placeholders in its box. It wraps at spaces, and a word wider than the box
breaks between its characters. The editor measures the text in its font like the overlay, so it breaks alike.
Figures take equal width where the font has them, so a changing number such as a running time keeps its place.

| Field       | Values                                      | Use                                                        |
| ----------- | ------------------------------------------- | ---------------------------------------------------------- |
| Text        | up to 1024 characters                       | The template with placeholders in double braces.           |
| Font        | a font of the font list                     | An empty or missing font shows the font of the browser.    |
| Size        | 6 to 1000 pt                                | Points of the reference resolution, at 96 pixels per inch. |
| Fit         | on, off                                     | Shrinks the font down to 6 pt until the text fits its box. |
| Text color  | a color or a role of the palette            |                                                            |
| Alignment   | left, center, right and top, middle, bottom |                                                            |
| Line height | 0.5 to 3                                    | The distance of two baselines as a multiple of the size.   |
| Background  | off, or a color with an opacity             | Fills the whole box behind the text.                       |
| Case        | as written, capitals, small letters         | Changes the letters after the placeholders are filled.     |
| Corners     | 0 to 1000 px                                | The radius of the corners of the background.               |
| Lane        | 0 to 10                                     | The lane the placeholders of a lane show.                  |

The editor only offers the lane for a text with a placeholder of a lane.

## Placeholders

A placeholder without a value, such as the club of an empty lane, stays empty.

| Placeholder                     | Value                                                         |
| ------------------------------- | ------------------------------------------------------------- |
| `{{time}}`                      | The running time of the heat, then the time of the last lane. |
| `{{event}}`                     | The number of the event.                                      |
| `{{eventName}}`                 | The name of the event from the meet data.                     |
| `{{phase}}`                     | The name of the phase from the meet data.                     |
| `{{heat}}`, `{{heats}}`         | The number of the heat and the number of heats of the event.  |
| `{{lane}}`                      | The number of the lane.                                       |
| `{{name}}`                      | The name of the swimmer in the format of the layout.          |
| `{{firstName}}`, `{{lastName}}` | The first and the last name as the meet data writes them.     |
| `{{birthYear}}`                 | The year of birth.                                            |
| `{{club}}`                      | The club.                                                     |
| `{{rank}}`                      | The rank once the lane has one.                               |
| `{{laneTime}}`                  | The newest time of the lane.                                  |
| `{{recordTable}}`               | The record table of the announced record.                     |
| `{{recordPrevious}}`            | The time of the record before.                                |
| `{{recordPreviousName}}`        | The holder of the record before.                              |

## Lane of a text

A text with a placeholder of a lane is bound to a lane and only appears while the heat has it.
Its lane is the first of these that applies:

1. While the text shows during a record, the lane of the announced record.
2. The lane `?lane=` names in the URL of the overlay.
3. The lane of the text.
