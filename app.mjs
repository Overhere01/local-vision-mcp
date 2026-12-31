import * as ort from "./vendor/ort.wasm.min.mjs";
import { letterbox, toDetections } from "./detect.mjs";

// The 80 COCO classes, in the model's order.
const LABELS = "person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush".split(",");

ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;
ort.env.wasm.numThreads = 1; // GitHub Pages can't send the headers that threads need

const $ = (id) => document.getElementById(id);
const percent = (n) => `${Math.round(n * 100)}%`;
let session, found = [], only = null, boxes = [], photoUrl;

async function download(path) {
  const response = await fetch(new URL(path, import.meta.url)).catch(() => null);
  if (!response?.ok) throw new Error("the detector didn't download. Check your internet connection and try again.");
  return response.arrayBuffer();
}

// Downloads come first because the runtime can't start again after a failed download of its own.
async function startModel() {
  const [runtime, model] = await Promise.all(["./vendor/ort-wasm-simd-threaded.wasm", "./model/yolo26n.onnx"].map(download));
  ort.env.wasm.wasmBinary = runtime;
  const started = await ort.InferenceSession.create(model);
  saveDetector();
  return started;
}

function loadModel() {
  session ??= startModel().catch((e) => { session = null; throw e; }); // so the next photo tries again
  return session;
}

async function detect(bitmap) {
  const model = await loadModel();
  $("status").textContent = "Looking for objects…";
  await new Promise((done) => setTimeout(done, 30)); // let the message appear before the page is busy
  const box = letterbox(bitmap.width, bitmap.height), { W, H } = box;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "rgb(114 114 114)"; // the padding color the model was trained with
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "low"; // bilinear, as in Ultralytics; smoother scaling adds duplicate boxes
  ctx.drawImage(bitmap, box.left, box.top, box.w, box.h);
  const { data } = ctx.getImageData(0, 0, W, H), n = W * H, input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = data[i * 4 + c] / 255;
  const { output0 } = await model.run({ images: new ort.Tensor("float32", input, [1, 3, H, W]) });
  return toDetections(output0.data, box, LABELS);
}

function show() {
  const min = Number($("confidence").value), kept = found.filter((d) => d.confidence >= min);
  $("shown").textContent = percent(min);
  const counts = new Map();
  for (const d of kept) counts.set(d.label, (counts.get(d.label) ?? 0) + 1);
  if (!counts.has(only)) only = null;
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);

  $("status").textContent = kept.length
    ? `${kept.length} object${kept.length === 1 ? "" : "s"} found`
    : "Nothing found. Try moving the slider left, or a photo with larger objects.";
  $("photo").alt = `The checked photo. Found: ${sorted.map(([k, n]) => `${n} ${k}`).join(", ") || "nothing"}.`;
  $("counts").replaceChildren(...sorted.map(([label, n]) => {
    const b = document.createElement("button");
    b.textContent = `${label}: ${n}`;
    b.dataset.label = label;
    b.ariaPressed = String(label === only);
    b.onclick = () => {
      only = only === label ? null : label;
      show();
      [...$("counts").children].find((c) => c.dataset.label === label)?.focus(); // the buttons were rebuilt
    };
    return b;
  }));

  const area = ({ box: [x1, y1, x2, y2] }) => (x2 - x1) * (y2 - y1);
  const shown = kept.filter((d) => !only || d.label === only);
  boxes = shown.map((d) => {
    const [x1, y1, x2, y2] = d.box, box = document.createElement("div"), text = document.createElement("span");
    box.className = "box";
    box.classList.toggle("right", x1 + x2 > 1);
    box.classList.toggle("low", y1 > 0.9);
    box.style.cssText = `left:${x1 * 100}%;top:${y1 * 100}%;width:${(x2 - x1) * 100}%;height:${(y2 - y1) * 100}%`;
    text.textContent = `${d.label} ${percent(d.confidence)}`;
    box.append(text);
    return box;
  });
  // Small boxes go on top, so a large one can't block hovering over them.
  $("boxes").replaceChildren(...shown.map((d, i) => [area(d), boxes[i]]).sort((a, b) => b[0] - a[0]).map(([, b]) => b));
  hideOverlappingLabels();
}

