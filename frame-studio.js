// Menus & Modals
function closeAllDropdowns() {
  const ld = document.getElementById('lang-dropdown');
  if (ld) ld.classList.add('hidden');
}
document.addEventListener('click', closeAllDropdowns);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeAllDropdowns();
    closePreviewModal();
    closePricingModal();
  }
});
function toggleMobileMenu() { document.getElementById('mobile-menu').classList.toggle('hidden'); }

function setLanguage(code, label) {
  const navCode = document.getElementById('nav-lang-code');
  if (navCode) navCode.textContent = code;
  const footerSel = document.getElementById('footer-lang-select');
  if (footerSel && footerSel.value !== code) footerSel.value = code;
  closeAllDropdowns();
  showToast(code === 'EN' ? 'Language: English' : `${label} (${code}) — reserved for release`);
}

function openPreviewModal(title, body) {
  const modal = document.getElementById('preview-modal');
  if (!modal) return;
  const t = document.getElementById('pm-title');
  const b = document.getElementById('pm-body');
  if (t) t.textContent = title;
  if (b) b.textContent = body;
  modal.classList.remove('hidden');
}
function closePreviewModal() { const el = document.getElementById('preview-modal'); if (el) el.classList.add('hidden'); }
function openPricingModal() { const el = document.getElementById('pricing-modal'); if (el) el.classList.remove('hidden'); }
function closePricingModal() { const el = document.getElementById('pricing-modal'); if (el) el.classList.add('hidden'); }

let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}

// =========================================================================
// TOOL STATE & LOCAL EXIF PARSER (Zero-Dependency, 100% Client-Side)
// =========================================================================
const wbSamples = [
  {
    url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1400&q=85',
    camera: 'HASSELBLAD X2D 100C',
    settings: '38mm · f/5.6 · 1/250s · ISO 64'
  },
  {
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=85',
    camera: 'FUJIFILM GFX 100 II',
    settings: '55mm · f/4 · 1/500s · ISO 100'
  },
  {
    url: 'https://images.unsplash.com/photo-1517732306149-e8f829eb588a?auto=format&fit=crop&w=1400&q=85',
    camera: 'RICOH GR III',
    settings: '28mm · f/2.8 · 1/1000s · ISO 200'
  },
  {
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1400&q=85',
    camera: 'LEICA Q3',
    settings: '28mm · f/2 · 1/320s · ISO 100'
  }
];

function readAscii(view, offset, length) {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const c = view.getUint8(i);
    if (c === 0) break;
    if (c >= 32 && c <= 126) out += String.fromCharCode(c);
  }
  return out.trim();
}

function readExifRational(view, offset, little) {
  if (offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, little);
  const den = view.getUint32(offset + 4, little);
  return den ? num / den : null;
}

function readExifTagValue(view, tiffStart, entryOffset, little) {
  const type = view.getUint16(entryOffset + 2, little);
  const count = view.getUint32(entryOffset + 4, little);
  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const unitSize = typeSizes[type] || 1;
  const totalBytes = unitSize * count;
  const valueOffset = totalBytes <= 4
    ? entryOffset + 8
    : tiffStart + view.getUint32(entryOffset + 8, little);

  if (valueOffset < 0 || valueOffset >= view.byteLength) return null;

  if (type === 2) {
    return readAscii(view, valueOffset, count);
  }
  if (type === 3) {
    return valueOffset + 2 <= view.byteLength ? view.getUint16(valueOffset, little) : null;
  }
  if (type === 4) {
    return valueOffset + 4 <= view.byteLength ? view.getUint32(valueOffset, little) : null;
  }
  if (type === 5) {
    return readExifRational(view, valueOffset, little);
  }
  if (type === 10) {
    if (valueOffset + 8 > view.byteLength) return null;
    const num = view.getInt32(valueOffset, little);
    const den = view.getInt32(valueOffset + 4, little);
    return den ? num / den : null;
  }
  return null;
}

function parseIfd(view, tiffStart, ifdOffset, little, tagMap) {
  const start = tiffStart + ifdOffset;
  if (start + 2 > view.byteLength) return {};
  const entries = view.getUint16(start, little);
  const out = {};
  for (let i = 0; i < entries; i++) {
    const entryOffset = start + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, little);
    if (tagMap[tag]) {
      out[tagMap[tag]] = readExifTagValue(view, tiffStart, entryOffset, little);
    }
  }
  return out;
}

function parseTiffExif(view, tiffStart) {
  if (tiffStart + 8 > view.byteLength) return null;
  const endian = view.getUint16(tiffStart, false);
  let little;
  if (endian === 0x4949) little = true;       // II (Intel)
  else if (endian === 0x4D4D) little = false; // MM (Motorola)
  else return null;

  if (view.getUint16(tiffStart + 2, little) !== 0x002A) return null;
  const firstIfdOffset = view.getUint32(tiffStart + 4, little);

  const ifd0 = parseIfd(view, tiffStart, firstIfdOffset, little, {
    0x010F: 'make',
    0x0110: 'model',
    0x8769: 'exifIfdPointer'
  });

  let exifIfd = {};
  if (typeof ifd0.exifIfdPointer === 'number' && ifd0.exifIfdPointer > 0) {
    exifIfd = parseIfd(view, tiffStart, ifd0.exifIfdPointer, little, {
      0x829A: 'exposureTime',
      0x829D: 'fNumber',
      0x8827: 'iso',
      0x8833: 'isoSpeed',
      0x9003: 'dateTimeOriginal',
      0x920A: 'focalLength',
      0xA405: 'focalLength35',
      0xA434: 'lensModel'
    });
  }

  return { ...ifd0, ...exifIfd };
}

