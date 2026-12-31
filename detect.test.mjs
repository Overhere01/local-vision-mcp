// Run with: node --test detect.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { letterbox, toDetections } from "./detect.mjs";

test("a photo is scaled and padded to a multiple of 32", () => {
  assert.deepEqual(letterbox(810, 1080), { w: 480, h: 640, W: 480, H: 640, left: 0, top: 0 });
  assert.deepEqual(letterbox(1280, 720), { w: 640, h: 360, W: 640, H: 384, left: 0, top: 12 });
  assert.equal(letterbox(10000, 1).H, 96);
});

test("boxes lose the padding, stay inside the photo and come most confident first", () => {
  const rows = [0, 12, 320, 192, 0.5, 0, -5, 0, 640, 384, 0.9, 1, 0, 0, 1, 1, 0.001, 0];
  assert.deepEqual(toDetections(rows, letterbox(1280, 720), ["person", "bus"]), [
    { label: "bus", confidence: 0.9, box: [0, 0, 1, 1] },
    { label: "person", confidence: 0.5, box: [0, 0, 0.5, 0.5] },
  ]);
});
