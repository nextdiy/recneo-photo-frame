# Recneo

A small browser studio for adding white borders, camera EXIF frames, and 35mm film borders to photos, plus a few local EXIF tools for privacy.

Try it live: **https://recneo.com** ([日本語](https://recneo.com/ja/) · [한국어](https://recneo.com/ko/))

![Recneo photo frame studio](./assets/preview.jpg)

## Why I built this

I got tired of jumping through hoops just to put a clean white border or camera settings frame on a photo before posting it. Most mobile apps either crush image quality, lock basic borders behind a subscription, or upload full-res photos to someone else's server.

So I built Recneo to run completely inside the browser. Drop a photo in, tweak the border, and export at original resolution. Your files stay on your device, with no login, no watermark, and no trackers.

## What's in here

The main tool is the **[Photo Frame Studio](https://recneo.com/photo-frame)** with 7 templates (Minimal White, Classic EXIF, Cinematic 2.39:1, 35mm Film, Editorial Mat, Frosted Glass, and Gallery Print). If you just want one specific workflow without clicking around:

- [White border for Instagram & photos](https://recneo.com/white-border): pad photos to `4:5`, `1:1`, `3:4`, `9:16`, or keep the original aspect ratio without cropping.
- [Camera EXIF frame](https://recneo.com/exif-frame): reads camera model, lens, focal length, aperture, shutter speed, and ISO locally (works with Fujifilm, Leica, Sony, Ricoh GR, Canon, Nikon, phones, or manual text for film scans).
- [35mm film border](https://recneo.com/film-frame): negative borders like Portra 400, Ilford HP5, CineStill 800T, Fuji Pro 400H, and Tri-X 400 with editable frame numbers.

Since I was already parsing EXIF bytes locally, I added a few lightweight metadata tools alongside it:

- [Remove EXIF](https://recneo.com/remove-exif): strips EXIF, GPS, XMP, and IPTC from JPEG/PNG/WebP without re-encoding pixels or touching ICC color profiles (supports batch ZIP export).
- [Remove GPS only](https://recneo.com/remove-gps): wipes location coordinates while keeping your camera and lens settings intact.
- [EXIF viewer & editor](https://recneo.com/exif-editor): browse all metadata tags, fix Date Taken or copyright fields, and save changes losslessly.

## How it works

It's intentionally simple: plain HTML, CSS, and two vanilla JavaScript files. No framework, no bundler, no backend, and no analytics.

- `frame-studio.js` handles the Canvas 2D rendering, border templates, aspect-ratio padding, and EN/JA/KO UI.
- `exif-engine.js` does binary JPEG/PNG/WebP EXIF parsing, lossless stripping/writing, and client-side ZIP packaging.

If you're skeptical about the "no uploads" claim (which you should be for any privacy tool), feel free to read the code here or keep the browser Network tab open while using it.

## Run it locally

Nothing to install or build. Just serve the folder with any static server:

```bash
npx serve .
```

`npx serve .` handles clean URLs like `/photo-frame` and `/white-border` automatically, matching Cloudflare Pages. If you prefer `python3 -m http.server 8000`, open the `.html` paths directly.

## Feedback & PRs

If a specific camera's EXIF tags look off, or you'd like another film border or aspect ratio, open an [issue](https://github.com/nextdiy/recneo-photo-frame/issues) or send a PR.

MIT licensed. See [LICENSE](./LICENSE).