function findTiffStartInBuffer(buffer) {
  const view = new DataView(buffer);
  const len = view.byteLength;
  if (len < 12) return -1;

  // 1. JPEG (FF D8) — scan APP1 Exif marker
  if (view.getUint16(0, false) === 0xFFD8) {
    let offset = 2;
    while (offset + 4 < len) {
      if (view.getUint8(offset) !== 0xFF) break;
      const marker = view.getUint8(offset + 1);
      if (marker === 0xDA || marker === 0xD9) break;
      if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
        offset += 2;
        continue;
      }
      const segLen = view.getUint16(offset + 2, false);
      if (segLen < 2 || offset + 2 + segLen > len) break;
      if (marker === 0xE1 && offset + 10 <= len) {
        if (readAscii(view, offset + 4, 6) === 'Exif') {
          return offset + 10;
        }
      }
      offset += 2 + segLen;
    }
  }

  // 2. PNG (89 50 4E 47) — scan eXIf chunk
  if (view.getUint32(0, false) === 0x89504E47) {
    let offset = 8;
    while (offset + 12 <= len) {
      const chunkLen = view.getUint32(offset, false);
      const type = readAscii(view, offset + 4, 4);
      if (type === 'eXIf') return offset + 8;
      if (type === 'IEND') break;
      offset += 12 + chunkLen;
    }
  }

  // 3. WebP (RIFF ... WEBP) — scan EXIF chunk
  if (readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WEBP') {
    let offset = 12;
    while (offset + 8 <= len) {
      const type = readAscii(view, offset, 4);
      const chunkLen = view.getUint32(offset + 4, true);
      if (type === 'EXIF') {
        const payload = offset + 8;
        return readAscii(view, payload, 6) === 'Exif' ? payload + 6 : payload;
      }
      offset += 8 + chunkLen + (chunkLen % 2);
    }
  }

  // 4. Direct TIFF / DNG header
  const head = view.getUint16(0, false);
  if ((head === 0x4949 && view.getUint16(2, true) === 0x002A) ||
      (head === 0x4D4D && view.getUint16(2, false) === 0x002A)) {
    return 0;
  }

  // 5. Fallback scan (e.g. HEIC / AVIF embedded Exif\0\0 header in first 256 KB)
  const bytes = new Uint8Array(buffer, 0, Math.min(len, 262144));
  for (let i = 0; i < bytes.length - 10; i++) {
    if (bytes[i] === 0x45 && bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 &&
        bytes[i + 3] === 0x66 && bytes[i + 4] === 0x00 && bytes[i + 5] === 0x00) {
      const tiffPos = i + 6;
      const m = view.getUint16(tiffPos, false);
      if ((m === 0x4949 && view.getUint16(tiffPos + 2, true) === 0x002A) ||
          (m === 0x4D4D && view.getUint16(tiffPos + 2, false) === 0x002A)) {
        return tiffPos;
      }
    }
  }
  return -1;
}

function formatCleanNumber(num, maxDecimals) {
  if (typeof num !== 'number' || !Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(maxDecimals)).toString();
}

function formatExifSummary(raw) {
  if (!raw) return null;
  const make = (raw.make || '').trim();
  const model = (raw.model || '').trim();
  let camera = '';
  if (make && model) {
    const makeFirstWord = make.split(/\s+/)[0].toLowerCase();
    camera = (model.toLowerCase().startsWith(make.toLowerCase()) ||
      (makeFirstWord.length >= 3 && model.toLowerCase().startsWith(makeFirstWord)))
      ? model
      : `${make} ${model}`;
  } else {
    camera = model || make;
  }
  camera = camera.replace(/\s+/g, ' ').trim().toUpperCase();

  const parts = [];
  const fl = (typeof raw.focalLength35 === 'number' && raw.focalLength35 > 0)
    ? raw.focalLength35
    : raw.focalLength;
  const flStr = formatCleanNumber(fl, 1);
  if (flStr) parts.push(`${flStr}mm`);

  const fStr = formatCleanNumber(raw.fNumber, 1);
  if (fStr) parts.push(`f/${fStr}`);

  if (typeof raw.exposureTime === 'number' && raw.exposureTime > 0) {
    if (raw.exposureTime >= 1) {
      parts.push(`${formatCleanNumber(raw.exposureTime, 1)}s`);
    } else {
      const denom = Math.max(1, Math.round(1 / raw.exposureTime));
      parts.push(`1/${denom}s`);
    }
  }

  const isoVal = (typeof raw.iso === 'number' && raw.iso > 0) ? raw.iso : raw.isoSpeed;
  if (typeof isoVal === 'number' && isoVal > 0) {
    parts.push(`ISO ${Math.round(isoVal)}`);
  }

  const settings = parts.join(' · ');
  if (!camera && !settings) return null;
  return { camera, settings, raw };
}

async function extractExifFromFile(file) {
  try {
    // Read up to 2 MB (covers JPEG/PNG/WebP/HEIC EXIF headers without bloating memory)
    const slice = file.slice(0, Math.min(file.size, 2 * 1024 * 1024));
    const buffer = await slice.arrayBuffer();
    const tiffStart = findTiffStartInBuffer(buffer);
    if (tiffStart < 0) return null;
    const raw = parseTiffExif(new DataView(buffer), tiffStart);
    return formatExifSummary(raw);
  } catch (err) {
    return null;
  }
}

const wbTemplates = {
  minimal: {
    label: 'Minimal White',
    color: '#FFFFFF',
    pad: { t: 36, r: 36, b: 36, l: 36 },
    glass: false,
    outerFrame: false,
    editorialBorder: false,
    top: null,
    bottom: null
  },
  exif: {
    label: 'Classic EXIF',
    color: '#FFFFFF',
    pad: { t: 28, r: 28, b: 20, l: 28 },
    glass: false,
    outerFrame: false,
    editorialBorder: false,
    top: null,
    bottom: { type: 'exif', left: 'HASSELBLAD X2D 100C', right: '38mm · f/5.6 · 1/250s · ISO 64' }
  },
  cinematic: {
    label: 'Cinematic',
    color: '#0B0B0C',
    pad: { t: 54, r: 16, b: 44, l: 16 },
    glass: false,
    outerFrame: false,
    editorialBorder: false,
    top: null,
    bottom: { type: 'cinematic', center: '2.39:1' }
  },
  film: {
    label: 'Film',
    color: '#121214',
    pad: { t: 18, r: 20, b: 18, l: 20 },
    glass: false,
    outerFrame: false,
    editorialBorder: false,
    top: { type: 'film', left: 'PORTRA 400', right: '12A' },
    bottom: { type: 'film', left: '▶ 12', right: '35MM' }
  },
  editorial: {
    label: 'Editorial',
    color: '#FAF9F6',
    pad: { t: 28, r: 32, b: 28, l: 32 },
    glass: false,
    outerFrame: false,
    editorialBorder: true,
    top: { type: 'editorial', left: 'MONOGRAPH 04', right: 'P. 42' },
    bottom: { type: 'editorial', left: 'Valley Dusk', right: '37.74° N' }
  },
  glass: {
    label: 'Frosted Glass',
    color: '#FFFFFF',
    pad: { t: 30, r: 30, b: 22, l: 30 },
    glass: true,
    outerFrame: false,
    editorialBorder: false,
    top: null,
    bottom: { type: 'glass', left: 'HASSELBLAD X2D 100C', right: '38mm · f/5.6 · 1/250s · ISO 64' }
  },
  gallery: {
    label: 'Gallery Print',
    color: '#F5F3EE',
    pad: { t: 44, r: 44, b: 36, l: 44 },
    glass: false,
    outerFrame: true,
    editorialBorder: false,
    top: null,
    bottom: { type: 'gallery', center: 'Edition of 25' }
  }
};

