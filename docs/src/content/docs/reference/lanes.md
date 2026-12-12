---
title: Lanes
description: The lanes in the perspective of the camera and how their numbers map onto the pool.
sidebar:
  order: 15
---

A lane shows the number of its lane, or its rank once it has one, the name of the swimmer, the time once
the swimmer has finished, and the record badge. Its four corners follow the perspective of the camera,
and its content is projected into them.

| Field           | Values                              | Use                                                 |
| --------------- | ----------------------------------- | --------------------------------------------------- |
| Number          | 1 to 10                             | The lane of the pool the lane shows, see below.     |
| Camera position | left, right                         | The side of the lane rank, name, and time start at. |
| Record badge    | up to 60 characters                 | An empty badge marks no record.                     |
| Font            | a font                              |                                                     |
| Text size       | 10 to 100 %                         | The height of the text as a share of the lane.      |
| Case            | as written, capitals, small letters |                                                     |
| Corners         | 0 to 50 %                           | The radius of the corners as a share of the lane.   |
| Colors          | the palette, or colors of the lane  | See [Layouts](./layouts.md#palette).                |

## Lane numbers

The lanes of a layout count from 1 without gaps. Lane 1 shows the first lane of the pool, and every further number
the next lane. Pools that count their lanes from 0 are recognized from the start list, so a layout fits both
numberings without a setting.

- Giving a lane a number that another lane has swaps the two numbers.
- Reversing the numbers gives the lane with the last number the first one, so the top lane can show the highest lane.
