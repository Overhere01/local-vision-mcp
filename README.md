# local-vision-mcp

An MCP server that finds and counts objects in an image. It runs [YOLO26](https://docs.ultralytics.com/models/yolo26/) on your own Mac and gives an AI assistant exact boxes and counts to work from. The image file is never uploaded.

**[Try it in your browser](https://overhere01.github.io/local-vision-mcp/)**, with nothing to install. That page runs a smaller, less accurate model on your device. You can also install it as an app and use it offline.

## In plain terms

local-vision-mcp gives an AI assistant a careful pair of eyes that runs on your own Mac. You ask "how many people are in this photo?", and a small program on your computer finds each person, draws a box around them and counts the boxes. The assistant answers from that count.

**Why use it**

- **Counting:** AI assistants can describe a photo well, but they often guess at numbers. This tool is built to find and count things.
- **Privacy:** The photo isn't uploaded. The assistant gets only the results, such as "4 people, 1 bus", and where each one is in the picture. Those results may still go to an AI in the cloud. See [Privacy](#privacy).

**How it works**

1. You tell the assistant where the photo is on your Mac. Don't paste the photo into the chat, because that sends it to the assistant instead of this tool.
2. The assistant passes that location to the tool.
3. The tool finds the objects and notes how sure it is about each one.
4. The assistant answers you. Claude Desktop also shows the photo with the boxes drawn on it.

"MCP" is a standard way to plug extra tools into an AI assistant, a bit like a USB port.

**What to expect:** For a photo of a parking lot, you could ask "how many cars are here?" and check the boxes yourself. It can't tell you the make of each car or read the license plates. It knows 80 everyday things, and its counts are estimates. See [Limits](#limits).

## What the assistant gets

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

You need:

| | Minimum |
| --- | --- |
| **Computer** | A Mac with an Apple chip (M1 or later). Intel Macs aren't supported |
| **macOS** | 15 Sequoia or newer |
| **Memory** | 8 GB should be enough. The tool uses about 2 GB, or 3 GB at the largest `image_size` (measured on an M5 Pro) |
| **Free disk space** | About 1 GB, including the 113 MB model |
| **Internet** | For setup only, though your assistant may need a connection |
| **Software** | [uv](https://docs.astral.sh/uv/), a free tool that installs the rest |

To check your Mac, open the Apple menu and choose **About This Mac**. Then paste this into the Terminal app:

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

**Don't set `image_size` above the photo's own long side.** Enlarging a photo adds no detail and can make the counts worse. An 810 × 1080 test photo of one bus and four people was counted correctly up to 1280, but came back as four buses and three people at 2560.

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
