# Spec 002: See the boxes and counts in the chat

**Status:** Approved (option A) and built. Replaces [spec 001](001-boxes-image.md).

## Problem

`detect_objects` answers in numbers. The user has to trust the count or open the photo and match coordinates by hand.

## Solution

An interactive panel inside the chat, built with [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview). When the assistant calls `detect_objects`, the panel shows the photo with its boxes and counts.

The panel loads the photo from the local server through a tool only the panel is meant to use, so the assistant's model is not sent the picture. Spec 001 would have sent it.

## User stories

1. As a user, I see the photo with its boxes, so I can judge the count at a glance.
2. As a user, I pick a label and see only those boxes, so I can spot double counts and misses.
3. As a user, I change the confidence and see the result update, without asking again.

## Requirements

| ID | Requirement |
| --- | --- |
| R1 | In a client that supports MCP Apps, calling `detect_objects` opens the panel. The user asks as they do today. |
| R2 | The panel shows the upright photo with a box, label and confidence for every detection. Labels that would overlap a more confident one appear on hover. |
| R3 | The panel lists the count for each label. Choosing a label shows only its boxes; choosing it again shows all. |
| R4 | A confidence control, starting at the value used in the call, re-runs detection and updates boxes and counts. |
| R5 | If the user changes the confidence, the panel says its counts differ from the ones the assistant was given. |
| R6 | The panel gets the photo through a second tool marked as panel-only. No result meant for the model contains the picture. |
| R7 | The second tool serves only images already passed to `detect_objects` since the server started. It checks this itself, because the panel-only mark is not a security control. |
| R8 | The photo sent to the panel is a JPEG, at most 1568 px on its longest side, with no metadata such as GPS location. |
| R9 | The panel loads nothing from the internet: no outside scripts, fonts or images. |
| R10 | Clients without MCP Apps get exactly today's result. `detect_objects` keeps its inputs and output. |
| R11 | With no detections, the panel shows the photo and says nothing was found. If the photo can't be loaded, it says why and still shows the counts. |
| R12 | The panel works by keyboard, has text for screen readers, and is readable in light and dark mode and at narrow widths. |
| R13 | The original file is never changed, and no new file is written. |
| R14 | The README shows the panel, lists which clients display it, and states what the model does and doesn't receive. |

## Acceptance checks

| Check | Covers |
| --- | --- |
| Through an MCP client: `detect_objects` points to the panel, and its result for `bus.jpg` is the same as before | R1, R10 |
| Through an MCP client: the second tool returns the JPEG after detection, and an error for a path not yet used | R6, R7 |
| A sideways 4000 x 3000 photo with GPS data arrives upright, scaled down and without metadata | R8 |
| The original's bytes and its folder's file list are the same before and after | R13 |
| In a browser with a test host: boxes line up on `bus.jpg`; label filter, confidence, empty and error states work; no outside requests | R2 to R5, R9, R11 |
| In a browser: keyboard only, light and dark, 320 px wide | R12 |
| By hand in Claude Desktop: the panel appears, and the assistant can't describe details that are only in the picture | R1, R6 |
| By hand in Claude Code: the text answer still works | R10 |
| By reading the README | R14 |

## Risk to test first

**Result:** passed in Claude Desktop with a one-photo panel. The photo appeared, and the assistant could not read a code written on it.

**Does Claude Desktop show the panel for a server on this Mac, and keep the photo from the model?** The MCP Apps docs describe panel-only tools as hidden from the model, and describe a similar way of loading files as keeping them out of its context. They don't confirm either point for Claude Desktop with a local server.

So the first task is a bare panel showing one photo. If either part fails, stop and return to the decision below.

## Out of scope

- Choosing or dropping a photo in the panel. The photo still comes from the path in the chat.
- Fixing double counts, editing boxes, saving the picture, batches and video.

## Decision: A

- **A. Panel in the chat (drafted above).** It appears with the answer and needs no extra window. It works only in clients that support MCP Apps, and always starts from a file path.
- **B. A web page served on this Mac.** Drop in a photo and see the result, in any browser and without an assistant. It is a separate app beside the MCP server, and nothing appears in the chat.