// Where labels would overlap, keep the most confident one. Detections are in that order.
function hideOverlappingLabels() {
  for (const b of boxes) b.classList.remove("crowded");
  const kept = [], places = boxes.map((b) => b.firstChild.getBoundingClientRect());
  places.forEach((p, i) => {
    if (kept.some((k) => p.left < k.right && k.left < p.right && p.top < k.bottom && k.top < p.bottom)) boxes[i].classList.add("crowded");
    else kept.push(p);
  });
  const n = boxes.length - kept.length;
  $("crowded").textContent = `${n} overlapping label${n === 1 ? " is" : "s are"} hidden. Point at a box to see its label.`;
  $("crowded").hidden = !n;
}
new ResizeObserver(hideOverlappingLabels).observe($("frame"));

async function check(getPhoto) {
  if ($("choose").disabled) return; // one photo at a time
  for (const id of ["choose", "sample"]) $(id).disabled = true;
  $("results").hidden = $("error").hidden = true;
  $("status").textContent = "Loading the detector…";
  try {
    const blob = await getPhoto();
    const bitmap = await createImageBitmap(blob).catch(() => {
      throw new Error("This browser can't open that file. Try a JPEG or PNG. iPhone HEIC photos open in Safari.");
    });
    found = await detect(bitmap);
    bitmap.close();
    only = null;
    URL.revokeObjectURL(photoUrl);
    $("photo").src = photoUrl = URL.createObjectURL(blob);
    $("results").hidden = false;
    show();
  } catch (e) {
    $("status").textContent = "";
    $("error").textContent = `Couldn't check the photo: ${e.message}`;
    $("error").hidden = false;
  }
  for (const id of ["choose", "sample"]) $(id).disabled = false;
}

$("choose").onclick = () => $("file").click();
$("file").onchange = () => {
  const [file] = $("file").files;
  $("file").value = ""; // so choosing the same photo again still counts as a change
  if (file) check(async () => file);
};
$("sample").onclick = () => check(async () => {
  const response = await fetch("images/sample.jpg");
  if (!response.ok) throw new Error("the sample photo didn't download.");
  return response.blob();
});
$("confidence").oninput = show;

// Accept a drop anywhere: a missed drop would otherwise make the browser leave the page.
addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  $("drop").classList.remove("over");
  const [file] = e.dataTransfer.files;
  if (file) check(async () => file);
});

// Offline use. The page works the same without it, so a failure here isn't shown.
const worker = navigator.serviceWorker;
worker?.register("sw.js").catch((e) => console.warn("Offline use isn't available:", e));
worker?.addEventListener("message", (e) => { if (e.data === "detector-saved") showSaved(); });
function saveDetector() {
  worker?.ready.then((r) => r.active.postMessage("save-detector"));
}
function showSaved() {
  $("download").textContent = "The detector is saved on this device, so this works offline.";
}
globalThis.caches?.match("model/yolo26n.onnx").then((saved) => { if (saved) showSaved(); }).catch(() => {});

// Installing. Only some browsers offer a prompt; the others get the written steps.
let installPrompt;
const offerInstall = (prompt) => {
  installPrompt = prompt;
  $("install-button").hidden = !prompt;
  $("install-help").hidden = Boolean(prompt);
};
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offerInstall(e); });
$("install-button").onclick = () => { installPrompt.prompt(); offerInstall(null); }; // a prompt works only once
const getReady = () => {
  $("install").hidden = true;
  loadModel().catch(() => {}); // so the installed app is ready before its first offline use
};
addEventListener("appinstalled", getReady);
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) getReady();
