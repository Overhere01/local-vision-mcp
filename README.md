The web page for [local-vision-mcp](https://github.com/Overhere01/local-vision-mcp), published with GitHub Pages at https://overhere01.github.io/local-vision-mcp/.

- Preview: `python3 -m http.server`, then open http://localhost:8000
- Test: `node --test detect.test.mjs`

It's an installable app (`manifest.webmanifest`) that works offline (`sw.js`). If you change the model or the `.wasm` file, raise the number in `DETECTOR` in `sw.js`, or returning visitors keep the old one.

Third-party files and their licenses are listed in [vendor/README.md](vendor/README.md).
