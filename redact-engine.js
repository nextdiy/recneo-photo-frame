/**
 * Recneo Local Image Redaction Engine (Zero-Dependency, 100% Client-Side)
 * - Fast morphological edge-based text-block detector for screenshots (EN / ZH / JA / KO, light & dark UI)
 * - Anti-AI irreversible redaction modes: Solid Black, Clean Erase (auto background fill), Crypto Noise
 * - Optional Anti-Width-Inference padding to defeat exact character-width guessing
 * - Legacy Pixelate & Blur modes (flagged with AI-reconstruction warning)
 * - Clean full-resolution Canvas flattening + binary metadata stripping via RecneoExif
 */
(function (global) {
  'use strict';

  const AI_SAFE_MODES = new Set(['solid', 'clean', 'noise']);

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function randomInt(min, max) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return min + (buf[0] % (max - min + 1));
    }
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function makeWidthJitter(boxW, boxH) {
    // Deterministic-per-mask random horizontal expansion to defeat exact text-width inference
    const base = Math.max(4, Math.round(boxH * 0.25));
    const maxExtra = Math.min(28, Math.max(10, Math.round(boxH * 0.9)));
    return {
      left: randomInt(base, maxExtra),
      right: randomInt(base, maxExtra),
      top: Math.max(2, Math.round(boxH * 0.08)),
      bottom: Math.max(2, Math.round(boxH * 0.08))
    };
  }

  // =========================================================================
  // 1. ZERO-MODEL SCREENSHOT TEXT-BLOCK DETECTOR (Works on Light & Dark UI)
  // =========================================================================
  function detectTextBlocks(source, options = {}) {
    const srcW = source.naturalWidth || source.width;
    const srcH = source.naturalHeight || source.height;
    if (!srcW || !srcH) return [];

    const sensitivity = options.sensitivity || 'standard'; // 'fine' | 'standard' | 'coarse'
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    // Step 1: Luminance map
    const lum = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
      lum[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    }

    // Step 2: Horizontal gradient (vertical strokes dominate text glyphs across EN/ZH/JA/KO)
    const edgeThresh = sensitivity === 'fine' ? 20 : (sensitivity === 'coarse' ? 32 : 25);
    const edge = new Uint8Array(w * h);

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
        const gy = Math.abs(lum[idx + w] - lum[idx - w]);
        // Text has strong horizontal gradient; reject pure horizontal divider lines (gy >> gx)
        if (gx >= edgeThresh && gx >= gy * 0.45) {
          edge[idx] = 1;
        }
      }
    }

    // Step 3: Suppress tall continuous vertical borders/dividers (taller than max character stroke)
    const maxStrokeRun = Math.max(24, Math.round(h * 0.055));
    for (let x = 0; x < w; x++) {
      let runStart = -1;
      for (let y = 0; y <= h; y++) {
        const on = y < h && edge[y * w + x] === 1;
        if (on) {
          if (runStart === -1) runStart = y;
        } else if (runStart !== -1) {
          if (y - runStart > maxStrokeRun) {
            for (let k = runStart; k < y; k++) edge[k * w + x] = 0;
          }
          runStart = -1;
        }
      }
    }

    // Also suppress long continuous solid horizontal spans (box borders / progress bars)
    const maxHorizRun = Math.max(26, Math.round(w * 0.045));
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let runStart = -1;
      for (let x = 0; x <= w; x++) {
        const on = x < w && edge[row + x] === 1;
        if (on) {
          if (runStart === -1) runStart = x;
        } else if (runStart !== -1) {
          if (x - runStart > maxHorizRun) {
            for (let k = runStart; k < x; k++) edge[row + k] = 0;
          }
          runStart = -1;
        }
      }
    }

    // Step 4: Fast 1D horizontal dilation to connect letters into words/phrases
    const rx = sensitivity === 'fine' ? 4 : (sensitivity === 'coarse' ? 12 : 7);
    const dilH = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let count = 0;
      for (let x = 0; x < w; x++) {
        if (x + rx < w) count += edge[row + x + rx];
        if (x - rx - 1 >= 0) count -= edge[row + x - rx - 1];
        if (x === 0) {
          count = 0;
          for (let k = 0; k <= Math.min(w - 1, rx); k++) count += edge[row + k];
        }
        if (count > 0) dilH[row + x] = 1;
      }
    }

    // Tiny vertical dilation (ry = 1) to close diacritics/CJK stroke breaks
    const mask = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (dilH[row + x] || dilH[row - w + x] || dilH[row + w + x]) {
          mask[row + x] = 1;
        }
      }
    }

    // Step 5: Connected component labeling (BFS)
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    const rawBoxes = [];

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const startIdx = y * w + x;
        if (!mask[startIdx] || visited[startIdx]) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = startIdx;
        visited[startIdx] = 1;

        let minX = x, maxX = x, minY = y, maxY = y;
        let edgeCount = 0;
        let areaCount = 0;

        while (head < tail) {
          const cur = queue[head++];
          const cy = (cur / w) | 0;
          const cx = cur - cy * w;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          if (edge[cur]) edgeCount++;
          areaCount++;

          // 4-connected neighbors
          if (cx + 1 < w && mask[cur + 1] && !visited[cur + 1]) {
            visited[cur + 1] = 1;
            queue[tail++] = cur + 1;
          }
          if (cx - 1 >= 0 && mask[cur - 1] && !visited[cur - 1]) {
            visited[cur - 1] = 1;
            queue[tail++] = cur - 1;
          }
          if (cy + 1 < h && mask[cur + w] && !visited[cur + w]) {
            visited[cur + w] = 1;
            queue[tail++] = cur + w;
          }
          if (cy - 1 >= 0 && mask[cur - w] && !visited[cur - w]) {
            visited[cur - w] = 1;
            queue[tail++] = cur - w;
          }
        }

        // Trim dilation overhang horizontally so box hugs actual strokes cleanly
        const trimX = Math.max(1, Math.floor(rx * 0.65));
        const bx1 = clamp(minX + trimX, 0, w - 1);
        const bx2 = clamp(maxX - trimX, bx1 + 1, w - 1);
        const by1 = clamp(minY + 1, 0, h - 1);
        const by2 = clamp(maxY - 1, by1 + 1, h - 1);

        const bw = bx2 - bx1 + 1;
        const bh = by2 - by1 + 1;

        if (bw < 10 || bh < 6) continue;
        if (bh > Math.max(90, h * 0.14)) continue;
        if (bw * bh > w * h * 0.15) continue;

        rawBoxes.push({ x: bx1, y: by1, w: bw, h: bh, edgeCount });
      }
    }

    // Step 6: Split accidentally vertically-merged multi-line blocks using horizontal projection valleys
    const splitBoxes = [];
    for (const b of rawBoxes) {
      if (b.h > 26) {
        const rowCounts = new Uint16Array(b.h);
        for (let dy = 0; dy < b.h; dy++) {
          const row = (b.y + dy) * w;
          let c = 0;
          for (let dx = 0; dx < b.w; dx++) {
            if (edge[row + b.x + dx]) c++;
          }
          rowCounts[dy] = c;
        }
        let lineStart = -1;
        for (let dy = 0; dy <= b.h; dy++) {
          const active = dy < b.h && rowCounts[dy] >= 2;
          if (active && lineStart === -1) {
            lineStart = dy;
          } else if (!active && lineStart !== -1) {
            const lh = dy - lineStart;
            if (lh >= 6) {
              // Tighten horizontal bounds for this sub-line
              let lx1 = b.x + b.w, lx2 = b.x;
              let lEdges = 0;
              for (let ry = lineStart; ry < dy; ry++) {
                const row = (b.y + ry) * w;
                for (let dx = 0; dx < b.w; dx++) {
                  if (edge[row + b.x + dx]) {
                    const gx = b.x + dx;
                    if (gx < lx1) lx1 = gx;
                    if (gx > lx2) lx2 = gx;
                    lEdges++;
                  }
                }
              }
              if (lx2 > lx1) {
                splitBoxes.push({
                  x: lx1,
                  y: b.y + lineStart,
                  w: lx2 - lx1 + 1,
                  h: lh,
                  edgeCount: lEdges
                });
              }
            }
            lineStart = -1;
          }
        }
      } else {
        splitBoxes.push(b);
      }
    }

    // Step 7: Filter boxes by text-like stroke density & shape
    const filtered = [];
    for (const b of splitBoxes) {
      if (b.w < 12 || b.h < 6) continue;
      if (b.h > 58) continue;
      const density = b.edgeCount / (b.w * b.h);
      if (density < 0.06 || density > 0.78) continue;
      if (b.edgeCount < 14) continue;
      // Reject nearly square tiny icons unless they have rich internal text strokes
      if (b.w < b.h * 0.9 && b.w < 26) continue;
      filtered.push(b);
    }

    // Step 8: Merge closely adjacent fragments on the same baseline
    filtered.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const mergeGap = sensitivity === 'fine' ? 3 : (sensitivity === 'coarse' ? 14 : 7);
    const merged = [];
    for (const box of filtered) {
      let didMerge = false;
      for (let i = merged.length - 1; i >= 0; i--) {
        const m = merged[i];
        const overlapY = Math.min(m.y + m.h, box.y + box.h) - Math.max(m.y, box.y);
        const minH = Math.min(m.h, box.h);
        if (overlapY >= minH * 0.55) {
          const horizGap = Math.max(box.x - (m.x + m.w), m.x - (box.x + box.w));
          if (horizGap <= mergeGap) {
            const nx1 = Math.min(m.x, box.x);
            const ny1 = Math.min(m.y, box.y);
            const nx2 = Math.max(m.x + m.w, box.x + box.w);
            const ny2 = Math.max(m.y + m.h, box.y + box.h);
            m.x = nx1;
            m.y = ny1;
            m.w = nx2 - nx1;
            m.h = ny2 - ny1;
            m.edgeCount += box.edgeCount;
            didMerge = true;
            break;
          }
        }
      }
      if (!didMerge) merged.push({ ...box });
    }

    // Step 9: Map back to original image pixel space with clean padding
    const inv = 1 / scale;
    const result = [];
    let idCounter = 1;
    for (const m of merged) {
      const padX = Math.max(3, Math.round(m.h * 0.18 * inv));
      const padY = Math.max(2, Math.round(m.h * 0.14 * inv));
      const ox = clamp(Math.round(m.x * inv) - padX, 0, srcW - 1);
      const oy = clamp(Math.round(m.y * inv) - padY, 0, srcH - 1);
      const ox2 = clamp(Math.round((m.x + m.w) * inv) + padX, ox + 1, srcW);
      const oy2 = clamp(Math.round((m.y + m.h) * inv) + padY, oy + 1, srcH);
      const ow = ox2 - ox;
      const oh = oy2 - oy;
      result.push({
        id: `auto-${idCounter++}`,
        x: ox,
        y: oy,
        w: ow,
        h: oh,
        source: 'auto',
        jitter: makeWidthJitter(ow, oh)
      });
    }

    // Sort top-to-bottom, left-to-right
    result.sort((a, b) => {
      if (Math.abs(a.y - b.y) < Math.min(a.h, b.h) * 0.5) return a.x - b.x;
      return a.y - b.y;
    });
    return result;
  }

  // =========================================================================
  // 2. AUTO BACKGROUND COLOR SAMPLER (For "Clean Erase" Irreversible Fill)
  // =========================================================================
  function sampleSurroundingColor(ctx, imgW, imgH, x, y, w, h) {
    const pad = 3;
    const sx = clamp(Math.floor(x - pad), 0, imgW - 1);
    const sy = clamp(Math.floor(y - pad), 0, imgH - 1);
    const ex = clamp(Math.ceil(x + w + pad), sx + 1, imgW);
    const ey = clamp(Math.ceil(y + h + pad), sy + 1, imgH);
    const rw = ex - sx;
    const rh = ey - sy;

    const patch = ctx.getImageData(sx, sy, rw, rh).data;
    const rs = [], gs = [], bs = [];

    const pushPx = (px, py) => {
      const idx = (py * rw + px) * 4;
      if (patch[idx + 3] < 200) return;
      rs.push(patch[idx]);
      gs.push(patch[idx + 1]);
      bs.push(patch[idx + 2]);
    };

    const stepX = Math.max(1, Math.floor(rw / 24));
    const stepY = Math.max(1, Math.floor(rh / 12));

    // Sample top & bottom rings
    for (let px = 0; px < rw; px += stepX) {
      pushPx(px, 0);
      if (rh > 1) pushPx(px, rh - 1);
    }
    // Sample left & right rings
    for (let py = 1; py < rh - 1; py += stepY) {
      pushPx(0, py);
      if (rw > 1) pushPx(rw - 1, py);
    }

    if (!rs.length) return '#F6F5F2';
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const mid = rs.length >> 1;
    return `rgb(${rs[mid]}, ${gs[mid]}, ${bs[mid]})`;
  }

  // =========================================================================
  // 3. IRREVERSIBLE & LEGACY MASK RENDERING
  // =========================================================================
  function getEffectiveRect(mask, imgW, imgH, useAntiWidth) {
    let x = mask.x;
    let y = mask.y;
    let w = mask.w;
    let h = mask.h;

    if (useAntiWidth && mask.jitter) {
      x -= mask.jitter.left;
      w += mask.jitter.left + mask.jitter.right;
      y -= mask.jitter.top;
      h += mask.jitter.top + mask.jitter.bottom;
    }

    const x1 = clamp(Math.round(x), 0, imgW - 1);
    const y1 = clamp(Math.round(y), 0, imgH - 1);
    const x2 = clamp(Math.round(x + w), x1 + 1, imgW);
    const y2 = clamp(Math.round(y + h), y1 + 1, imgH);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  function applySolidNoise(ctx, x, y, w, h, seed) {
    // High-entropy irreversible random static blocks (zero bits of source image remain)
    const cell = Math.max(4, Math.min(10, Math.round(Math.min(w, h) / 5)));
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    const total = cols * rows;

    // Use deterministic PRNG seeded per mask for non-flickering preview,
    // or true crypto randomness on final export!
    let randBytes;
    if (seed === null && typeof crypto !== 'undefined' && crypto.getRandomValues) {
      randBytes = new Uint8Array(total);
      for (let off = 0; off < total; off += 65536) {
        crypto.getRandomValues(randBytes.subarray(off, Math.min(total, off + 65536)));
      }
    } else {
      randBytes = new Uint8Array(total);
      let s = (seed || 0x9E3779B9) >>> 0;
      for (let i = 0; i < total; i++) {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        randBytes[i] = (s >>> 24) & 0xFF;
      }
    }

    let k = 0;
    for (let r = 0; r < rows; r++) {
      const py = y + r * cell;
      const ph = Math.min(cell, y + h - py);
      for (let c = 0; c < cols; c++) {
        const px = x + c * cell;
        const pw = Math.min(cell, x + w - px);
        const v = 22 + Math.round((randBytes[k++] / 255) * 195);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(px, py, pw, ph);
      }
    }
  }

  function applyPixelate(ctx, srcCanvas, x, y, w, h, blockSize) {
    const size = Math.max(6, Math.round(blockSize || 16));
    const sw = Math.max(1, Math.round(w / size));
    const sh = Math.max(1, Math.round(h / size));
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(srcCanvas, x, y, w, h, 0, 0, sw, sh);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, sw, sh, x, y, w, h);
    ctx.restore();
  }

  function applyBlur(ctx, srcCanvas, x, y, w, h, radius) {
    const r = Math.max(4, Math.round(radius || 14));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    // Draw padded region with CSS canvas blur filter so edges don't bleed transparent halos
    const pad = r * 2;
    const sx = clamp(x - pad, 0, srcCanvas.width);
    const sy = clamp(y - pad, 0, srcCanvas.height);
    const ex = clamp(x + w + pad, 0, srcCanvas.width);
    const ey = clamp(y + h + pad, 0, srcCanvas.height);
    ctx.filter = `blur(${r}px)`;
    ctx.drawImage(srcCanvas, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
    ctx.filter = 'none';
    ctx.restore();
  }

  /**
   * Render all masks onto a clean full-resolution Canvas (flattening original pixels).
   * When options.forExport === true, Crypto Noise uses fresh crypto.getRandomValues entropy.
   */
  function renderRedactedCanvas(source, masks, options = {}) {
    const w = source.naturalWidth || source.width;
    const h = source.naturalHeight || source.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);

    // Keep pristine source copy for pixelate/blur reference & background sampling
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
    baseCtx.drawImage(source, 0, 0, w, h);

    const globalAntiWidth = !!options.antiWidth;
    const solidColor = options.solidColor || '#0E0E0E';
    const intensity = options.intensity || 16;
    const forExport = !!options.forExport;

    for (const m of masks) {
      const mode = m.mode || options.mode || 'solid';
      const useJitter = globalAntiWidth && (mode === 'solid' || mode === 'noise' || mode === 'clean');
      const rect = getEffectiveRect(m, w, h, useJitter);

      if (mode === 'solid') {
        ctx.fillStyle = m.color || solidColor;
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      } else if (mode === 'clean') {
        const bg = sampleSurroundingColor(baseCtx, w, h, rect.x, rect.y, rect.w, rect.h);
        ctx.fillStyle = bg;
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      } else if (mode === 'noise') {
        applySolidNoise(ctx, rect.x, rect.y, rect.w, rect.h, forExport ? null : (m.seed || 1337));
      } else if (mode === 'pixelate') {
        applyPixelate(ctx, baseCanvas, rect.x, rect.y, rect.w, rect.h, intensity);
      } else if (mode === 'blur') {
        applyBlur(ctx, baseCanvas, rect.x, rect.y, rect.w, rect.h, intensity);
      }
    }

    return canvas;
  }

  /**
   * Export flattened image blob; strips all EXIF/GPS/PNG metadata by default,
   * or re-embeds original EXIF fields if options.removeExif === false.
   */
  async function exportCleanImage(source, masks, options = {}) {
    const format = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const quality = options.quality || 0.94;
    const removeExif = options.removeExif !== false;
    const canvas = renderRedactedCanvas(source, masks, { ...options, forExport: true });

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
        format,
        format === 'image/jpeg' ? quality : undefined
      );
    });

    const buf = await blob.arrayBuffer();
    const targetDpi = Number(options.targetDpi) || 0;

    if (global.RecneoExif) {
      let outBytes = null;
      let exifRemoved = true;

      if (!removeExif && options.sourceMeta && typeof global.RecneoExif.writeImageExif === 'function') {
        const m = options.sourceMeta;
        const fields = m.fields || m;
        const edits = {
          make: fields.make || '',
          model: fields.model || '',
          lensModel: fields.lensModel || '',
          software: fields.software || '',
          dateTimeOriginal: fields.dateTimeOriginal || fields.dateTime || '',
          artist: fields.artist || '',
          copyright: fields.copyright || '',
          description: fields.description || '',
          focalLength: fields.focalLength,
          focalLength35: fields.focalLength35,
          fNumber: fields.fNumber,
          exposureTime: fields.exposureTime,
          iso: fields.iso,
          gpsLat: m.gps ? m.gps.latitude : fields.gpsLat,
          gpsLng: m.gps ? m.gps.longitude : fields.gpsLng
        };
        const written = global.RecneoExif.writeImageExif(buf, edits);
        if (written && written.bytes) {
          outBytes = written.bytes;
          exifRemoved = false;
        }
      }

      if (!outBytes && typeof global.RecneoExif.stripImageMetadata === 'function') {
        const stripped = global.RecneoExif.stripImageMetadata(buf);
        if (stripped && stripped.bytes) {
          outBytes = stripped.bytes;
          exifRemoved = true;
        }
      }

      if (outBytes && targetDpi > 0 && typeof global.RecneoExif.writeImageDpi === 'function') {
        const dpiRes = global.RecneoExif.writeImageDpi(
          outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength),
          targetDpi,
          targetDpi,
          { skipExifInject: exifRemoved }
        );
        if (dpiRes && dpiRes.bytes) outBytes = dpiRes.bytes;
      }

      if (outBytes) {
        return {
          blob: new Blob([outBytes], { type: format }),
          width: canvas.width,
          height: canvas.height,
          bytes: outBytes.byteLength,
          mime: format,
          exifRemoved,
          dpi: targetDpi || null
        };
      }
    }

    return {
      blob,
      width: canvas.width,
      height: canvas.height,
      bytes: buf.byteLength,
      mime: format,
      exifRemoved: removeExif,
      dpi: null
    };
  }

  // =========================================================================
  // 4. BUILT-IN REALISTIC DEMO SCREENSHOT GENERATOR (With Synthetic EXIF/GPS)
  // =========================================================================
  async function createDemoScreenshotBuffer() {
    const W = 1280;
    const H = 840;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // macOS / Web app clean light UI background
    ctx.fillStyle = '#F6F5F2';
    ctx.fillRect(0, 0, W, H);

    // Card container
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(88, 68, W - 176, H - 136);
    ctx.strokeStyle = '#E6E4DF';
    ctx.lineWidth = 2;
    ctx.strokeRect(88, 68, W - 176, H - 136);

    // Window header bar
    ctx.fillStyle = '#FAF9F7';
    ctx.fillRect(89, 69, W - 178, 56);
    ctx.strokeStyle = '#E6E4DF';
    ctx.beginPath();
    ctx.moveTo(88, 125);
    ctx.lineTo(W - 88, 125);
    ctx.stroke();

    // Window traffic lights
    ['#E57373', '#FFD54F', '#81C784'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(124 + i * 22, 97, 6, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#787672';
    ctx.font = '500 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Account & Billing Receipt — Example Screenshot', 210, 102);

    // Main title
    ctx.fillStyle = '#0E0E0E';
    ctx.font = '600 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Order Confirmation #RC-98412-US', 140, 198);

    ctx.fillStyle = '#787672';
    ctx.font = '400 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Click any detected text box below to apply irreversible Anti-AI redaction.', 140, 234);

    // Divider
    ctx.strokeStyle = '#E6E4DF';
    ctx.beginPath();
    ctx.moveTo(140, 264);
    ctx.lineTo(W - 140, 264);
    ctx.stroke();

    // Sensitive rows
    const rows = [
      ['Account Holder', 'Elena Vance'],
      ['Email Address', 'elena.vance@studio-mail.example'],
      ['Phone Number', '+1 (415) 890-4421'],
      ['Shipping Address', '742 Evergreen Terrace, Apt 4B, San Francisco, CA 94107'],
      ['API Access Token', 'recneo_demo_token_9482a7f1c0e8b3d2'],
      ['Device Hardware ID', 'IPHONE16PRO-A9F2-8841-D30C'],
      ['Payment Method', 'Visa ending in 4242 · Auth Code 883910'],
      ['Status', 'Paid · $149.00 USD · Dec 21, 2026']
    ];

    let y = 322;
    for (const [label, value] of rows) {
      ctx.fillStyle = '#787672';
      ctx.font = '500 17px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.fillText(label, 140, y);

      ctx.fillStyle = '#0E0E0E';
      ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(value, 390, y);

      ctx.strokeStyle = '#F0EFEA';
      ctx.beginPath();
      ctx.moveTo(140, y + 20);
      ctx.lineTo(W - 140, y + 20);
      ctx.stroke();
      y += 54;
    }

    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.94));
    let buffer = await blob.arrayBuffer();

    // Inject realistic synthetic EXIF + GPS + Device tag so user sees metadata stripping in action too
    if (global.RecneoExif && typeof global.RecneoExif.writeImageExif === 'function') {
      try {
        const res = global.RecneoExif.writeImageExif(buffer, {
          make: 'Apple',
          model: 'iPhone 16 Pro (Screenshot)',
          software: 'iOS 19.2 · DeviceID-A9F28841',
          dateTimeOriginal: '2026:12:21 19:15:00',
          artist: 'Elena Vance',
          gpsLat: 37.774929,
          gpsLng: -122.419416
        });
        if (res && res.bytes) {
          buffer = res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength);
        }
      } catch (_) {}
    }

    return {
      name: 'demo-screenshot-with-exif.jpg',
      mime: 'image/jpeg',
      buffer
    };
  }

  global.RecneoRedact = {
    AI_SAFE_MODES,
    detectTextBlocks,
    makeWidthJitter,
    getEffectiveRect,
    renderRedactedCanvas,
    exportCleanImage,
    createDemoScreenshotBuffer
  };
})(typeof window !== 'undefined' ? window : globalThis);
