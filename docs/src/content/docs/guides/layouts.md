---
title: Layouts
description: Build overlays from texts, images, lists, and lanes in the editor.
sidebar:
  order: 5
---

A layout describes an overlay: lanes that follow the perspective of a camera, and above them texts, images,
headings, lane rows, and the lists of the splits and of the start list. Layouts are built on the Editor page, and every layout
shows as its own overlay, see [Overlays](./overlays.md).

## Building a layout

1. Create a layout with the resolution of the browser source. Lanes are only needed for an overlay
   on the lanes of a camera image.
2. Set the background, the colors of the palette, and the formats of times and names in the document setup.
3. Add texts, images, lists, headings, and lane rows with the tools on the left and place them on the image.
4. Choose for each element when it appears and how, such as only while the heat runs.
5. Save the layout. Its open overlays show it at once.

The symbol in front of a field names it when the pointer rests on it, and the help of the editor lists the shortcuts.

## Elements

| Element    | Content                                                                 | Reference                                  |
| ---------- | ----------------------------------------------------------------------- | ------------------------------------------ |
| Text       | A text with placeholders for the heat, a lane, and a record.            | [Texts](../reference/texts.md)             |
| Image      | An uploaded PNG or JPEG, such as a logo.                                | [Images](../reference/images.md)           |
| Splits     | The newest time of every lane that touches, each for a few seconds.     | [Splits](../reference/splits.md)           |
| Start list | The lanes of the heat, ordered by rank once the result is official.     | [Start lists](../reference/start-lists.md) |
| Heading    | The event and the heat in one line that grows with its content.         | [Headings](../reference/headings.md)       |
| Lane row   | Number, swimmer, and club of one lane in one line that grows with them. | [Lane rows](../reference/lane-rows.md)     |
| Lane       | Rank, name, and time on a lane of the camera image, in its perspective. | [Lanes](../reference/lanes.md)             |

Texts, images, lists, headings, and lane rows lie above the lanes in the order of the layers, the topmost first.
They can be grouped, so they move and scale together. A double click enters a group, a double click on a text
edits it in place. The editor shows every element with the data of a sample heat, whatever its visibility.

A text with a background and an empty text draws a colored box, so several texts build a bar
such as the number, the name, and the club of a lane in three colors.

## Colors and fonts

The palette of a layout names six colors by their role, such as the accent. The colors of a text refer to a role
or are colors of their own, and a list or a lane takes every color from the palette unless it sets one itself.
Changing the palette therefore recolors the whole layout.

Swim-Timer comes with Barlow in three widths, Barlow Condensed, Barlow Semi Condensed, and Barlow,
each from Regular to ExtraBold, and new texts start with Barlow Semi Condensed.
The other fonts are those of the computer Swim-Timer runs on and the uploaded ones. When a layout is saved,
every font of the computer it uses is copied among the uploaded fonts, so the overlay looks the same
after a move to another computer. Uploaded fonts and images that a layout uses cannot be deleted.

## Safe areas

A television or a projector may crop the edges of the image. The view menu of the editor shows the safe areas
of EBU R 95 as dashed lines, and elements snap to their edges.

| Area        | Distance from each edge   | Keeps inside                          |
| ----------- | ------------------------- | ------------------------------------- |
| Action safe | 3.5 % of width and height | Everything that has to be seen        |
| Title safe  | 5 % of width and height   | Texts and graphics, such as the timer |

## Lanes

A layout holds at most ten lanes, as many as a timing device reports. Each lane is a shape of four free corners,
which the editor moves, scales, turns, and distorts.

1. Choose a snapshot of the camera image as background image.
   A snapshot from the streaming software shows the image exactly as the browser source covers it.
2. Drag the corners of the first and of the last lane onto the pool in the image.
3. Distribute the lanes, which places the lanes in between following the perspective.
4. Correct single lanes if needed and lock them, so distributing again does not move them.

| Action     | Use                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------- |
| Add        | The lane tool draws a new lane, a click places it in its default size, up to ten lanes.        |
| Remove     | Removing a lane numbers the remaining lanes again in their order.                              |
| Turn       | The handle above a selected lane or the rotation of the transform panel turns its corners.     |
| Distort    | The corners of a single lane are dragged by their handles or entered in the transform panel.   |
| Distribute | The lanes are spread evenly between the first and the last lane, which may lie at either edge. |
| Lock       | A locked lane cannot be moved, the marquee skips it, and distributing keeps it in place.       |

A lane drawn in red is dented, twisted, or mirrored, and the overlay does not show it.
[Lanes](../reference/lanes.md) describes how the numbers of the layout map onto the lanes of the pool.

## Resolution

A layout stores every element relative to the image, so it fits every browser source with the same aspect ratio,
such as 1280 x 720 and 1920 x 1080. With another aspect ratio, the elements are stretched.

## Background image

The background image stays in the browser and is never uploaded. Another browser or computer therefore shows
the layout without it. An image pasted with Ctrl+V in the editor becomes the background image as well.

## Sharing layouts

A layout can be exported as a file and imported in another installation, where it replaces a layout with the same
name once it is saved. Images and fonts that do not come with Swim-Timer travel separately
and have to be uploaded there as well.
Renaming a layout changes the URL of its overlay, so browser sources that show it need the new URL.

The name of a layout is also its file name, so it cannot contain any of `/ \ < > : " | ? *`
or be a name Windows keeps for a device, such as `CON` or `NUL`.
