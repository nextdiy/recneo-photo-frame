# [Recneo](https://recneo.com)

### Free, browser-local studio for photo frames, social layouts, screenshot redaction, and lossless EXIF / C2PA metadata cleanup.

MIT License · README: English · [日本語](./README.ja.md) · [한국어](./README.ko.md)

![Recneo photo frame studio](./assets/preview.jpg)

## What is Recneo?

Recneo is a small, open-source browser studio for framing photos, preparing social layouts, redacting screenshots, and managing image metadata locally—without installing an app or uploading files to a server.

It started from a simple annoyance: putting a clean white border or camera settings frame on a photo before posting usually meant using a mobile app that compresses the image, adds a watermark, or locks basic layouts behind a subscription.

## Photo frames, white borders, and 35mm film borders

The main tool is the [Photo Frame Generator](https://recneo.com/photo-frame), which includes seven layouts (Minimal White, Classic EXIF, Cinematic 2.39:1, 35mm Film, Editorial Mat, Frosted Glass, and Gallery Print) and exports at original resolution.

If you want to go straight into a single workflow, there are dedicated pages to [add a white border to photos](https://recneo.com/white-border) for Instagram (`4:5`, `1:1`, `3:4`, `9:16`, or original ratio without cropping), build a [camera EXIF frame](https://recneo.com/exif-frame) with automatic Fujifilm, Leica, Sony, Ricoh GR, Hasselblad, Canon, Nikon, or phone shooting parameters, or wrap shots in a [35mm film border](https://recneo.com/film-frame) like Kodak Portra 400, Ilford HP5, and CineStill 800T.

When a photo includes EXIF data, Recneo reads the camera model, lens, focal length, aperture, shutter speed, and ISO locally so you can print them cleanly in the margin, or type custom text for film scans.

## Combining photos and splitting grids / carousels

For multi-photo posts and panoramic layouts without cropping surprises:

- [Combine Photos Side by Side](https://recneo.com/combine-photos) merges up to 20 photos horizontally, vertically, or into 2-to-4-column grids with adjustable gaps, white borders or transparent PNG/WebP backgrounds, per-photo rotate/flip/drag-reorder, undo/redo, and optional EXIF removal.
- [Image Splitter & Instagram Grid / Carousel Maker](https://recneo.com/split-image) cuts a photo into `3×3` grids, `2×2` squares, `1×3` banners, halves, or seamless 2-to-6-slide panorama carousels (`4:5`, `3:4`, `1:1`, `9:16`) with pan-and-zoom framing, reverse profile numbering, single-tile or ZIP export, and optional EXIF removal.

## EXIF, GPS, AI / C2PA metadata, and screenshot redaction

Metadata is useful when you want to display how a photo was shot, and risky when it quietly leaves your GPS coordinates, device IDs, or embedded generation prompts inside a public upload.

- [EXIF Viewer & Photo Metadata Editor](https://recneo.com/exif-editor) lets you search and inspect full metadata tags and edit fields like Date Taken, camera info, artist, or copyright locally.
- [Remove EXIF Data](https://recneo.com/remove-exif) strips EXIF, GPS, XMP, IPTC, and text comments across JPEG, PNG, and WebP files with batch ZIP download.
- [Remove Location & GPS from Photo](https://recneo.com/remove-gps) clears GPS latitude, longitude, and altitude while keeping your camera, lens, and exposure settings intact.
- [AI Metadata Remover & C2PA Cleaner](https://recneo.com/ai-metadata-remover) inspects and strips C2PA Content Credentials (JPEG APP11, PNG `caBX`, WebP C2PA), IPTC `DigitalSourceType` AI tags, Stable Diffusion / ComfyUI / Midjourney PNG prompts, and NovelAI alpha-channel stealth metadata—with an option to keep normal camera EXIF and export batches as ZIP.
- [Redact, Censor & Pixelate Image](https://recneo.com/redact-image) auto-detects text blocks in screenshots for one-click blackouts, supports irreversible solid, clean-erase, and noise fills (with anti-width jitter to resist AI reconstruction) as well as face/plate censoring, and automatically strips EXIF, GPS, and device IDs on export.

Unlike canvas-based tools that re-encode the image, the EXIF viewer, editor, EXIF/GPS removers, and standard C2PA/metadata cleaners modify JPEG, PNG, and WebP binary segments directly so your original pixels and ICC color profiles (`sRGB` / `Display P3`) stay untouched.

## Does anything ever get uploaded?

No. Every image stays strictly inside your browser, processed by plain HTML, CSS, and five vanilla JavaScript engines (`frame-studio.js`, `exif-engine.js`, `combine-engine.js`, `split-engine.js`, and `redact-engine.js`). There is no backend, no server-side image storage, and no account system. You can inspect the source here or watch your browser's Network tab while editing to confirm zero image data leaves your device.

## Any caveats?

Framing, combining, splitting, and redacting render a new image on an HTML5 canvas, so JPEG exports will re-encode at the quality level you pick (choose PNG if you want lossless output). Only the standalone metadata removers and EXIF editor operate losslessly on the original file bytes (except cleaning NovelAI alpha-channel stealth data, which updates alpha-channel pixels in PNG).

Because everything runs locally in browser memory, exporting very large batches of high-megapixel photos on mobile devices can be limited by available RAM.

Supported input formats are JPEG, PNG, and WebP. Camera RAW files (`.ARW`, `.CR3`, `.RAF`, `.DNG`) need to be exported to JPEG or PNG first.

## Running it locally

There is nothing to install or build. Serve the repository root with any static server:

    npx serve .

`npx serve .` handles clean routes like `/photo-frame`, `/white-border`, `/redact-image`, and `/remove-exif` automatically. If you use `python3 -m http.server 8000`, open the `.html` files directly.

## Feedback

If a camera's EXIF tags parse strangely, or you'd like to suggest another film border, layout, or metadata format, feel free to open an [issue](https://github.com/nextdiy/recneo-photo-frame/issues).
