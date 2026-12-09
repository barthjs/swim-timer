---
title: Layouts
description: Set up the AR overlay, which shows the results on the lanes of the camera image.
sidebar:
  order: 5
---

The AR overlay shows the rank, the name, and the time of each swimmer directly on the lanes of the camera image,
following the perspective of the camera. A lane appears once its swimmer has finished.

A layout describes where the lanes appear in the image of one camera position. Each layout has its own
AR overlay, which the dashboard lists. Layouts are created on the Editor page.

## Setting up a layout

1. Create a layout with the resolution of the browser source and the number of lanes the camera shows.
2. Choose a snapshot of the camera image as background image.
   A snapshot from the streaming software shows the image exactly as the browser source covers it.
3. Drag the corners of the first and of the last lane onto the pool in the image.
4. Distribute the lanes, which places the lanes in between following the perspective.
5. Correct single lanes if needed and lock them, so distributing again does not move them.
6. Set the numbers and the text of the lanes, then save the layout.

The question marks and the help of the editor explain each setting and the shortcuts.

## Lanes

A layout holds at least one and at most ten lanes, as many as a timing device reports. Each lane is a shape
of four free corners, which the editor moves, scales, turns, and distorts.

| Action         | Use                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Add            | The lane tool draws a new lane, a click places it in its default size, up to ten lanes.        |
| Remove         | Removing a lane numbers the remaining lanes again in their order.                              |
| Turn           | The handle above a selected lane or the rotation of the transform panel turns its corners.     |
| Distort        | The corners of a single lane are dragged by their handles or entered in the transform panel.   |
| Distribute     | The lanes are spread evenly between the first and the last lane, which may lie at either edge. |
| Lock           | A locked lane cannot be moved, the marquee skips it, and distributing keeps it in place.       |
| Text           | Text size and alignment belong to each lane. Several selected lanes are edited together.       |
| Copy and paste | Copied properties give other lanes the same text size and alignment.                           |

A lane drawn in red is dented, twisted, or mirrored, and the AR overlay does not show it.

The editor follows Affinity: the tool column selects, moves the canvas, zooms, or draws a lane,
the context bar below the toolbar shows the fields of the selected lanes, and the panels beside the canvas
show the transform with the corners and the layers with the distribution of the lanes below them.
The document button next to the file menu opens the setup with the name, the description, and the resolution.

## Lane numbers

The lanes of a layout count from 1 without gaps. Lane 1 shows the first lane of the pool, and every further number
the next lane. Pools that count their lanes from 0 are recognized from the start list, so a layout fits both
numberings without a setting.

- Giving a lane a number that another lane has swaps the two numbers.
- Reversing the numbers gives the lane with the last number the first one, so the top lane can show the highest lane.

## Resolution

A layout stores the lanes relative to the image, so it fits every browser source with the same aspect ratio,
such as 1280 x 720 and 1920 x 1080. With another aspect ratio, the lanes are distorted.

## Background image

The background image stays in the browser and is never uploaded. Another browser or computer therefore shows
the layout without it. An image pasted with Ctrl+V in the editor becomes the background image as well.

## Sharing layouts

A layout can be exported as a file and imported in another installation, where it replaces a layout with the same
name once it is saved. Renaming a layout changes the URL of its AR overlay, so browser sources that show it
need the new URL. An open AR overlay picks up a saved layout when it is reloaded.

The name of a layout is also its file name, so it cannot contain any of `/ \ < > : " | ? *`
or be a name Windows keeps for a device, such as `CON` or `NUL`.
