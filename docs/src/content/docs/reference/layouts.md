---
title: Layouts
description: The settings of a layout and when its elements appear in the overlay.
sidebar:
  order: 8
---

A layout is stored as a YAML file named after it in `layouts/` of the storage. Every element of it,
also a lane, has a visibility, and the settings below apply to the whole layout.

## Files

A layout can also be written by hand in another format, with the field names of the file the editor exports.

| Extension       | Format |
| --------------- | ------ |
| `.yaml`, `.yml` | YAML   |
| `.json`         | JSON   |
| `.toml`         | TOML   |

Saving a layout in the editor writes it as YAML, removes its file in another format, and drops the comments of the file.
A file that cannot be read, and a layout with files in two formats, make the list of layouts fail
until the file is fixed or removed.

## Settings

| Setting    | Values                                                               | Use                                                                   |
| ---------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Resolution | 1 to 100000 pixels per side                                          | The reference resolution, which sets the aspect ratio and the pixels. |
| Background | off, or a color with an opacity                                      | Off keeps the overlay transparent over the video.                     |
| Palette    | six colors as `#rrggbb` or `#rrggbbaa`                               | The colors the elements refer to by their role.                       |
| Time       | Minutes when needed, always                                          | `58.73` or `0:58.73` below one minute.                                |
| Decimals   | 1 or 2                                                               | Tenths or hundredths, cut off like a timing device.                   |
| Separator  | point, comma                                                         | `1:01.24` or `1:01,24`.                                               |
| Name       | First and last name, initial and last name, last name and first name | `Anna Berg`, `A. Berg`, or `Berg, Anna`.                              |

A last name in capitals, as many timing exports write it, is capitalized per part in the short formats.
From one hour on, a time shows its hours.

## Palette

| Role      | Used by                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------- |
| Primary   | The time of the splits, the number of the start list, the club of a lane row.                           |
| Accent    | The badges of numbers, ranks, and records, the event of a heading.                                      |
| Text      | The text of the rows, lanes, and headings, the background of the names of the splits and of a lane row. |
| Dark text | The text on the accent color, the names of the splits and of a lane row.                                |
| Surface   | Texts and backgrounds that refer to it, the background of a heading.                                    |
| Row       | The background of the rows of the start list and of the lanes.                                          |

A color of a text or a background refers to a role as `$primary`, `$accent`, `$text`, `$ink`, `$surface`, or `$row`.

## Visibility

An element bound to a lane is a lane, or a text with a placeholder of a lane, see [Texts](./texts.md).
It only appears while the heat has its lane.

| Show                      | The element appears                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| Always                    | at any time, also without a heat.                                                        |
| While a heat is loaded    | from the first heat on.                                                                  |
| Before the start          | while a heat is loaded and not started.                                                  |
| While the heat runs       | from the start until the heat is official.                                               |
| Except while swimming     | while the heat does not run, and once its lane has finished for an element bound to one. |
| After the finish          | once its lane has finished, or once every lane has finished or the heat is official.     |
| Once official             | once the result of the heat is official.                                                 |
| During a record           | while the overlay announces a record, see [Records](../concepts/records.md).             |
| During a new record       | while it announces a broken record.                                                      |
| During an equalled record | while it announces an equalled record.                                                   |

A group shows its children while it is shown itself. The animation lets an element fade, slide in from a side,
or unfold from its middle, a lane from the side its text starts at. It plays when the element appears
and disappears, and again for every announced record.

## Limits

A layout holds at most 10 lanes and 50 elements, and a group at most 50 elements. Groups nest at most four deep.
A box has to lie within the image, and a group does not turn.
