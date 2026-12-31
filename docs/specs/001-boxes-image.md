# Spec 001: Return the image with its boxes drawn on

**Status:** Replaced by [spec 002](002-in-chat-viewer.md). Never built.

## Problem

`detect_objects` returns coordinates, which are hard to check by eye. In one sample photo it counted three ties where there are at most two. The numbers alone don't show that; a picture does.

## User stories

1. As a user, I want to see what was counted, so I can judge whether to trust the count.
2. As an assistant, I want to look at the boxes, so I can point out likely double counts and misses.

## Privacy: the main trade-off

Today the image never leaves the Mac; only labels, counts and boxes go to the assistant's model. **Returning a picture changes that:** the client can pass it to that model, which may run in the cloud.

So this is a separate tool, not an option on `detect_objects`. Clients that approve tools by name can then always allow `detect_objects` and still ask before a picture is shared.

## Requirements

| ID | Requirement |
| --- | --- |
| R1 | A new tool, `draw_boxes`, takes the same inputs as `detect_objects`: `image_path` and `min_confidence`, with the same limits and default. |
| R2 | One call returns the picture and the same structured result `detect_objects` gives for those inputs. |
| R3 | Every detection in the result is drawn as a box with its label and confidence. Nothing else is drawn. |
| R4 | Box coordinates in the result still refer to the full-size upright image, even when the picture is scaled down. |
| R5 | The picture is a JPEG, upright, at most 1568 px on its longest side. Smaller images are not enlarged. |
| R6 | Lines and text stay readable at any image size and on light or dark backgrounds. Labels stay inside the picture. |
| R7 | The picture carries no metadata from the original, such as GPS location. |
| R8 | The original file is never changed, and no new file is written. |
| R9 | With no detections, the tool returns the picture without boxes and empty counts. It is not an error. |
| R10 | Bad input gives the same errors as `detect_objects`. |
| R11 | `detect_objects` behaves exactly as before and never returns a picture. |
| R12 | The tool description and the README say that `draw_boxes` shares the picture with the assistant's model. The README's "never uploaded" line is corrected. |

## Acceptance checks

All but the last two are automated and run through a real MCP client, like the existing tests.

| Check | Covers |
| --- | --- |
| `bus.jpg`: returns one JPEG, and its structured result equals the one from `detect_objects` | R1, R2, R11 |
| `bus.jpg`: pixels along each scaled box edge differ from the original | R3, R4 |
| A 4000 x 3000 image comes back at 1568 x 1176, with `width` and `height` still 4000 and 3000 | R4, R5 |
| A 300 x 200 blank image comes back at 300 x 200, with no boxes and empty counts | R5, R9 |
| A sideways photo with GPS data comes back upright and with no EXIF data | R5, R7 |
| The original's bytes and its folder's file list are the same before and after | R8 |
| Missing file, non-image, folder, relative path and out-of-range confidence are all errors | R10 |
| By eye: the bus photo, the ties photo and one small image are readable | R3, R6 |
| By reading: the tool description and README state what is shared | R12 |

## Out of scope

- Fixing double counts. This feature makes them visible; a fix needs its own spec.
- Saving the picture to a file, choosing colors, filtering by label, blurring faces, and video.

## Known limits

- In crowded scenes, labels can overlap.
- Clients differ in how they show tool images. Some may pass the picture to the model without displaying it to the user. Check this in Claude Desktop and Claude Code before release.
- Clients may limit the size of a result. The bus photo enlarged to 1568 px is about 0.4 MB as a JPEG; very detailed images can be several times that.

## Decision to approve

**Where does the picture go?**

- **A. Back through the chat (drafted above).** The assistant can see it and comment on it, but the picture leaves the Mac if the model is in the cloud.
- **B. Saved to a file, returning only its path.** The picture stays on the Mac and opens in Preview, but the assistant can't see it. This would replace R2, R5, R8 and R12, and drop user story 2.
