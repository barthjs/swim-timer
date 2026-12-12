---
title: Lane rows
description: The line with the number, the swimmer, and the club of one lane.
sidebar:
  order: 14
---

The lane row shows the number of a lane on the accent color, the name of the swimmer with the year of birth
on the text color, and the club on the primary color. Each part is as wide as its content, and the alignment
places the line in its box. When the box is too narrow, the name ends with an ellipsis first.
A part without a value is left out, and a lane the heat lacks shows nothing.

| Field         | Values                              | Use                                                                      |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------ |
| Alignment     | left, center, right                 | Where the line sits in its box.                                          |
| Lane          | 0 to 10                             | The lane the row shows, see [Lane of a text](./texts.md#lane-of-a-text). |
| Year of birth | on, off                             |                                                                          |
| Club          | on, off                             |                                                                          |
| Font          | a font                              |                                                                          |
| Text size     | 10 to 100 %                         | The height of the text as a share of the box.                            |
| Case          | as written, capitals, small letters |                                                                          |
| Corners       | 0 to 50 %                           | The radius of the outer corners of the line as a share of the box.       |
| Colors        | the palette, or colors of the row   | See [Layouts](./layouts.md#palette).                                     |

The lane is the number of the lane in the heat, like the lane of a text, and `?lane=` in the URL of the overlay
replaces it. During a record, the row shows the lane of the record.