const state = {
  template: 'minimal',
  ratio: 'original',
  color: '#FFFFFF',
  pad: { t: 36, r: 36, b: 36, l: 36 },
  format: 'jpeg',
  quality: 95,
  sourceName: 'recneo-sample',
  isLocalPhoto: false,
  localObjectUrl: null,
  sampleIndex: 0,
  detectedExif: null,
  metaOverrides: {}
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDefaultMetaForTemplate(key) {
  const tpl = wbTemplates[key];
  if (!tpl) return null;
  if (key === 'exif' || key === 'glass') {
    if (state.isLocalPhoto) {
      if (state.detectedExif) {
        return {
          left: state.detectedExif.camera || (key === 'glass' ? 'FROSTED MAT' : 'CAMERA'),
          right: state.detectedExif.settings || ''
        };
      }
      return { left: '', right: '' };
    }
    const sample = wbSamples[state.sampleIndex] || wbSamples[0];
    return { left: sample.camera, right: sample.settings };
  }
  if (key === 'film') {
    return { left: tpl.top.left, right: tpl.top.right };
  }
  if (key === 'editorial') {
    return { left: tpl.bottom.left, right: tpl.bottom.right };
  }
  if (key === 'cinematic' || key === 'gallery') {
    return { left: tpl.bottom.center, right: '' };
  }
  return null;
}

function getActiveMeta(key = state.template) {
  const defaults = getDefaultMetaForTemplate(key);
  if (!defaults) return null;
  const ov = state.metaOverrides[key] || {};
  return {
    left: ov.left !== undefined ? ov.left : defaults.left,
    right: ov.right !== undefined ? ov.right : defaults.right
  };
}

const STUDIO_I18N = {
  en: {
    cameraExif: 'Camera EXIF',
    camera: 'Camera',
    shootingInfo: 'Shooting Info',
    edited: 'Edited',
    autoDetected: 'Auto-detected',
    noExifFound: 'No EXIF found',
    sampleExif: 'Sample EXIF',
    editorialCaption: 'Editorial Caption',
    title: 'Title',
    coordsDate: 'Coordinates / Date',
    editable: 'Editable',
    filmMarkings: 'Film Markings',
    filmStock: 'Film Stock',
    frameNo: 'Frame No.',
    ratioLabel: 'Ratio Label',
    editionCaption: 'Edition Caption',
    caption: 'Caption',
    exifDetectedToast: (s) => `EXIF detected locally: ${s}`,
    loadedNoExifToast: 'Loaded locally in browser (no EXIF tags found).',
    stillLoading: 'Image is still loading…',
    rendering: 'Rendering…',
    exportBtn: 'Export Image',
    exportFailed: 'Export failed — please try with a local photo.',
    exportBlocked: 'Export blocked by browser security — try uploading a local photo.',
    exportedToast: (w, h, ext, mb) => `Exported ${w}×${h} ${ext} (${mb} MB)`
  },
  ja: {
    cameraExif: 'カメラEXIF情報',
    camera: 'カメラ機種',
    shootingInfo: '撮影設定',
    edited: '編集済み',
    autoDetected: '自動検出',
    noExifFound: 'EXIFなし',
    sampleExif: 'サンプルEXIF',
    editorialCaption: 'キャプション',
    title: 'タイトル',
    coordsDate: '座標・日付',
    editable: '編集可能',
    filmMarkings: 'フィルム表記',
    filmStock: 'フィルム銘柄',
    frameNo: 'コマ番号',
    ratioLabel: 'アスペクト表記',
    editionCaption: 'エディション表記',
    caption: 'テキスト',
    exifDetectedToast: (s) => `EXIFをローカルで自動検出しました: ${s}`,
    loadedNoExifToast: 'ブラウザ内で読み込みました（EXIF情報なし）',
    stillLoading: '画像を読み込み中です…',
    rendering: '書き出し中…',
    exportBtn: '画像を保存',
    exportFailed: '保存に失敗しました。端末の画像でお試しください。',
    exportBlocked: 'ブラウザのセキュリティ制限により保存できませんでした。ローカル写真を選択してください。',
    exportedToast: (w, h, ext, mb) => `${w}×${h} ${ext} を保存しました（${mb} MB）`
  },
  ko: {
    cameraExif: '카메라 EXIF 정보',
    camera: '카메라 모델',
    shootingInfo: '촬영 설정',
    edited: '수정됨',
    autoDetected: '자동 감지',
    noExifFound: 'EXIF 없음',
    sampleExif: '샘플 EXIF',
    editorialCaption: '캡션',
    title: '제목',
    coordsDate: '좌표 · 날짜',
    editable: '편집 가능',
    filmMarkings: '필름 표기',
    filmStock: '필름 종류',
    frameNo: '프레임 번호',
    ratioLabel: '비율 표기',
    editionCaption: '에디션 표기',
    caption: '텍스트',
    exifDetectedToast: (s) => `브라우저에서 EXIF를 자동 감지했습니다: ${s}`,
    loadedNoExifToast: '브라우저에서 불러왔습니다 (EXIF 정보 없음).',
    stillLoading: '이미지를 불러오는 중입니다…',
    rendering: '내보내는 중…',
    exportBtn: '이미지 저장',
    exportFailed: '저장에 실패했습니다. 로컬 사진으로 다시 시도해 주세요.',
    exportBlocked: '브라우저 보안 제한으로 저장할 수 없습니다. 로컬 사진을 선택해 주세요.',
    exportedToast: (w, h, ext, mb) => `${w}×${h} ${ext} 저장 완료 (${mb} MB)`
  }
};

function studioText() {
  const lang = ((window.RECNEO_STUDIO_CONFIG && window.RECNEO_STUDIO_CONFIG.lang) || document.documentElement.lang || 'en').toLowerCase();
  if (lang.startsWith('ja')) return STUDIO_I18N.ja;
  if (lang.startsWith('ko')) return STUDIO_I18N.ko;
  return STUDIO_I18N.en;
}

function syncMetaEditor() {
  const t = studioText();
  const section = document.getElementById('wb-meta-section');
  const heading = document.getElementById('wb-meta-heading');
  const badge = document.getElementById('wb-exif-badge');
  const resetBtn = document.getElementById('wb-exif-reset');
  const row2 = document.getElementById('wb-meta-row-2');
  const leftLabel = document.getElementById('wb-meta-left-label');
  const rightLabel = document.getElementById('wb-meta-right-label');
  const leftInput = document.getElementById('wb-meta-left');
  const rightInput = document.getElementById('wb-meta-right');

  const key = state.template;
  const meta = getActiveMeta(key);
  if (!meta) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const hasOverride = Boolean(state.metaOverrides[key] && (state.metaOverrides[key].left !== undefined || state.metaOverrides[key].right !== undefined));
  resetBtn.classList.toggle('hidden', !hasOverride);

  if (key === 'exif' || key === 'glass') {
    heading.textContent = t.cameraExif;
    leftLabel.textContent = t.camera;
    rightLabel.textContent = t.shootingInfo;
    leftInput.placeholder = 'e.g. LEICA Q3';
    rightInput.placeholder = 'e.g. 28mm · f/2.8 · 1/500s · ISO 100';
    row2.classList.remove('hidden');
    if (hasOverride) {
      badge.textContent = t.edited;
      badge.className = 'text-[10px] font-mono text-ink';
    } else if (state.isLocalPhoto) {
      badge.textContent = state.detectedExif ? t.autoDetected : t.noExifFound;
      badge.className = state.detectedExif ? 'text-[10px] font-mono text-ink' : 'text-[10px] font-mono text-muted';
    } else {
      badge.textContent = t.sampleExif;
      badge.className = 'text-[10px] font-mono text-muted';
    }
  } else if (key === 'editorial') {
    heading.textContent = t.editorialCaption;
    leftLabel.textContent = t.title;
    rightLabel.textContent = t.coordsDate;
    leftInput.placeholder = 'e.g. Valley Dusk';
    rightInput.placeholder = 'e.g. 37.74° N';
    row2.classList.remove('hidden');
    badge.textContent = hasOverride ? t.edited : t.editable;
    badge.className = 'text-[10px] font-mono text-muted';
  } else if (key === 'film') {
    heading.textContent = t.filmMarkings;
    leftLabel.textContent = t.filmStock;
    rightLabel.textContent = t.frameNo;
    leftInput.placeholder = 'e.g. PORTRA 400';
    rightInput.placeholder = 'e.g. 12A';
    row2.classList.remove('hidden');
    badge.textContent = hasOverride ? t.edited : t.editable;
    badge.className = 'text-[10px] font-mono text-muted';
  } else {
    heading.textContent = key === 'cinematic' ? t.ratioLabel : t.editionCaption;
    leftLabel.textContent = t.caption;
    leftInput.placeholder = key === 'cinematic' ? 'e.g. 2.39:1' : 'e.g. Edition of 25';
    row2.classList.add('hidden');
    badge.textContent = hasOverride ? t.edited : t.editable;
    badge.className = 'text-[10px] font-mono text-muted';
  }

  if (leftInput.value !== meta.left) leftInput.value = meta.left;
  if (rightInput.value !== meta.right) rightInput.value = meta.right;
}

function setMetaField(field, value) {
  if (!state.metaOverrides[state.template]) state.metaOverrides[state.template] = {};
  state.metaOverrides[state.template][field] = value;
  syncMetaEditor();
  applyPreviewFrame();
}

function resetTemplateMeta() {
  delete state.metaOverrides[state.template];
  syncMetaEditor();
  applyPreviewFrame();
}

function isDarkHex(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) || 255;
  const g = parseInt(full.slice(2, 4), 16) || 255;
  const b = parseInt(full.slice(4, 6), 16) || 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyPreviewFrame() {
  const tpl = wbTemplates[state.template];
  const f = document.getElementById('wb-frame');
  const topEl = document.getElementById('wb-top-bar');
  const botEl = document.getElementById('wb-bottom-bar');
  const glassBg = document.getElementById('wb-glass-bg');
  const dark = isDarkHex(state.color);

  // Glass backdrop visibility
  glassBg.classList.toggle('hidden', !tpl.glass);

  // Frame visual classes
  f.className = 'relative z-10 transition-all duration-300 flex flex-col justify-center overflow-hidden max-w-full';
  if (tpl.glass) {
    f.classList.add('backdrop-blur-xl', 'border', 'border-white/75', 'shadow-2xl');
    f.style.backgroundColor = hexToRgba(state.color, 0.62);
  } else if (tpl.outerFrame) {
    f.classList.add('border-[10px]', 'border-[#151517]', 'shadow-2xl');
    f.style.backgroundColor = state.color;
  } else if (tpl.editorialBorder) {
    f.classList.add('border', 'border-hairline', 'shadow-[0_24px_60px_rgba(0,0,0,0.08)]');
    f.style.backgroundColor = state.color;
  } else {
    f.classList.add('shadow-[0_24px_60px_rgba(0,0,0,0.09)]');
    f.style.backgroundColor = state.color;
  }

  // Padding & pixel-accurate aspect ratio preview (scales compactly inside mobile sticky preview)
  const isCompactMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
  const padScale = isCompactMobile ? 0.52 : 1;
  f.style.padding = `${Math.round(state.pad.t * padScale)}px ${Math.round(state.pad.r * padScale)}px ${Math.round(state.pad.b * padScale)}px ${Math.round(state.pad.l * padScale)}px`;
  const imgEl = document.getElementById('wb-img');
  if (imgEl && imgEl.parentElement) {
    imgEl.parentElement.classList.remove('bg-neutral-200/60');
    imgEl.parentElement.classList.add('min-h-0');
  }
  if (state.ratio === 'original') {
    f.style.aspectRatio = 'auto';
    f.style.height = '';
    f.style.width = '';
    f.style.maxHeight = isCompactMobile ? '100%' : '';
    if (imgEl) {
      imgEl.className = isCompactMobile
        ? 'max-h-[calc(36vh-72px)] w-auto max-w-full object-contain block'
        : 'max-h-[430px] w-auto max-w-full object-contain block';
    }
  } else {
    const [rw, rh] = state.ratio.split(':').map(Number);
    f.style.aspectRatio = `${rw} / ${rh}`;
    if (isCompactMobile) {
      f.style.maxHeight = '100%';
      f.style.height = `min(100%, calc((100vw - 64px) * ${(rh / rw).toFixed(4)}))`;
      f.style.width = '';
    } else {
      f.style.maxHeight = '';
      if (rw <= rh) {
        f.style.height = 'min(480px, 76vw)';
        f.style.width = '';
      } else {
        f.style.width = 'min(560px, 100%)';
        f.style.height = '';
      }
    }
    if (imgEl) imgEl.className = 'max-h-full max-w-full object-contain block';
  }

  // Top metadata row
  const meta = getActiveMeta(state.template);
  if (tpl.top) {
    if (tpl.top.type === 'film') {
      const filmLeft = escapeHtml(meta ? meta.left : tpl.top.left);
      const filmRight = escapeHtml(meta ? meta.right : tpl.top.right);
      topEl.innerHTML = `<span class="text-amber-400/80">${filmLeft}</span><span class="text-amber-400/80">${filmRight}</span>`;
    } else if (tpl.top.type === 'editorial') {
      const c = dark ? 'text-neutral-400' : 'text-muted';
      topEl.innerHTML = `<span class="${c} tracking-widest">${escapeHtml(tpl.top.left)}</span><span class="${c}">${escapeHtml(tpl.top.right)}</span>`;
    }
    topEl.classList.remove('hidden');
    topEl.classList.add('flex');
  } else {
    topEl.innerHTML = '';
    topEl.classList.add('hidden');
    topEl.classList.remove('flex');
  }

  // Bottom metadata row
  if (tpl.bottom) {
    const primary = dark ? 'text-white' : 'text-ink';
    const secondary = dark ? 'text-neutral-400' : 'text-muted';
    const leftText = escapeHtml(meta ? meta.left : (tpl.bottom.left || tpl.bottom.center || ''));
    const rightText = escapeHtml(meta ? meta.right : (tpl.bottom.right || ''));
    let hasBottomContent = true;

    if (tpl.bottom.type === 'exif') {
      if (!leftText && !rightText) {
        hasBottomContent = false;
      } else {
        botEl.innerHTML = `<div class="flex items-center justify-between font-mono text-[10px] gap-4"><span class="${primary} font-medium tracking-wider">${leftText}</span><span class="${secondary}">${rightText}</span></div>`;
      }
    } else if (tpl.bottom.type === 'cinematic') {
      if (!leftText) {
        hasBottomContent = false;
      } else {
        botEl.innerHTML = `<div class="text-center font-mono text-[9px] tracking-[0.3em] ${secondary} pt-1">${leftText}</div>`;
      }
    } else if (tpl.bottom.type === 'film') {
      const frameNum = escapeHtml((meta && meta.right ? meta.right.replace(/[^0-9]/g, '') : '') || '12');
      botEl.innerHTML = `<div class="flex items-center justify-between font-mono text-[9px] text-amber-400/70"><span>▶ ${frameNum}</span><span>${escapeHtml(tpl.bottom.right)}</span></div>`;
    } else if (tpl.bottom.type === 'editorial') {
      if (!leftText && !rightText) {
        hasBottomContent = false;
      } else {
        botEl.innerHTML = `<div class="flex items-baseline justify-between gap-4"><span class="font-serif italic text-[19px] ${primary}">${leftText}</span><span class="font-mono text-[9px] ${secondary}">${rightText}</span></div>`;
      }
    } else if (tpl.bottom.type === 'glass') {
      if (!leftText && !rightText) {
        hasBottomContent = false;
      } else {
        const glassText = dark ? 'text-white/80' : 'text-ink/75';
        botEl.innerHTML = `<div class="flex items-center justify-between font-mono text-[9px] ${glassText} gap-4"><span>${leftText}</span><span>${rightText}</span></div>`;
      }
    } else if (tpl.bottom.type === 'gallery') {
      if (!leftText) {
        hasBottomContent = false;
      } else {
        botEl.innerHTML = `<div class="text-center font-serif italic text-[14px] ${secondary} pt-1">${leftText}</div>`;
      }
    }

    if (hasBottomContent) {
      botEl.classList.remove('hidden');
    } else {
      botEl.innerHTML = '';
      botEl.classList.add('hidden');
    }
  } else {
    botEl.innerHTML = '';
    botEl.classList.add('hidden');
  }

  updateOutputReadout();
}

function setWbTemplate(key) {
  if (!wbTemplates[key]) return;
  state.template = key;
  const tpl = wbTemplates[key];
  state.color = tpl.color;
  state.pad = { ...tpl.pad };

  syncColorInputs(tpl.color.toUpperCase());
  syncWbSliders(tpl.pad.t, tpl.pad.r, tpl.pad.b, tpl.pad.l);

  document.querySelectorAll('.wb-tpl').forEach(btn => {
    btn.className = btn.dataset.tpl === key
      ? 'wb-tpl shrink-0 px-3.5 py-1.5 text-[12px] bg-white text-ink font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-all'
      : 'wb-tpl shrink-0 px-3.5 py-1.5 text-[12px] text-muted hover:text-ink transition-all';
  });

  syncMetaEditor();
  applyPreviewFrame();
}

function setWbSample(i) {
  const sample = wbSamples[i];
  if (!sample) return;
  const img = document.getElementById('wb-img');
  img.crossOrigin = 'anonymous';
  img.src = sample.url;
  document.getElementById('wb-glass-bg').src = sample.url;
  state.sourceName = `recneo-sample-${i + 1}`;
  state.isLocalPhoto = false;
  state.sampleIndex = i;
  state.detectedExif = null;
  delete state.metaOverrides.exif;
  delete state.metaOverrides.glass;
  document.querySelectorAll('.wb-s').forEach((b, idx) => {
    b.className = idx === i
      ? 'wb-s w-9 h-9 overflow-hidden border border-ink transition-all'
      : 'wb-s w-9 h-9 overflow-hidden border border-transparent opacity-55 hover:opacity-100 transition-all';
  });
  syncMetaEditor();
  applyPreviewFrame();
}

async function loadLocalFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  if (state.localObjectUrl) {
    URL.revokeObjectURL(state.localObjectUrl);
  }
  const objUrl = URL.createObjectURL(file);
  state.localObjectUrl = objUrl;
  const img = document.getElementById('wb-img');
  img.removeAttribute('crossorigin');
  img.src = objUrl;
  document.getElementById('wb-glass-bg').src = objUrl;
  state.sourceName = file.name.replace(/\.[^.]+$/, '') || 'recneo-photo';
  state.isLocalPhoto = true;
  delete state.metaOverrides.exif;
  delete state.metaOverrides.glass;

  const exif = await extractExifFromFile(file);
  state.detectedExif = exif;
  syncMetaEditor();
  applyPreviewFrame();

  const t = studioText();
  if (exif) {
    const summary = [exif.camera, exif.settings].filter(Boolean).join(' · ');
    showToast(t.exifDetectedToast(summary));
  } else {
    showToast(t.loadedNoExifToast);
  }
}

