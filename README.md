# [Recneo](https://recneo.com)

### Add white borders, camera EXIF frames, and 35mm film borders to photos in your browser.

MIT License · [English](https://recneo.com/) · [日本語](https://recneo.com/ja/) · [한국어](https://recneo.com/ko/)

![Recneo photo frame studio](./assets/preview.jpg)

## What is Recneo?

Recneo is a small, open-source browser studio for framing photos and managing EXIF metadata locally, without installing an app or uploading files to a server.

It started from a simple annoyance: putting a clean white border or camera settings frame on a photo before posting usually meant using a mobile app that compresses the image, adds a watermark, or locks basic layouts behind a subscription.

## Photo frames, white borders, and 35mm film borders

The main tool is the [Photo Frame Generator](https://recneo.com/photo-frame), which includes seven layouts (Minimal White, Classic EXIF, Cinematic 2.39:1, 35mm Film, Editorial Mat, Frosted Glass, and Gallery Print) and exports at original resolution.

If you want to go straight into a single workflow, there are dedicated pages to [add a white border to photos](https://recneo.com/white-border) for Instagram (`4:5`, `1:1`, `3:4`, `9:16`, or original ratio without cropping), build a [camera EXIF frame](https://recneo.com/exif-frame) with automatic Fujifilm, Leica, Sony, Ricoh GR, Canon, Nikon, or phone shooting parameters, or wrap shots in a [35mm film border](https://recneo.com/film-frame) like Kodak Portra 400, Ilford HP5, and CineStill 800T.

When a photo includes EXIF data, Recneo reads the camera model, lens, focal length, aperture, shutter speed, and ISO locally so you can print them cleanly in the margin, or type custom text for film scans.

## EXIF viewer, EXIF editor, and metadata removal

EXIF metadata is useful when you want to display how a photo was shot, and risky when it quietly leaves your GPS location or device details inside a public upload.

Because Recneo already parses EXIF bytes in the browser, it also includes a standalone [EXIF viewer and EXIF editor](https://recneo.com/exif-editor) for inspecting full metadata tags and editing fields like Date Taken, camera info, or copyright.

When you just want to clean files before sharing, you can [clear and remove EXIF data](https://recneo.com/remove-exif) (including GPS, XMP, and IPTC, with batch ZIP download) or [remove GPS location from photos](https://recneo.com/remove-gps) while keeping your camera and lens settings intact.

Unlike canvas-based tools that re-encode the image, the EXIF viewer, editor, and remover modify JPEG and PNG binary segments directly so your original pixels and ICC color profiles stay untouched.

## Does anything ever get uploaded?

No. Everything runs inside your browser using plain HTML, CSS, and two vanilla JavaScript files (`frame-studio.js` and `exif-engine.js`). There is no backend, no account system, and no analytics script. You can verify this by reading the source here or watching your browser's Network tab while using the site.

## Any caveats?

Framing a photo renders a new image on an HTML5 canvas, so JPEG exports will re-encode at the quality level you pick (choose PNG if you want lossless output). Only the standalone EXIF remover and editor operate losslessly on the original file bytes.

Because everything runs locally in browser memory, exporting very large batches of high-megapixel photos on mobile devices can be limited by available RAM.

Supported input formats are JPEG, PNG, and WebP. Camera RAW files (`.ARW`, `.CR3`, `.RAF`, `.DNG`) need to be exported to JPEG or PNG first.

## Running it locally

There is nothing to install or build. Serve the repository root with any static server:

    npx serve .

`npx serve .` handles clean routes like `/photo-frame`, `/white-border`, and `/remove-exif` automatically. If you use `python3 -m http.server 8000`, open the `.html` files directly.

## Feedback

If a camera's EXIF tags parse strangely, or you'd like to suggest another film border or aspect ratio, feel free to open an [issue](https://github.com/nextdiy/recneo-photo-frame/issues).
