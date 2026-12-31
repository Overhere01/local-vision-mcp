"""Runs the real server over stdio with the real model (downloads the weights the first time)."""

import base64
import io
import subprocess
import sys
from pathlib import Path

import anyio
from mcp import Client, StdioServerParameters
from PIL import Image
from ultralytics.utils import ASSETS

BUS = ASSETS / "bus.jpg"  # a bus and four people, 810 x 1080
SERVER = StdioServerParameters(command=sys.executable, args=[str(Path(__file__).with_name("server.py"))])


def detect(*calls: dict) -> list:
    async def run():
        async with Client(SERVER) as client:
            return [await client.call_tool("detect_objects", args) for args in calls]

    return anyio.run(run)


def test_counts_and_boxes(tmp_path):
    sideways = tmp_path / "sideways.jpg"  # stored rotated, with the EXIF tag that says so
    exif = Image.Exif()
    exif[0x0112] = 6
    Image.open(BUS).rotate(90, expand=True).save(sideways, exif=exif, quality=95)
    heic = tmp_path / "photo.heic"
    subprocess.run(["sips", "-s", "format", "heic", str(BUS), "--out", str(heic)], check=True, capture_output=True)

    for result in detect(*({"image_path": str(p)} for p in (BUS, sideways, heic))):
        assert not result.is_error, result.content
        found = result.structured_content
        assert (found["width"], found["height"]) == (810, 1080)
        assert found["counts"] == {"person": 4, "bus": 1}
        assert len(found["detections"]) == 5
        bus = next(d for d in found["detections"] if d["label"] == "bus")
        assert all(abs(a - b) <= 15 for a, b in zip(bus["box"], [0, 230, 808, 739], strict=True))


def test_confidence_and_empty_result(tmp_path):
    blank = tmp_path / "blank.png"
    Image.new("RGB", (300, 200), "white").save(blank)
    strict, empty = detect({"image_path": str(BUS), "min_confidence": 0.8}, {"image_path": str(blank)})
    assert strict.structured_content["counts"] == {"person": 3, "bus": 1}
    assert empty.structured_content == {"width": 300, "height": 200, "counts": {}, "detections": []}


def test_larger_image_size_finds_small_objects(tmp_path):
    wide = tmp_path / "wide.jpg"
    canvas = Image.new("RGB", (2560, 1920), "white")
    canvas.paste(Image.open(BUS).resize((150, 200)), (1200, 900))
    canvas.save(wide, quality=95)
    default, large = detect({"image_path": str(wide)}, {"image_path": str(wide), "image_size": 2560})
    assert large.structured_content["counts"].get("person", 0) > default.structured_content["counts"].get("person", 0)
    assert (large.structured_content["width"], large.structured_content["height"]) == (2560, 1920)


def test_bad_input_is_an_error(tmp_path):
    text = tmp_path / "notes.jpg"
    text.write_text("not an image")
    bad = [{"image_path": p} for p in (str(tmp_path / "missing.jpg"), str(text), str(tmp_path), "bus.jpg")]
    bad += [{"image_path": str(BUS), **a} for a in ({"min_confidence": 2}, {"image_size": 1000}, {"image_size": 5120})]
    assert all(r.is_error for r in detect(*bad))


def test_panel_photo_stays_out_of_the_models_result(tmp_path):
    big = tmp_path / "big.jpg"  # stored sideways, with a GPS tag
    exif = Image.Exif()
    exif[0x0112] = 6
    exif.get_ifd(0x8825)[1] = "N"
    Image.new("RGB", (3000, 4000), "white").save(big, exif=exif)
    before = big.read_bytes()

    async def run():
        async with Client(SERVER) as client:
            tools = {t.name: t for t in (await client.list_tools()).tools}
            page = await client.read_resource(tools["detect_objects"].meta["ui"]["resourceUri"])
            args = {"image_path": str(big)}
            return tools, page, [await client.call_tool(n, args) for n in ("load_photo", "detect_objects", "load_photo")]

    tools, page, (too_early, detected, loaded) = anyio.run(run)
    assert tools["load_photo"].meta["ui"]["visibility"] == ["app"]
    assert page.contents[0].mime_type == "text/html;profile=mcp-app"
    assert too_early.is_error
    assert [c.type for c in detected.content] == ["text"]
    assert (detected.structured_content["width"], detected.structured_content["height"]) == (4000, 3000)
    photo = Image.open(io.BytesIO(base64.b64decode(loaded.content[0].data)))
    assert (photo.format, photo.size, len(photo.getexif())) == ("JPEG", (1568, 1176), 0)
    assert big.read_bytes() == before and list(tmp_path.iterdir()) == [big]