function handleFileSelect(e) {
  loadLocalFile(e.target.files[0]);
}
function handleDragOver(e) {
  e.preventDefault();
  document.getElementById('wb-dropzone').classList.add('ring-1', 'ring-ink/30');
}
function handleDragLeave(e) {
  document.getElementById('wb-dropzone').classList.remove('ring-1', 'ring-ink/30');
}
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('wb-dropzone').classList.remove('ring-1', 'ring-ink/30');
  loadLocalFile(e.dataTransfer.files[0]);
}

function setWbRatio(r) {
  state.ratio = r;
  document.querySelectorAll('.wb-r').forEach(b => {
    b.className = b.dataset.r === r
      ? 'wb-r pb-1 text-ink border-b border-ink transition-all'
      : 'wb-r pb-1 text-muted border-b border-transparent hover:text-ink transition-all';
  });
  applyPreviewFrame();
}

function syncColorInputs(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const fullHex = '#' + full.toUpperCase();
  document.getElementById('wb-hex').value = fullHex;
  const picker = document.getElementById('wb-color-picker');
  if (picker) picker.value = fullHex;
  const swatch = document.getElementById('wb-color-swatch');
  if (swatch) swatch.style.backgroundColor = fullHex;
}

function setWbColor(hex) {
  let val = hex.trim();
  if (!val.startsWith('#')) val = '#' + val;
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val)) return;
  const clean = val.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  state.color = '#' + full.toUpperCase();
  syncColorInputs(state.color);
  applyPreviewFrame();
}

