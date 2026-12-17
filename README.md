# Recneo

**Free, open-source, privacy-first camera EXIF photo frame, white border & 35mm film studio in your browser.**

Live Web App: **[https://recneo.com](https://recneo.com)**  
Languages: **[English](https://recneo.com/)** · **[日本語](https://recneo.com/ja/)** · **[한국어](https://recneo.com/ko/)**

<!-- Add 1–2 sample framed photos exported from Recneo (e.g., assets/preview.jpg) and uncomment below -->
<!-- ![Recneo EXIF Frame & 35mm Film Border Examples](./assets/preview.jpg) -->

## Why Recneo?

Photographers often rely on mobile-only apps to add clean white borders or camera EXIF frames—which frequently compress image quality, stamp watermarks, upload original photos to remote servers, or lock basic templates behind subscriptions.

Recneo brings gallery-grade photo framing to **any desktop or mobile browser**, running **100% locally on your device** with zero dependencies, zero server uploads, no watermarks, and full-resolution export.

## Core Feature: Camera EXIF Photo Frame Studio

Open **[recneo.com/photo-frame](https://recneo.com/photo-frame)** to frame your shots in seconds, or jump straight to a dedicated workflow:

- **[White Border for Instagram & Photos](https://recneo.com/white-border)** — Add clean White, Warm Paper, or Stone borders for Instagram `4:5`, `1:1`, `3:4`, `9:16`, or Original aspect ratios without cropping.
- **[Camera EXIF Frame Generator](https://recneo.com/exif-frame)** — Automatically reads local EXIF data (camera make/model, lens, focal length, aperture, shutter speed, and ISO) for Fujifilm, Leica, Sony, Ricoh GR, Canon, Nikon, Hasselblad, and smartphones—with manual text editing for film scans.
- **[35mm Film Border Generator](https://recneo.com/film-frame)** — Add authentic negative film borders (Kodak Portra 400, Ilford HP5, CineStill 800T, Fuji Pro 400H, Tri-X 400) with custom frame numbers—no Photoshop or paid PNG overlays needed.
- **7 Built-in Styles** — Minimal White, Classic EXIF, Cinematic `2.39:1`, 35mm Film, Editorial Mat, Frosted Glass, and Gallery Print.
- **Original Resolution Export** — Exports full-resolution lossless PNG and custom-quality JPEG directly in Safari, Chrome, Edge, or Firefox across macOS, Windows, iOS, and Android.

## Companion Local EXIF Utilities

Alongside framing, Recneo includes lossless binary metadata tools that keep your original image pixels and embedded ICC color profiles (`sRGB` / `Display P3`) untouched:

- **[Remove EXIF Data](https://recneo.com/remove-exif)** — Strip EXIF, GPS, XMP, and IPTC from JPEG, PNG, and WebP locally, with batch ZIP download.
- **[Remove GPS Location Only](https://recneo.com/remove-gps)** — Erase GPS latitude, longitude, and altitude while keeping camera, lens, aperture, shutter speed, ISO, date, and copyright metadata intact.
- **[EXIF Viewer & Metadata Editor](https://recneo.com/exif-editor)** — Inspect all embedded EXIF tags, search full metadata, and losslessly edit Date Taken, camera info, artist, or copyright directly in the browser.

## Privacy & Architecture

Everything runs strictly client-side in plain HTML, CSS, and vanilla JavaScript—easy to audit and self-host:

- **Zero runtime dependencies & zero build step** — No bundler, no frameworks, no backend server.
- **Zero uploads & zero trackers** — Photos never leave browser memory; inspect the source yourself.
- **Pure browser engines**:
  - `frame-studio.js` — Canvas 2D photo framing engine, 7 border templates, aspect-ratio padding, and trilingual UI (`en` / `ja` / `ko`).
  - `exif-engine.js` — Binary JPEG/PNG/WebP EXIF & GPS parser, lossless metadata stripper, EXIF writer, and built-in client-side ZIP packager.

### Project Structure

```text
.
├── index.html             # Landing page (English)
├── photo-frame.html       # All-in-one 7-template frame studio
├── white-border.html      # Instagram & photo white border tool
├── exif-frame.html        # Camera EXIF frame generator
├── film-frame.html        # 35mm film border generator
├── remove-exif.html       # Lossless EXIF / metadata remover (batch ZIP)
├── remove-gps.html        # GPS-only geotag remover
├── exif-editor.html       # EXIF viewer & lossless metadata editor
├── frame-studio.js        # Framing engine & EN/JA/KO studio UI
├── exif-engine.js         # Binary EXIF parser/writer/stripper & ZIP builder
├── ja/                    # Japanese localized pages (日本語)
├── ko/                    # Korean localized pages (한국어)
├── _headers               # Cloudflare Pages security & cache headers
├── robots.txt
├── sitemap.xml
└── llms.txt
```

## Run Locally / Self-Host

No `npm install` or build step required. Serve the repository root with any static file server (using clean URLs if supported):

```bash
# Using Node.js (supports clean extensionless URLs out of the box)
npx serve .

# Or using Python
python3 -m http.server 8000
```

> **Note:** Internal navigation uses clean extensionless routes (e.g. `/photo-frame`, `/white-border`, `/ja/white-border`), which work automatically on `npx serve .`, Cloudflare Pages, Netlify, and Vercel. When using `python3 -m http.server`, open pages with `.html` (e.g. `/photo-frame.html`).

## Contributing & Camera Support

Want a new border preset, film stock style, localization improvement, or noticed a quirk with a specific camera's EXIF tags? Feel free to open an [Issue](https://github.com/nextdiy/recneo-photo-frame/issues) or submit a Pull Request.

## License

[MIT](./LICENSE)
