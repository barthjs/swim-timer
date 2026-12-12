---
title: Overlays
description: Add the layouts as live overlays to OBS or vMix, or show them on a display in the hall.
sidebar:
  order: 4
---

Every [layout](./layouts.md) is an overlay of its own, a web page that streaming software such as OBS or vMix
adds as a browser source. It fills the browser source at any size and updates live while a heat runs.
The dashboard lists every layout with the URL of its overlay, `/overlays/` followed by the name of the layout,
and opens it in the editor.

Swim-Timer creates these layouts on its first start, in the language of the interface. They can be changed,
copied, and deleted like any other layout.

| Layout     | Content                                                                      |
| ---------- | ---------------------------------------------------------------------------- |
| Info       | The running time with the event and the heat, and every record on the right. |
| Timer      | The running time of the heat.                                                |
| Splits     | Every new lap or finish time for a few seconds.                              |
| Start list | The competitors of the heat, and the results once the heat is official.      |
| Lane info  | Number, name, and club of the swimmer in one lane.                           |
| AR lanes   | Rank, name, and time of each swimmer on the lanes of the camera image.       |

## Adding an overlay

Copy the URL of the overlay from the dashboard and add it as a browser source in OBS or as a web browser input
in vMix, with the resolution of the stream as its size.

The streaming software has to reach Swim-Timer over the network. It usually rejects self-signed certificates,
so use plain HTTP or a trusted certificate for the overlays, see [HTTPS](./access.md#https).

## One overlay per lane

The placeholders of a lane in a text, such as the name of the swimmer, show the lane the text names.
`?lane=` in the URL replaces it for every text of the layout, so one layout serves every lane:

```text
http://swim-timer:8080/overlays/Lane%20info?lane=3
```

## Display in the hall

A layout with a background of its own shows on a display in the hall as well, such as a start list
in the colors of the meet. Open its URL in a browser on the computer of the display and switch to full screen.

## Behavior

The overlays stay empty until the Omega timing system reports the first heat, apart from elements that always show.
If an overlay loses the connection, it keeps the last heat and reconnects on its own.
A saved layout shows in its open overlays at once.

In the official results, the start list orders the swimmers by rank and marks a lane with a broken or equalled record.
A lane marks it as soon as it touches. Texts that show during a record announce every lane with a record
from the touch on, one after another for ten seconds each, also while the next heat is loaded, see [Records](./records.md).
[Live heat](../concepts/live-heat.md) describes what the overlays show, and [Special cases](../concepts/special-cases.md)
covers disqualifications.

## Browser compatibility

Streaming software renders browser sources with an embedded Chromium that is often several years old. The overlays
run in Chromium 90 and later, so they also work in the browser sources of older vMix versions.