function syncWbSliders(t, r, b, l) {
  const vals = { t, r, b, l };
  Object.entries(vals).forEach(([k, v]) => {
    document.getElementById('r-' + k).value = v;
    document.getElementById('v-' + k).textContent = v;
  });
  const avg = Math.round((t + r + b + l) / 4);
  const pct = Math.min(25, Math.max(0, Math.round(avg / 3.6)));
  document.getElementById('wb-uni-range').value = pct;
  document.getElementById('wb-uni-val').textContent = `${pct}%`;

  const hasDiffSides = !(t === r && r === b && b === l);
  const toggle = document.getElementById('wb-ind-toggle');
  if (toggle) toggle.checked = hasDiffSides;
  toggleWbIndependent(hasDiffSides);
}

function setWbUniform(pct) {
  document.getElementById('wb-uni-val').textContent = `${pct}%`;
  const px = Math.round(pct * 3.6);
  state.pad = { t: px, r: px, b: px, l: px };
  ['t', 'r', 'b', 'l'].forEach(k => {
    document.getElementById('r-' + k).value = px;
    document.getElementById('v-' + k).textContent = px;
  });
  applyPreviewFrame();
}

function toggleWbIndependent(on) {
  document.getElementById('wb-uni').classList.toggle('hidden', on);
  document.getElementById('wb-ind').classList.toggle('hidden', !on);
}

