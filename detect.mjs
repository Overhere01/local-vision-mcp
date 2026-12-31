// The geometry around the model, kept free of browser APIs so Node can test it.
export const SIZE = 640, STRIDE = 32;
const SHORTEST = 96; // the exported model fails on anything narrower

// Scale the long side to SIZE and pad each side to a multiple of STRIDE, as Ultralytics does.
export function letterbox(width, height) {
  const scale = SIZE / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const pad = (n) => Math.max(SHORTEST, Math.ceil(n / STRIDE) * STRIDE), W = pad(w), H = pad(h);
  return { w, h, W, H, left: Math.floor((W - w) / 2), top: Math.floor((H - h) / 2) };
}

// Model rows are [x1, y1, x2, y2, confidence, class] in padded pixels. Returns boxes as fractions of the photo.
export function toDetections(rows, box, labels, floor = 0.01) {
  const clamp = (n) => Math.min(1, Math.max(0, n)), found = [];
  for (let i = 0; i + 5 < rows.length; i += 6) {
    if (rows[i + 4] < floor) continue;
    found.push({
      label: labels[rows[i + 5]],
      confidence: rows[i + 4],
      box: [
        clamp((rows[i] - box.left) / box.w), clamp((rows[i + 1] - box.top) / box.h),
        clamp((rows[i + 2] - box.left) / box.w), clamp((rows[i + 3] - box.top) / box.h),
      ],
    });
  }
  return found.sort((a, b) => b.confidence - a.confidence);
}
