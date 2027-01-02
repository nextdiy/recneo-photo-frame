/**
 * Recneo Split Image & Instagram Carousel Engine
 * 100% client-side image grid splitter and seamless Instagram panorama carousel cutter.
 * Zero dependencies, zero server uploads, full-resolution local ZIP & single-tile export.
 */
(function (global) {
  'use strict';

  const MAX_TILE_SIDE = 4096;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function parseAspectRatio(ratioKey) {
    switch (ratioKey) {
      case '1:1': return 1;
      case '3:4': return 3 / 4;
      case '4:5': return 4 / 5;
      case '2:3': return 2 / 3;
      case '3:2': return 3 / 2;
      case '4:3': return 4 / 3;
      case '9:16': return 9 / 16;
      case '16:9': return 16 / 9;
      default: return null; // original / free
    }
  }

  /**
   * Computes the crop window (in source image pixel coordinates) and every tile rect.
   *
   * options:
   * - mode: 'grid' | 'carousel'
   * - rows: 1..6 (grid mode)
   * - cols: 1..6 (grid mode)
   * - slides: 2..6 (carousel mode)
   * - tileAspect: 'original' | '1:1' | '3:4' | '4:5' | '9:16'
   * - zoom: 1..2 (1 = max fit crop window, >1 = zoom in)
   * - panX: -1..1 (normalized pan inside available slack)
   * - panY: -1..1 (normalized pan inside available slack)
   * - reverseOrder: boolean (true = bottom-right is #1 for IG profile grid posting order)
   */
  function computeSplit(imgW, imgH, options) {
    const mode = options.mode === 'carousel' ? 'carousel' : 'grid';
    const rows = mode === 'carousel' ? 1 : clamp(parseInt(options.rows, 10) || 3, 1, 6);
    const cols = mode === 'carousel'
      ? clamp(parseInt(options.slides, 10) || 3, 2, 6)
      : clamp(parseInt(options.cols, 10) || 3, 1, 6);

    const tileRatio = parseAspectRatio(options.tileAspect);
    const zoom = clamp(Number(options.zoom || 1), 1, 2.5);
    const panX = clamp(Number(options.panX || 0), -1, 1);
    const panY = clamp(Number(options.panY || 0), -1, 1);

    // Base crop box before zoom
    let baseW = imgW;
    let baseH = imgH;
    if (tileRatio) {
      const totalRatio = (cols * tileRatio) / rows;
      const imgRatio = imgW / imgH;
      if (imgRatio > totalRatio) {
        baseH = imgH;
        baseW = imgH * totalRatio;
      } else {
        baseW = imgW;
        baseH = imgW / totalRatio;
      }
    }

    const cropW = Math.max(cols, baseW / zoom);
    const cropH = Math.max(rows, baseH / zoom);

    const slackX = Math.max(0, imgW - cropW);
    const slackY = Math.max(0, imgH - cropH);
    const cropX = (slackX / 2) + panX * (slackX / 2);
    const cropY = (slackY / 2) + panY * (slackY / 2);

    const tileSrcW = cropW / cols;
    const tileSrcH = cropH / rows;

    // Export tile pixel dimensions (preserve native pixel resolution, cap at MAX_TILE_SIDE)
    let outTileW = Math.max(1, Math.round(tileSrcW));
    let outTileH = Math.max(1, Math.round(tileSrcH));
    if (outTileW > MAX_TILE_SIDE || outTileH > MAX_TILE_SIDE) {
      const s = MAX_TILE_SIDE / Math.max(outTileW, outTileH);
      outTileW = Math.max(1, Math.round(outTileW * s));
      outTileH = Math.max(1, Math.round(outTileH * s));
    }

    const total = rows * cols;
    const tiles = [];
    let seq = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        seq++;
        const order = options.reverseOrder ? (total - seq + 1) : seq;
        tiles.push({
          row: r,
          col: c,
          index: seq - 1,
          order,
          sx: cropX + c * tileSrcW,
          sy: cropY + r * tileSrcH,
          sw: tileSrcW,
          sh: tileSrcH,
          outW: outTileW,
          outH: outTileH
        });
      }
    }

    return {
      mode,
      rows,
      cols,
      total,
      crop: { x: cropX, y: cropY, w: cropW, h: cropH },
      slack: { x: slackX, y: slackY },
      tileOutW: outTileW,
      tileOutH: outTileH,
      tiles
    };
  }

  /**
   * Draws the interactive preview onto canvas with dimmed outside area, crisp grid lines, and optional numbers.
   */
  function renderPreview(canvas, img, options) {
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    if (!imgW || !imgH) return null;

    const maxPreviewSide = options.maxPreviewSide || 1600;
    const scale = Math.min(1, maxPreviewSide / Math.max(imgW, imgH));
    const cw = Math.max(1, Math.round(imgW * scale));
    const ch = Math.max(1, Math.round(imgH * scale));

    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Draw full source image
    ctx.drawImage(img, 0, 0, cw, ch);

    const geom = computeSplit(imgW, imgH, options);
    const cx = geom.crop.x * scale;
    const cy = geom.crop.y * scale;
    const cwBox = geom.crop.w * scale;
    const chBox = geom.crop.h * scale;

    // Dim cropped-out region cleanly
    if (geom.slack.x > 0.5 || geom.slack.y > 0.5) {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 14, 14, 0.52)';
      ctx.beginPath();
      ctx.rect(0, 0, cw, ch);
      ctx.rect(cx, cy, cwBox, chBox);
      ctx.fill('evenodd');
      ctx.restore();
    }

    // Draw outer frame border of crop region
    const lineW = Math.max(1.5, Math.round(Math.min(cw, ch) * 0.0022));
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = lineW;
    ctx.strokeRect(cx + lineW / 2, cy + lineW / 2, Math.max(1, cwBox - lineW), Math.max(1, chBox - lineW));

    // Draw subtle dark shadow under interior split lines so they are legible on bright AND dark photos
    const tileW = cwBox / geom.cols;
    const tileH = chBox / geom.rows;

    function strokeGridLines(color, width, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      for (let c = 1; c < geom.cols; c++) {
        const x = cx + c * tileW;
        ctx.moveTo(x, cy);
        ctx.lineTo(x, cy + chBox);
      }
      for (let r = 1; r < geom.rows; r++) {
        const y = cy + r * tileH;
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + cwBox, y);
      }
      ctx.stroke();
    }

    strokeGridLines('rgba(0, 0, 0, 0.35)', lineW + 2, []);
    strokeGridLines('rgba(255, 255, 255, 0.92)', lineW, []);

    // Optional clean numbered tile badges (preview only)
    if (options.showNumbers !== false) {
      const badgeSize = clamp(Math.round(Math.min(tileW, tileH) * 0.16), 22, 44);
      const fontSize = Math.round(badgeSize * 0.52);
      ctx.setLineDash([]);
      ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const t of geom.tiles) {
        const tx = cx + t.col * tileW + tileW / 2;
        const ty = cy + t.row * tileH + tileH / 2;
        ctx.fillStyle = 'rgba(14, 14, 14, 0.72)';
        ctx.beginPath();
        ctx.arc(tx, ty, badgeSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(t.order), tx, ty + 0.5);
      }
    }

    ctx.restore();
    return { geom, scale, canvasW: cw, canvasH: ch };
  }

  /**
   * Renders a single tile to bytes in requested format.
   */
  async function exportTile(img, tile, options) {
    const format = options.format === 'png' ? 'png' : (options.format === 'webp' ? 'webp' : 'jpeg');
    const quality = clamp(Number(options.quality ?? 100), 60, 100) / 100;
    const removeExif = options.removeExif !== false;
    const mime = format === 'png' ? 'image/png' : (format === 'webp' ? 'image/webp' : 'image/jpeg');
    const ext = format === 'png' ? 'png' : (format === 'webp' ? 'webp' : 'jpg');

    const c = document.createElement('canvas');
    c.width = tile.outW;
    c.height = tile.outH;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, tile.outW, tile.outH);

    const blob = await new Promise((resolve, reject) => {
      c.toBlob(
        b => (b ? resolve(b) : reject(new Error('Tile export failed'))),
        mime,
        format === 'png' ? undefined : quality
      );
    });

    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (removeExif && global.RecneoExif && typeof global.RecneoExif.stripImageMetadata === 'function') {
      try {
        const stripped = global.RecneoExif.stripImageMetadata(bytes.buffer);
        if (stripped && stripped.bytes) bytes = stripped.bytes;
      } catch (_) {}
    }

    return { bytes, mime, ext, width: tile.outW, height: tile.outH };
  }

  /**
   * Renders small data-URL thumbnails for the tile preview strip.
   */
  function generateTilePreviews(img, geom, thumbMax) {
    const maxSide = thumbMax || 220;
    const sorted = [...geom.tiles].sort((a, b) => a.order - b.order);
    return sorted.map(tile => {
      const ratio = tile.outW / tile.outH;
      const tw = ratio >= 1 ? maxSide : Math.max(24, Math.round(maxSide * ratio));
      const th = ratio >= 1 ? Math.max(24, Math.round(maxSide / ratio)) : maxSide;
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, tw, th);
      return {
        tile,
        dataUrl: c.toDataURL('image/jpeg', 0.82)
      };
    });
  }

  /**
   * Exports all split tiles packaged into a single local ZIP blob (sorted by posting order 01..NN).
   */
  async function exportAllAsZip(img, baseName, options) {
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    const geom = computeSplit(imgW, imgH, options);
    const sorted = [...geom.tiles].sort((a, b) => a.order - b.order);

    const safeBase = String(baseName || 'recneo-split')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'recneo-split';

    const entries = [];
    const padLen = sorted.length >= 10 ? 2 : 2;
    let ext = 'jpg';

    for (const tile of sorted) {
      const res = await exportTile(img, tile, options);
      ext = res.ext;
      const num = String(tile.order).padStart(padLen, '0');
      entries.push({
        name: `${safeBase}-${num}.${res.ext}`,
        bytes: res.bytes
      });
    }

    if (!global.RecneoExif || typeof global.RecneoExif.createZipBlob !== 'function') {
      throw new Error('ZIP engine unavailable');
    }

    const zipBlob = global.RecneoExif.createZipBlob(entries);
    return {
      zipBlob,
      zipName: `${safeBase}-${geom.mode === 'carousel' ? `${geom.cols}slides` : `${geom.rows}x${geom.cols}`}.zip`,
      count: entries.length,
      tileW: geom.tileOutW,
      tileH: geom.tileOutH,
      ext
    };
  }

  /**
   * Generates a crisp minimalist 2400x1000 architectural sunset panorama locally on Canvas.
   */
  async function createDemoPanorama() {
    const W = 2400;
    const H = 1000;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // Warm golden-hour coastal sky gradient
    const sky = ctx.createLinearGradient(0, 0, W, H * 0.7);
    sky.addColorStop(0, '#2C3E50');
    sky.addColorStop(0.45, '#8A6F63');
    sky.addColorStop(0.82, '#E0A878');
    sky.addColorStop(1, '#F3D2A2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Sun glow & disc on right third
    const glow = ctx.createRadialGradient(1780, 420, 20, 1780, 420, 360);
    glow.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
    glow.addColorStop(0.35, 'rgba(248, 198, 138, 0.45)');
    glow.addColorStop(1, 'rgba(248, 198, 138, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFF7E8';
    ctx.beginPath();
    ctx.arc(1780, 420, 68, 0, Math.PI * 2);
    ctx.fill();

    // Layered minimalist mountain silhouettes across all 3 slides
    ctx.fillStyle = '#4B4A58';
    ctx.beginPath();
    ctx.moveTo(0, 620);
    ctx.lineTo(360, 410);
    ctx.lineTo(740, 560);
    ctx.lineTo(1180, 360);
    ctx.lineTo(1620, 570);
    ctx.lineTo(2050, 480);
    ctx.lineTo(W, 560);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2B2F3B';
    ctx.beginPath();
    ctx.moveTo(0, 690);
    ctx.lineTo(520, 540);
    ctx.lineTo(980, 660);
    ctx.lineTo(1480, 520);
    ctx.lineTo(1980, 660);
    ctx.lineTo(W, 610);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Still water reflection plane
    const water = ctx.createLinearGradient(0, 690, 0, H);
    water.addColorStop(0, '#3C3946');
    water.addColorStop(0.4, '#594C52');
    water.addColorStop(1, '#1A1E26');
    ctx.fillStyle = water;
    ctx.fillRect(0, 690, W, H - 690);

    // Sun shimmer stripes on water
    ctx.fillStyle = 'rgba(255, 228, 184, 0.45)';
    for (let i = 0; i < 16; i++) {
      const y = 708 + i * 16;
      const w = Math.max(30, 220 - i * 11);
      ctx.fillRect(1780 - w / 2 + ((i % 3) - 1) * 14, y, w, 4);
    }

    // Minimalist architectural pier & lighthouse silhouette on left-center
    ctx.fillStyle = '#14171D';
    ctx.fillRect(0, 760, 920, 22);
    for (let x = 80; x < 900; x += 120) {
      ctx.fillRect(x, 782, 16, 218);
    }
    ctx.fillRect(860, 610, 34, 150);
    ctx.fillStyle = '#FFF3D6';
    ctx.fillRect(868, 624, 18, 18);

    // Subtle film grain
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    let seed = 20261225;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const n = ((seed >>> 24) & 31) - 16;
      d[i] = clamp(d[i] + n * 0.4, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n * 0.4, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n * 0.4, 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);

    return new Promise((resolve, reject) => {
      c.toBlob(b => {
        if (!b) return reject(new Error('Demo panorama generation failed'));
        resolve(new File([b], 'coastal-panorama-demo.jpg', { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.94);
    });
  }

  /**
   * Generates a crisp minimalist 1800x1800 architectural sunset scene locally on Canvas for 3x3 Grid demos.
   */
  async function createDemoGrid() {
    const W = 1800;
    const H = 1800;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    const sky = ctx.createLinearGradient(0, 0, W, H * 0.65);
    sky.addColorStop(0, '#2C3E50');
    sky.addColorStop(0.45, '#8A6F63');
    sky.addColorStop(0.82, '#E0A878');
    sky.addColorStop(1, '#F3D2A2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(1220, 620, 24, 1220, 620, 460);
    glow.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
    glow.addColorStop(0.35, 'rgba(248, 198, 138, 0.45)');
    glow.addColorStop(1, 'rgba(248, 198, 138, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFF7E8';
    ctx.beginPath();
    ctx.arc(1220, 620, 92, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4B4A58';
    ctx.beginPath();
    ctx.moveTo(0, 1020);
    ctx.lineTo(340, 760);
    ctx.lineTo(680, 940);
    ctx.lineTo(1060, 720);
    ctx.lineTo(1460, 960);
    ctx.lineTo(W, 840);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2B2F3B';
    ctx.beginPath();
    ctx.moveTo(0, 1140);
    ctx.lineTo(440, 950);
    ctx.lineTo(900, 1110);
    ctx.lineTo(1360, 930);
    ctx.lineTo(W, 1070);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const water = ctx.createLinearGradient(0, 1140, 0, H);
    water.addColorStop(0, '#3C3946');
    water.addColorStop(0.42, '#594C52');
    water.addColorStop(1, '#1A1E26');
    ctx.fillStyle = water;
    ctx.fillRect(0, 1140, W, H - 1140);

    ctx.fillStyle = 'rgba(255, 228, 184, 0.45)';
    for (let i = 0; i < 20; i++) {
      const y = 1170 + i * 24;
      const w = Math.max(36, 260 - i * 11);
      ctx.fillRect(1220 - w / 2 + ((i % 3) - 1) * 16, y, w, 5);
    }

    ctx.fillStyle = '#14171D';
    ctx.fillRect(0, 1280, 740, 26);
    for (let x = 70; x < 720; x += 120) {
      ctx.fillRect(x, 1306, 18, 494);
    }
    ctx.fillRect(676, 1060, 42, 220);
    ctx.fillStyle = '#FFF3D6';
    ctx.fillRect(686, 1080, 22, 22);

    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    let seed = 20270102;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const n = ((seed >>> 24) & 31) - 16;
      d[i] = clamp(d[i] + n * 0.4, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n * 0.4, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n * 0.4, 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);

    return new Promise((resolve, reject) => {
      c.toBlob(b => {
        if (!b) return reject(new Error('Demo grid image generation failed'));
        resolve(new File([b], 'coastal-grid-demo.jpg', { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.94);
    });
  }

  global.RecneoSplit = {
    computeSplit,
    renderPreview,
    exportTile,
    generateTilePreviews,
    exportAllAsZip,
    createDemoGrid,
    createDemoPanorama
  };
})(window);
