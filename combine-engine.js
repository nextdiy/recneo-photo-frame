/**
 * Recneo Combine Photos Engine
 * 100% client-side photo merging, side-by-side diptychs, vertical stitching, and gallery grids.
 * Zero dependencies, zero server uploads, full-resolution lossless/high-quality export.
 */
(function (global) {
  'use strict';

  const MAX_CANVAS_SIDE = 6000;
  const MAX_CANVAS_AREA = 24000000; // ~24MP safe across desktop & mobile Safari

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function parseAspectRatio(ratioKey, fallbackRatio) {
    switch (ratioKey) {
      case '1:1': return 1;
      case '4:5': return 4 / 5;
      case '3:4': return 3 / 4;
      case '2:3': return 2 / 3;
      case '3:2': return 3 / 2;
      case '4:3': return 4 / 3;
      case '16:9': return 16 / 9;
      default: return fallbackRatio || 1;
    }
  }

  function getImageDims(item) {
    const rawW = item.width || (item.img && (item.img.naturalWidth || item.img.width)) || 1000;
    const rawH = item.height || (item.img && (item.img.naturalHeight || item.img.height)) || 1000;
    const rot = ((item.rotation || 0) % 360 + 360) % 360;
    const w = (rot === 90 || rot === 270) ? rawH : rawW;
    const h = (rot === 90 || rot === 270) ? rawW : rawH;
    return { w, h, rawW, rawH, rot, ratio: w / h };
  }

  /**
   * Computes exact output canvas size and placement rectangles for every photo.
   *
   * options:
   * - layout: 'horizontal' | 'vertical' | 'grid2' | 'grid3'
   * - fit: 'match' (no crop, proportional alignment) | 'cover' (equal cells, center crop) | 'contain' (equal cells, uncropped mat)
   * - cellAspect: 'auto' | '1:1' | '4:5' | '3:2' | '16:9'
   * - gapPct: 0..10 (percentage of base unit, e.g. 2.0 -> 2%)
   * - marginPct: 0..15 (percentage of base unit)
   * - radiusPct: 0..12 (percentage of min tile dimension)
   * - bgColor: hex string
   * - maxSide: optional preview scale cap
   */
  function computeLayout(items, options) {
    const list = items || [];
    if (!list.length) {
      return { width: 0, height: 0, placements: [], radiusPx: 0 };
    }

    const layout = options.layout || 'horizontal';
    const fit = options.fit || 'match';
    const cellAspect = options.cellAspect || 'auto';
    const gapPct = Number(options.gapPct ?? 2);
    const marginPct = Number(options.marginPct ?? 3);
    const radiusPct = Number(options.radiusPct ?? 0);

    const dims = list.map(getImageDims);
    const placements = [];
    let contentW = 0;
    let contentH = 0;
    let baseUnit = 1000;

    if (layout === 'horizontal') {
      if (fit === 'match') {
        // Reduce-align all photos to the smallest native height (never upscales small photos blurry, zero crop)
        const targetH = Math.round(
          clamp(
            Math.min(...dims.map(d => d.h)),
            240,
            3200
          )
        );
        baseUnit = targetH;
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        let x = margin;
        for (let i = 0; i < dims.length; i++) {
          const w = Math.max(1, Math.round(targetH * dims[i].ratio));
          placements.push({
            index: i,
            x,
            y: margin,
            w,
            h: targetH,
            mode: 'stretch' // exact aspect ratio, no crop
          });
          x += w + (i < dims.length - 1 ? gap : 0);
        }
        contentW = x + margin;
        contentH = targetH + margin * 2;
      } else {
        // Equal cells (cover or contain)
        const autoRatio = dims[0].ratio;
        const ratio = parseAspectRatio(cellAspect, autoRatio);
        const cellH = Math.round(clamp(Math.max(...dims.map(d => d.h)), 800, 3000));
        const cellW = Math.max(1, Math.round(cellH * ratio));
        baseUnit = Math.min(cellW, cellH);
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        for (let i = 0; i < dims.length; i++) {
          placements.push({
            index: i,
            x: margin + i * (cellW + gap),
            y: margin,
            w: cellW,
            h: cellH,
            mode: fit
          });
        }
        contentW = margin * 2 + dims.length * cellW + Math.max(0, dims.length - 1) * gap;
        contentH = margin * 2 + cellH;
      }
    } else if (layout === 'vertical') {
      if (fit === 'match') {
        // Reduce-align all photos to the smallest native width (never upscales blurry, zero crop)
        const targetW = Math.round(
          clamp(
            Math.min(...dims.map(d => d.w)),
            240,
            3200
          )
        );
        baseUnit = targetW;
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        let y = margin;
        for (let i = 0; i < dims.length; i++) {
          const h = Math.max(1, Math.round(targetW / dims[i].ratio));
          placements.push({
            index: i,
            x: margin,
            y,
            w: targetW,
            h,
            mode: 'stretch'
          });
          y += h + (i < dims.length - 1 ? gap : 0);
        }
        contentW = targetW + margin * 2;
        contentH = y + margin;
      } else {
        const autoRatio = dims[0].ratio;
        const ratio = parseAspectRatio(cellAspect, autoRatio);
        const cellW = Math.round(clamp(Math.max(...dims.map(d => d.w)), 800, 3000));
        const cellH = Math.max(1, Math.round(cellW / ratio));
        baseUnit = Math.min(cellW, cellH);
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        for (let i = 0; i < dims.length; i++) {
          placements.push({
            index: i,
            x: margin,
            y: margin + i * (cellH + gap),
            w: cellW,
            h: cellH,
            mode: fit
          });
        }
        contentW = margin * 2 + cellW;
        contentH = margin * 2 + dims.length * cellH + Math.max(0, dims.length - 1) * gap;
      }
    } else {
      // Grid layouts: 'grid' (with gridCols 2..4), or legacy 'grid2' / 'grid3'
      const requestedCols = layout === 'grid3' ? 3 : (layout === 'grid2' ? 2 : clamp(parseInt(options.gridCols, 10) || 2, 2, 4));
      const cols = Math.min(requestedCols, Math.max(1, dims.length));
      const rows = Math.ceil(dims.length / cols);

      if (fit === 'match') {
        // Justified rows: each row fits exact totalWidth without cropping any photo
        const targetTotalW = Math.round(
          clamp(
            Math.min(...dims.map(d => d.w)) * cols,
            960,
            3600
          )
        );
        baseUnit = Math.round(targetTotalW / cols);
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        const innerW = targetTotalW;
        let y = margin;

        for (let r = 0; r < rows; r++) {
          const start = r * cols;
          const end = Math.min(dims.length, start + cols);
          const rowItems = dims.slice(start, end);
          const count = rowItems.length;
          const sumRatio = rowItems.reduce((acc, d) => acc + d.ratio, 0);
          // If last row is incomplete, compute row height using average ratio of full rows or its own scaled proportionally
          const availW = innerW - (count - 1) * gap;
          let rowH;
          if (count < cols && rows > 1) {
            // Keep incomplete last row visually balanced instead of gigantic
            const avgRatio = dims.reduce((acc, d) => acc + d.ratio, 0) / dims.length;
            const fullRowSumRatio = avgRatio * cols;
            rowH = Math.max(1, Math.round((innerW - (cols - 1) * gap) / fullRowSumRatio));
          } else {
            rowH = Math.max(1, Math.round(availW / sumRatio));
          }

          const rowWidths = rowItems.map(d => Math.max(1, Math.round(rowH * d.ratio)));
          const actualRowW = rowWidths.reduce((a, b) => a + b, 0) + (count - 1) * gap;
          // Center incomplete last row cleanly
          let x = margin + Math.round((innerW - actualRowW) / 2);

          for (let j = 0; j < count; j++) {
            placements.push({
              index: start + j,
              x,
              y,
              w: rowWidths[j],
              h: rowH,
              mode: 'stretch'
            });
            x += rowWidths[j] + gap;
          }
          y += rowH + (r < rows - 1 ? gap : 0);
        }
        contentW = innerW + margin * 2;
        contentH = y + margin;
      } else {
        // Equal-cell grid (cover or contain)
        const autoRatio = cellAspect === 'auto' ? dims[0].ratio : parseAspectRatio(cellAspect, 1);
        const ratio = parseAspectRatio(cellAspect, autoRatio);
        const cellW = Math.round(clamp(Math.max(...dims.map(d => d.w)), 800, 2200));
        const cellH = Math.max(1, Math.round(cellW / ratio));
        baseUnit = Math.min(cellW, cellH);
        const gap = Math.round((gapPct / 100) * baseUnit);
        const margin = Math.round((marginPct / 100) * baseUnit);
        const innerW = cols * cellW + (cols - 1) * gap;

        for (let r = 0; r < rows; r++) {
          const start = r * cols;
          const end = Math.min(dims.length, start + cols);
          const count = end - start;
          const rowW = count * cellW + (count - 1) * gap;
          const startX = margin + Math.round((innerW - rowW) / 2);
          const y = margin + r * (cellH + gap);
          for (let j = 0; j < count; j++) {
            placements.push({
              index: start + j,
              x: startX + j * (cellW + gap),
              y,
              w: cellW,
              h: cellH,
              mode: fit
            });
          }
        }
        contentW = innerW + margin * 2;
        contentH = margin * 2 + rows * cellH + Math.max(0, rows - 1) * gap;
      }
    }

    // Apply safety scale limit (and optional preview maxSide)
    let scale = 1;
    const maxSide = options.maxSide ? Math.min(options.maxSide, MAX_CANVAS_SIDE) : MAX_CANVAS_SIDE;
    if (contentW > maxSide || contentH > maxSide) {
      scale = Math.min(scale, maxSide / Math.max(contentW, contentH));
    }
    const maxArea = options.maxSide ? maxSide * maxSide : MAX_CANVAS_AREA;
    if (contentW * contentH * scale * scale > maxArea) {
      scale = Math.min(scale, Math.sqrt(maxArea / (contentW * contentH)));
    }

    const finalW = Math.max(1, Math.round(contentW * scale));
    const finalH = Math.max(1, Math.round(contentH * scale));
    const scaledPlacements = placements.map(p => ({
      index: p.index,
      x: Math.round(p.x * scale),
      y: Math.round(p.y * scale),
      w: Math.max(1, Math.round(p.w * scale)),
      h: Math.max(1, Math.round(p.h * scale)),
      mode: p.mode
    }));

    const minTile = Math.min(...scaledPlacements.map(p => Math.min(p.w, p.h)));
    const radiusPx = Math.round((radiusPct / 100) * minTile);

    return {
      width: finalW,
      height: finalH,
      placements: scaledPlacements,
      radiusPx
    };
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    if (rad <= 0) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawPlacement(ctx, item, p, radiusPx) {
    const img = item && item.img;
    if (!img) return;
    const { w: effW, h: effH, rot } = getImageDims(item);
    if (!effW || !effH) return;

    ctx.save();
    ctx.beginPath();
    traceRoundedRect(ctx, p.x, p.y, p.w, p.h, radiusPx);
    ctx.clip();

    let dw = p.w;
    let dh = p.h;
    if (p.mode === 'cover') {
      const scale = Math.max(p.w / effW, p.h / effH);
      dw = effW * scale;
      dh = effH * scale;
    } else if (p.mode === 'contain') {
      const scale = Math.min(p.w / effW, p.h / effH);
      dw = effW * scale;
      dh = effH * scale;
    }

    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    ctx.translate(cx, cy);
    if (item.flipX) ctx.scale(-1, 1);
    if (rot) ctx.rotate((rot * Math.PI) / 180);

    const drawW = (rot === 90 || rot === 270) ? dh : dw;
    const drawH = (rot === 90 || rot === 270) ? dw : dh;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  /**
   * Renders the combined image onto the provided canvas (preview or export).
   */
  function renderCombined(canvas, items, options) {
    const geom = computeLayout(items, options);
    if (!geom.width || !geom.height) return geom;

    canvas.width = geom.width;
    canvas.height = geom.height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fill background (or leave transparent when enabled)
    if (options.transparentBg) {
      ctx.clearRect(0, 0, geom.width, geom.height);
    } else {
      ctx.fillStyle = options.bgColor || '#FFFFFF';
      ctx.fillRect(0, 0, geom.width, geom.height);
    }

    for (const p of geom.placements) {
      const item = items[p.index];
      if (!item || !item.img) continue;
      drawPlacement(ctx, item, p, geom.radiusPx);
    }
    return geom;
  }

  /**
   * Exports full-resolution combined photo as clean JPEG, PNG, or WebP bytes.
   */
  async function exportCombined(items, options) {
    const format = options.format === 'png' ? 'png' : (options.format === 'webp' ? 'webp' : 'jpeg');
    const quality = clamp(Number(options.quality ?? 100), 60, 100) / 100;
    const removeExif = options.removeExif !== false;
    const allowAlpha = format === 'png' || format === 'webp';

    const canvas = document.createElement('canvas');
    const geom = renderCombined(canvas, items, {
      ...options,
      transparentBg: Boolean(options.transparentBg && allowAlpha),
      maxSide: undefined
    });
    const mime = format === 'png' ? 'image/png' : (format === 'webp' ? 'image/webp' : 'image/jpeg');

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
        mime,
        format === 'png' ? undefined : quality
      );
    });

    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (removeExif && global.RecneoExif && typeof global.RecneoExif.stripImageMetadata === 'function') {
      try {
        const stripped = global.RecneoExif.stripImageMetadata(bytes.buffer);
        if (stripped && stripped.bytes) {
          bytes = stripped.bytes;
        }
      } catch (_) {}
    }

    return {
      bytes,
      mime,
      width: geom.width,
      height: geom.height,
      ext: format === 'png' ? 'png' : (format === 'webp' ? 'webp' : 'jpg')
    };
  }

  /**
   * Generates two crisp, minimalist architectural photography demo images locally on Canvas.
   */
  async function createDemoPhotos() {
    function makePhoto(config) {
      const W = 1200;
      const H = 1500;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');

      // Sky / backdrop gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, config.skyTop);
      sky.addColorStop(0.62, config.skyMid);
      sky.addColorStop(1, config.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Sun / Moon disc
      ctx.save();
      ctx.fillStyle = config.orbColor;
      ctx.globalAlpha = config.orbAlpha;
      ctx.beginPath();
      ctx.arc(config.orbX, config.orbY, config.orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Distant architectural horizon
      ctx.fillStyle = config.farPlane;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.64);
      ctx.lineTo(W, H * 0.58);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // Primary geometric facade / wall
      ctx.fillStyle = config.wallLight;
      ctx.beginPath();
      ctx.moveTo(config.wallX, H * 0.24);
      ctx.lineTo(W, H * 0.34);
      ctx.lineTo(W, H);
      ctx.lineTo(config.wallX, H);
      ctx.closePath();
      ctx.fill();

      // Cast architectural shadow plane
      ctx.fillStyle = config.wallShadow;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.42);
      ctx.lineTo(config.wallX, H * 0.24);
      ctx.lineTo(config.wallX, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // Window / light beam accent
      ctx.save();
      ctx.fillStyle = config.accentColor;
      ctx.globalAlpha = 0.85;
      if (config.variant === 'morning') {
        // Warm sunlit diagonal strip
        ctx.beginPath();
        ctx.moveTo(config.wallX + 90, H * 0.40);
        ctx.lineTo(config.wallX + 360, H * 0.47);
        ctx.lineTo(config.wallX + 360, H * 0.78);
        ctx.lineTo(config.wallX + 90, H * 0.71);
        ctx.closePath();
        ctx.fill();
      } else {
        // Cool evening architectural columns
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(config.wallX + 80 + i * 115, H * 0.44, 52, H * 0.30);
        }
      }
      ctx.restore();

      // Foreground ground plane
      ctx.fillStyle = config.ground;
      ctx.fillRect(0, H * 0.83, W, H * 0.17);

      // Subtle architectural line detail
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.83);
      ctx.lineTo(W, H * 0.83);
      ctx.stroke();

      // Subtle organic photographic grain (fast deterministic speckles)
      const imgData = ctx.getImageData(0, 0, W, H);
      const d = imgData.data;
      let seed = config.seed;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) | 0;
        const n = ((seed >>> 24) & 31) - 16;
        d[i] = clamp(d[i] + n * 0.45, 0, 255);
        d[i + 1] = clamp(d[i + 1] + n * 0.45, 0, 255);
        d[i + 2] = clamp(d[i + 2] + n * 0.45, 0, 255);
      }
      ctx.putImageData(imgData, 0, 0);

      return new Promise((resolve, reject) => {
        c.toBlob(b => {
          if (!b) return reject(new Error('Demo generation failed'));
          resolve(new File([b], config.fileName, { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.94);
      });
    }

    const photoA = await makePhoto({
      variant: 'morning',
      fileName: 'kyoto-morning-light.jpg',
      skyTop: '#E9DFD1',
      skyMid: '#DFCEB7',
      skyBottom: '#C9AE8E',
      orbColor: '#FFF8EC',
      orbAlpha: 0.9,
      orbX: 290,
      orbY: 260,
      orbR: 84,
      farPlane: '#B99E80',
      wallX: 540,
      wallLight: '#F1E8DA',
      wallShadow: '#8B735B',
      accentColor: '#FFF6E5',
      ground: '#6E5A47',
      seed: 1337
    });

    const photoB = await makePhoto({
      variant: 'dusk',
      fileName: 'tokyo-blue-hour.jpg',
      skyTop: '#1E2A3A',
      skyMid: '#374B63',
      skyBottom: '#6D7E91',
      orbColor: '#EAEFF5',
      orbAlpha: 0.85,
      orbX: 880,
      orbY: 230,
      orbR: 54,
      farPlane: '#2B3A4C',
      wallX: 480,
      wallLight: '#4A5D73',
      wallShadow: '#1A232E',
      accentColor: '#E8CFA8',
      ground: '#121820',
      seed: 4242
    });

    return [photoA, photoB];
  }

  global.RecneoCombine = {
    computeLayout,
    renderCombined,
    exportCombined,
    createDemoPhotos
  };
})(window);