function setWbInd() {
  const t = Number(document.getElementById('r-t').value);
  const r = Number(document.getElementById('r-r').value);
  const b = Number(document.getElementById('r-b').value);
  const l = Number(document.getElementById('r-l').value);
  state.pad = { t, r, b, l };
  document.getElementById('v-t').textContent = t;
  document.getElementById('v-r').textContent = r;
  document.getElementById('v-b').textContent = b;
  document.getElementById('v-l').textContent = l;
  applyPreviewFrame();
}

function setExportFormat(fmt) {
  state.format = fmt;
  document.querySelectorAll('.wb-fmt').forEach(b => {
    b.className = b.dataset.fmt === fmt
      ? 'wb-fmt pb-0.5 text-ink border-b border-ink transition-all'
      : 'wb-fmt pb-0.5 text-muted border-b border-transparent hover:text-ink transition-all';
  });
  document.getElementById('wb-quality-wrap').classList.toggle('hidden', fmt === 'png');
  document.getElementById('wb-png-note').classList.toggle('hidden', fmt !== 'png');
}

function setExportQuality(val) {
  state.quality = Number(val);
  document.getElementById('wb-quality-val').textContent = `${state.quality}%`;
}

// =========================================================================
// CANVAS LAYOUT & HIGH-RES LOCAL EXPORT ENGINE
// =========================================================================
function computeExportMetrics(natW, natH) {
  const tpl = wbTemplates[state.template];
  const baseRef = Math.min(natW, natH);
  // Convert preview px (36px ~ 8.5% of image short edge) cleanly to full-res pixels
  const unitScale = baseRef / 420;

  const padT = Math.round(state.pad.t * unitScale);
  const padR = Math.round(state.pad.r * unitScale);
  const padB = Math.round(state.pad.b * unitScale);
  const padL = Math.round(state.pad.l * unitScale);

  const meta = getActiveMeta(state.template);
  const hasBottomBar = Boolean(
    tpl.bottom && (
      tpl.bottom.type === 'film' ||
      (meta && (meta.left || meta.right))
    )
  );

  const topBarH = tpl.top ? Math.round(baseRef * 0.048) : 0;
  const botBarH = hasBottomBar ? Math.round(baseRef * (tpl.bottom.type === 'editorial' ? 0.075 : 0.056)) : 0;
  const outerStroke = tpl.outerFrame ? Math.round(baseRef * 0.036) : 0;
  const glassOuter = tpl.glass ? Math.round(baseRef * 0.09) : 0;

  // Minimum card size to hold original image + paddings + metadata bars
  let cardW = natW + padL + padR;
  let cardH = natH + padT + padB + topBarH + botBarH;

  // Total output size (including outer frame or frosted glass backdrop margin)
  let totalW = cardW + outerStroke * 2 + glassOuter * 2;
  let totalH = cardH + outerStroke * 2 + glassOuter * 2;

  // Adjust to target aspect ratio without cropping the photograph
  if (state.ratio !== 'original') {
    const [rw, rh] = state.ratio.split(':').map(Number);
    const targetRatio = rw / rh;
    const currentRatio = totalW / totalH;
    if (currentRatio < targetRatio) {
      totalW = Math.round(totalH * targetRatio);
    } else {
      totalH = Math.round(totalW / targetRatio);
    }
    cardW = totalW - outerStroke * 2 - glassOuter * 2;
    cardH = totalH - outerStroke * 2 - glassOuter * 2;
  }

  // Safe Canvas pixel area cap (iOS Safari ~16.7MP; Desktop ~36MP)
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const maxPixels = isIOS ? 15000000 : 36000000;
  const maxDim = isIOS ? 4096 : 8192;
  let scale = 1;
  if (totalW * totalH > maxPixels) {
    scale = Math.min(scale, Math.sqrt(maxPixels / (totalW * totalH)));
  }
  if (totalW > maxDim || totalH > maxDim) {
    scale = Math.min(scale, maxDim / Math.max(totalW, totalH));
  }

  return {
    scale,
    totalW: Math.round(totalW * scale),
    totalH: Math.round(totalH * scale),
    cardW: Math.round(cardW * scale),
    cardH: Math.round(cardH * scale),
    padT: Math.round(padT * scale),
    padR: Math.round(padR * scale),
    padB: Math.round(padB * scale),
    padL: Math.round(padL * scale),
    topBarH: Math.round(topBarH * scale),
    botBarH: Math.round(botBarH * scale),
    outerStroke: Math.round(outerStroke * scale),
    glassOuter: Math.round(glassOuter * scale),
    baseRef: baseRef * scale
  };
}

