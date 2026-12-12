---
title: Images
description: The fields of an image and the files it shows.
sidebar:
  order: 10
---

An image shows an uploaded PNG or JPEG of up to 10 MB and 7680 x 7680 pixels. The images are kept in `assets/`
of the storage, and the overlays load them without a session.

| Field   | Values                    | Use                                                                                 |
| ------- | ------------------------- | ----------------------------------------------------------------------------------- |
| Image   | an uploaded image         | Uploading a file of the same name asks to replace it.                               |
| Fit     | fit whole image, fill box | The whole image leaves the rest of the box empty, filling crops it from its center. |
| Opacity | 0 to 100 %                |                                                                                     |

An image a layout uses cannot be deleted, and saving a layout with a missing image fails.
