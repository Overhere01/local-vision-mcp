ONNX Runtime Web 1.31.1 (MIT, © Microsoft Corporation), copied unchanged from the `onnxruntime-web` npm package except for the source map comment. It runs the model on the try-it page.

`../model/yolo26n.onnx` is Ultralytics YOLO26n (AGPL-3.0), exported with:

```python
YOLO("yolo26n.pt").export(format="onnx", imgsz=640, dynamic=True, simplify=False, opset=17, end2end=True)
```

`../images/sample.jpg` is the sample photo from the Ultralytics package (AGPL-3.0).
