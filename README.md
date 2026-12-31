# local-vision-mcp

An MCP server that finds and counts objects in an image. It runs [YOLO26](https://docs.ultralytics.com/models/yolo26/) on your own Mac and gives an AI assistant exact boxes and counts to work from. The image file is never uploaded.

**[Try it in your browser](https://overhere01.github.io/local-vision-mcp/)**, with nothing to install. That page runs a smaller, less accurate model on your device.

Ask "how many people are in ~/Pictures/street.jpg?" and the assistant calls one tool, `detect_objects`:

```json
{
  "width": 810,
  "height": 1080,
  "counts": { "person": 4, "bus": 1 },
  "detections": [
    { "label": "person", "confidence": 0.941, "box": [669, 393, 810, 881] },
    { "label": "bus", "confidence": 0.933, "box": [0, 230, 808, 739] }
  ]
}
```

(Shortened: the real result lists all five objects.)

In Claude Desktop, the photo also appears in the chat with its boxes drawn on:

![The panel: a street photo with yellow boxes around a bus and four people, the count for each label, and a confidence slider](docs/images/panel.jpg)

## Set up

Needs a Mac with Apple silicon and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/Overhere01/local-vision-mcp.git
cd local-vision-mcp
uv run pytest
```

The tests also download the model (113 MB, once). Do this before connecting a client, or the first request may time out while it downloads.

**Claude Code**, from inside the folder:

```bash
claude mcp add --scope user local-vision -- uv --directory "$PWD" run python server.py
```

**Claude Desktop** or another MCP client: add this to its config, with your own path. If the client can't find `uv`, use the full path that `which uv` prints.

```json
{
  "mcpServers": {
    "local-vision": {
      "command": "uv",
      "args": ["--directory", "/path/to/local-vision-mcp", "run", "python", "server.py"]
    }
  }
}
```

## The tool

| Input | Meaning |
| --- | --- |
| `image_path` | Absolute path to the image: JPEG, PNG, WebP, iPhone HEIC and other common formats |
| `min_confidence` | 0.01 to 1, default 0.25. Lower finds more objects but makes more mistakes |
| `image_size` | 320 to 2560 in steps of 32, default 640. The photo is scaled to this many pixels on its long side before detection. Higher finds more small or distant objects in large photos but is slower |

Boxes are `[x1, y1, x2, y2]` in pixels from the top left. Photos stored sideways are turned upright first, and `width` and `height` describe the upright image.

## The panel

Clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) show a panel with each result. In it you can:

- see every box with its label and confidence. Where labels would overlap, only the most confident one shows; hover over a box to see the others
- choose a label to see only those boxes, which makes double counts easy to spot
- move the confidence slider to check the photo again. The assistant isn't told about the new counts, and the panel says so.

It works in Claude Desktop. Claude Code in a terminal gets the text result only. Other clients are untested.

## Choices

- **The largest model, `yolo26x`.** With one image at a time, accuracy matters more than speed. A call takes about 17 ms on an M5 Pro after the first one, which also loads the model. [yolo-apple-bench](https://github.com/Overhere01/yolo-apple-bench) compares every size on a Mac.
- **16-bit on the Apple GPU,** about twice as fast as 32-bit for this model in the same benchmark.
- **A file path as input.** Pasting an image into a chat sends it to the assistant's model, not to this tool.

## Privacy

The panel loads the photo straight from the server on your Mac, through a tool that MCP Apps clients hide from the model. In a test in Claude Desktop, the assistant couldn't read a code written on the photo while the panel was showing it. The panel gets a scaled-down copy without metadata such as GPS location, only for photos you have already asked about, and loads nothing from the internet.

This relies on the client following the MCP Apps rules, so check a new client before using it with private photos.

Detection needs no network once the model is downloaded, and Ultralytics' usage analytics are turned off. The labels, counts and boxes do go to your assistant's model, which may run in the cloud.

## Limits

- It knows only the [80 COCO classes](https://docs.ultralytics.com/datasets/detect/coco/), such as people, vehicles, animals, furniture and food. Anything else is missed or mislabeled.
- Counts are estimates. Small, hidden or crowded objects get missed, and one object is sometimes counted twice. The panel helps you spot this; it doesn't fix it.
- It returns at most 1,000 objects per image.

## License

[AGPL-3.0](LICENSE), because it is built on Ultralytics YOLO, which uses that license.