function updateOutputReadout() {
  const img = document.getElementById('wb-img');
  if (!img.naturalWidth || !img.naturalHeight) return;
  document.getElementById('wb-img-meta').textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
  const m = computeExportMetrics(img.naturalWidth, img.naturalHeight);
  document.getElementById('wb-out-size').textContent = `${m.totalW} × ${m.totalH} px`;
}

function drawCoverImage(ctx, img, dx, dy, dw, dh) {
  const ir = img.naturalWidth / img.naturalHeight;
  const dr = dw / dh;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawSpacedText(ctx, text, x, y, letterSpacing, align) {
  if (!letterSpacing) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const chars = [...text];
  const totalW = chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) + letterSpacing * (chars.length - 1);
  let curX = align === 'center' ? x - totalW / 2 : (align === 'right' ? x - totalW : x);
  ctx.textAlign = 'left';
  chars.forEach(ch => {
    ctx.fillText(ch, curX, y);
    curX += ctx.measureText(ch).width + letterSpacing;
  });
}

async function exportFramedImage() {
  const t = studioText();
  const img = document.getElementById('wb-img');
  if (!img.complete || !img.naturalWidth) {
    showToast(t.stillLoading);
    return;
  }

  const btn = document.getElementById('wb-export-btn');
  const btnLabel = btn.querySelector('.wb-export-label') || btn;
  btn.disabled = true;
  btnLabel.textContent = t.rendering;

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const tpl = wbTemplates[state.template];
    const m = computeExportMetrics(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = m.totalW;
    canvas.height = m.totalH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cardX = m.glassOuter + m.outerStroke;
    const cardY = m.glassOuter + m.outerStroke;

    // 1. Background / Frosted Glass Backdrop / Gallery Outer Frame
    if (tpl.glass) {
      ctx.fillStyle = '#EFECE6';
      ctx.fillRect(0, 0, m.totalW, m.totalH);

      ctx.save();
      const blurPx = Math.max(12, Math.round(m.baseRef * 0.045));
      if ('filter' in ctx) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      ctx.globalAlpha = 0.65;
      const expand = blurPx * 2;
      drawCoverImage(ctx, img, -expand, -expand, m.totalW + expand * 2, m.totalH + expand * 2);
      ctx.restore();

      // Soft shadow under frosted card
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
      ctx.shadowBlur = Math.round(m.baseRef * 0.06);
      ctx.shadowOffsetY = Math.round(m.baseRef * 0.02);
      ctx.fillStyle = hexToRgba(state.color, 0.66);
      ctx.fillRect(cardX, cardY, m.cardW, m.cardH);
      ctx.restore();

      // Translucent white border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = Math.max(1, Math.round(m.baseRef * 0.0025));
      ctx.strokeRect(cardX, cardY, m.cardW, m.cardH);
    } else if (tpl.outerFrame) {
      ctx.fillStyle = '#151517';
      ctx.fillRect(0, 0, m.totalW, m.totalH);
      ctx.fillStyle = state.color;
      ctx.fillRect(cardX, cardY, m.cardW, m.cardH);
    } else {
      ctx.fillStyle = state.color;
      ctx.fillRect(0, 0, m.totalW, m.totalH);
      if (tpl.editorialBorder) {
        ctx.strokeStyle = '#E6E4DF';
        ctx.lineWidth = Math.max(1, Math.round(m.baseRef * 0.002));
        ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, m.totalW - ctx.lineWidth, m.totalH - ctx.lineWidth);
      }
    }

    // 2. Compute Image Draw Box inside Card
    const availW = Math.max(1, m.cardW - m.padL - m.padR);
    const availH = Math.max(1, m.cardH - m.padT - m.padB - m.topBarH - m.botBarH);
    const imgAspect = img.naturalWidth / img.naturalHeight;
    let drawW = availW;
    let drawH = drawW / imgAspect;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * imgAspect;
    }
    const imgX = cardX + m.padL + (availW - drawW) / 2;
    const imgY = cardY + m.padT + m.topBarH + (availH - drawH) / 2;

    ctx.drawImage(img, imgX, imgY, drawW, drawH);

    // 3. Draw Top & Bottom Template Typography
    const dark = isDarkHex(state.color);
    const primaryText = dark ? '#FFFFFF' : '#0E0E0E';
    const secondaryText = dark ? '#A3A3A3' : '#787672';
    const meta = getActiveMeta(state.template);
    const metaLeft = meta ? meta.left : '';
    const metaRight = meta ? meta.right : '';

    // Top Bar
    if (tpl.top) {
      const topY = imgY - m.topBarH * 0.42;
      const fontSize = Math.max(11, Math.round(m.baseRef * 0.022));
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;

      if (tpl.top.type === 'film') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
        if (metaLeft) drawSpacedText(ctx, metaLeft, imgX, topY, fontSize * 0.06, 'left');
        if (metaRight) drawSpacedText(ctx, metaRight, imgX + drawW, topY, fontSize * 0.06, 'right');
      } else if (tpl.top.type === 'editorial') {
        ctx.fillStyle = secondaryText;
        drawSpacedText(ctx, tpl.top.left, imgX, topY, fontSize * 0.18, 'left');
        drawSpacedText(ctx, tpl.top.right, imgX + drawW, topY, fontSize * 0.06, 'right');
      }
    }

    // Bottom Bar
    if (tpl.bottom && m.botBarH > 0) {
      const botY = imgY + drawH + m.botBarH * 0.58;
      ctx.textBaseline = 'middle';

      if (tpl.bottom.type === 'exif') {
        const fontSize = Math.max(12, Math.round(m.baseRef * 0.024));
        ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = primaryText;
        if (metaLeft) drawSpacedText(ctx, metaLeft, imgX, botY, fontSize * 0.08, 'left');
        ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = secondaryText;
        if (metaRight) drawSpacedText(ctx, metaRight, imgX + drawW, botY, 0, 'right');
      } else if (tpl.bottom.type === 'cinematic') {
        const fontSize = Math.max(11, Math.round(m.baseRef * 0.022));
        ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = secondaryText;
        if (metaLeft) drawSpacedText(ctx, metaLeft, imgX + drawW / 2, botY, fontSize * 0.3, 'center');
      } else if (tpl.bottom.type === 'film') {
        const fontSize = Math.max(11, Math.round(m.baseRef * 0.022));
        const frameNum = (metaRight ? metaRight.replace(/[^0-9]/g, '') : '') || '12';
        ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
        drawSpacedText(ctx, `▶ ${frameNum}`, imgX, botY, fontSize * 0.05, 'left');
        drawSpacedText(ctx, tpl.bottom.right, imgX + drawW, botY, fontSize * 0.05, 'right');
      } else if (tpl.bottom.type === 'editorial') {
        const serifSize = Math.max(18, Math.round(m.baseRef * 0.048));
        const monoSize = Math.max(11, Math.round(m.baseRef * 0.022));
        ctx.font = `italic 400 ${serifSize}px "Instrument Serif", Georgia, serif`;
        ctx.fillStyle = primaryText;
        ctx.textAlign = 'left';
        if (metaLeft) ctx.fillText(metaLeft, imgX, botY);
        ctx.font = `400 ${monoSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = secondaryText;
        ctx.textAlign = 'right';
        if (metaRight) ctx.fillText(metaRight, imgX + drawW, botY);
      } else if (tpl.bottom.type === 'glass') {
        const fontSize = Math.max(11, Math.round(m.baseRef * 0.022));
        ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.82)' : 'rgba(14,14,14,0.75)';
        if (metaLeft) drawSpacedText(ctx, metaLeft, imgX, botY, fontSize * 0.08, 'left');
        if (metaRight) drawSpacedText(ctx, metaRight, imgX + drawW, botY, 0, 'right');
      } else if (tpl.bottom.type === 'gallery') {
        const serifSize = Math.max(15, Math.round(m.baseRef * 0.036));
        ctx.font = `italic 400 ${serifSize}px "Instrument Serif", Georgia, serif`;
        ctx.fillStyle = secondaryText;
        ctx.textAlign = 'center';
        if (metaLeft) ctx.fillText(metaLeft, imgX + drawW / 2, botY);
      }
    }

    // 4. Encode & Trigger Local Download
    const mime = state.format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = state.format === 'png' ? 'png' : 'jpg';
    const quality = state.format === 'png' ? undefined : state.quality / 100;

    canvas.toBlob((blob) => {
      if (!blob) {
        showToast(t.exportFailed);
        btn.disabled = false;
        btnLabel.textContent = t.exportBtn;
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${state.sourceName}-${state.template}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
      showToast(t.exportedToast(m.totalW, m.totalH, ext.toUpperCase(), sizeMB));
      btn.disabled = false;
      btnLabel.textContent = t.exportBtn;
    }, mime, quality);
  } catch (err) {
    console.error(err);
    showToast(t.exportBlocked);
    btn.disabled = false;
    btnLabel.textContent = t.exportBtn;
  }
}

// Initialize on load
window.addEventListener('DOMContentLoaded', () => {
  const img = document.getElementById('wb-img');
  img.addEventListener('load', updateOutputReadout);

  const params = new URLSearchParams(window.location.search);
  const initTpl = params.get('template');

  // Check for photo + EXIF handoff from exif-editor.html
  try {
    const rawHandoff = sessionStorage.getItem('recneo_exif_handoff');
    if (rawHandoff) {
      sessionStorage.removeItem('recneo_exif_handoff');
      const h = JSON.parse(rawHandoff);
      if (h.dataUrl) {
        img.removeAttribute('crossorigin');
        img.src = h.dataUrl;
        document.getElementById('wb-glass-bg').src = h.dataUrl;
        state.isLocalPhoto = true;
        state.sourceName = (h.name || 'recneo-photo').replace(/\.[^.]+$/, '');
      }
      if (h.camera || h.settings) {
        state.isLocalPhoto = true;
        state.detectedExif = { camera: h.camera || '', settings: h.settings || '', raw: null };
      }
    }
  } catch (_) {}

  const cfg = window.RECNEO_STUDIO_CONFIG || {};
  const fallbackTpl = (cfg.defaultTemplate && wbTemplates[cfg.defaultTemplate]) ? cfg.defaultTemplate : 'minimal';
  setWbTemplate(initTpl && wbTemplates[initTpl] ? initTpl : fallbackTpl);

  const validRatios = new Set(['original', '1:1', '4:5', '3:4', '3:2', '16:9', '9:16']);
  const initRatio = params.get('ratio');
  const targetRatio = (initRatio && validRatios.has(initRatio))
    ? initRatio
    : (cfg.defaultRatio && validRatios.has(cfg.defaultRatio) ? cfg.defaultRatio : 'original');
  if (targetRatio !== 'original') {
    setWbRatio(targetRatio);
  }
  if (img.complete && img.naturalWidth) updateOutputReadout();

  let lastCompact = window.innerWidth < 1024;
  window.addEventListener('resize', () => {
    const nowCompact = window.innerWidth < 1024;
    if (nowCompact !== lastCompact) {
      lastCompact = nowCompact;
      applyPreviewFrame();
    }
  });
});

function setWhiteBorderPreset(ratio, uniformPct, color) {
  if (state.template !== 'minimal') setWbTemplate('minimal');
  if (color) setWbColor(color);
  if (typeof uniformPct === 'number') {
    document.getElementById('wb-uni-range').value = uniformPct;
    const toggle = document.getElementById('wb-ind-toggle');
    if (toggle) toggle.checked = false;
    toggleWbIndependent(false);
    setWbUniform(uniformPct);
  }
  if (ratio) setWbRatio(ratio);
}

function setFilmStockPreset(stock, frameNo) {
  if (state.template !== 'film') setWbTemplate('film');
  if (!state.metaOverrides.film) state.metaOverrides.film = {};
  state.metaOverrides.film.left = stock;
  if (frameNo) state.metaOverrides.film.right = frameNo;
  syncMetaEditor();
  applyPreviewFrame();
}
