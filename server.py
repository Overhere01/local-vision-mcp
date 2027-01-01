"""Object detection over MCP (stdio): bounding boxes and counts for an image file on this Mac.

Run by an MCP client:
    uv --directory <project folder> run python server.py
"""

import base64
import io
import os
import threading
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Annotated

os.environ["YOLO_OFFLINE"] = "true"  # no Ultralytics analytics; read when the package is imported

import torch
from mcp.server.apps import Apps
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ImageContent, ToolAnnotations
from pi_heif import register_heif_opener
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from ultralytics import YOLO

register_heif_opener()  # iPhone photos

WEIGHTS = Path(__file__).resolve().parent / "yolo26x.pt"
MPS = torch.backends.mps.is_available()
LOCK = threading.Lock()  # tool calls run in threads, and one model can't serve two at once

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)
PANEL_URI = "ui://local-vision/panel.html"
SEEN: set[str] = set()  # paths given to detect_objects; the panel may load only these

apps = Apps()
apps.add_html_resource(PANEL_URI, Path(__file__).with_name("panel.html").read_text(encoding="utf-8"))


class Detection(BaseModel):
    label: str
    confidence: float = Field(description="0 to 1")
    box: list[int] = Field(description="[x1, y1, x2, y2] in pixels from the top left of the upright image")


class Result(BaseModel):
    width: int
    height: int
    counts: dict[str, int] = Field(description="objects found per label, most common first")
    detections: list[Detection] = Field(description="most confident first; at most 1,000")


@lru_cache
def _model() -> YOLO:
    return YOLO(WEIGHTS)  # downloads the weights here the first time


def _open(image_path: str) -> Image.Image:
    path = Path(image_path).expanduser()
    if not path.is_absolute():
        raise ToolError("Give the absolute path to the image.")
    try:
        with Image.open(path) as f:
            return ImageOps.exif_transpose(f).convert("RGB")  # phone photos are often stored sideways
    except (OSError, Image.DecompressionBombError) as e:
        raise ToolError(f"Can't read that image: {e}") from e


@apps.tool(resource_uri=PANEL_URI, annotations=READ_ONLY)
def detect_objects(
    image_path: Annotated[str, Field(description="absolute path to an image file (JPEG, PNG, HEIC, WebP, ...)")],
    min_confidence: Annotated[
        float, Field(ge=0.01, le=1, description="lower finds more objects but makes more mistakes")
    ] = 0.25,
    image_size: Annotated[
        int,
        Field(
            ge=320,
            le=2560,
            multiple_of=32,  # the model's stride
            description="pixels on the long side the image is scaled to before detection; "
            "higher finds more small or distant objects in large photos but is slower",
        ),
    ] = 640,
) -> Result:
    """Detect everyday objects in an image: a count per label, and a bounding box and confidence for each object."""
    image = _open(image_path)
    SEEN.add(image_path)

    with LOCK:
        found = _model().predict(
            image,
            conf=min_confidence,
            imgsz=image_size,
            device="mps" if MPS else "cpu",
            quantize=16 if MPS else None,  # 16-bit is about twice as fast on the GPU
            verbose=False,
        )[0]
    detections = [
        Detection(label=found.names[int(cls)], confidence=round(conf, 3), box=[round(v) for v in xyxy])
        for *xyxy, conf, cls in found.boxes.data.tolist()
    ]
    detections.sort(key=lambda d: -d.confidence)
    return Result(
        width=image.width,
        height=image.height,
        counts=dict(Counter(d.label for d in detections).most_common()),
        detections=detections,
    )


mcp = MCPServer(
    "local-vision",
    extensions=[apps],
    instructions=(
        "Finds and counts everyday objects in an image file on the user's computer. The model knows only the "
        "80 COCO classes (person, car, dog, bottle, chair and so on). If the user asks about anything else, "
        "say the detector can't recognize it; a missing label doesn't mean the object is absent. Counts are "
        "estimates: small, hidden or crowded objects get missed. For a large photo with small or crowded objects, "
        "raise image_size, for example to 1920. Don't set it above the photo's own long side (the result gives its "
        "width and height): enlarging a photo can make the counts worse."
    ),
)


@mcp.tool(annotations=READ_ONLY, meta={"ui": {"visibility": ["app"]}})
def load_photo(image_path: str) -> ImageContent:
    """For the panel only: a photo already given to detect_objects, scaled down and without its metadata."""
    if image_path not in SEEN:  # "app" visibility is a request to the client, not a guarantee
        raise ToolError("Run detect_objects on this image first.")
    photo = Image.new("RGB", (image := _open(image_path)).size)
    photo.paste(image)  # a new image, so EXIF such as GPS location isn't copied over
    photo.thumbnail((1568, 1568))
    out = io.BytesIO()
    photo.save(out, "JPEG", quality=85)
    return ImageContent(type="image", data=base64.b64encode(out.getvalue()).decode(), mime_type="image/jpeg")


if __name__ == "__main__":
    mcp.run("stdio")
