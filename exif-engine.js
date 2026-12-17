/**
 * Recneo Local EXIF Engine (Zero-Dependency, 100% Client-Side)
 * - Lossless metadata inspection for JPEG, PNG, WebP, TIFF/DNG, and embedded Exif blocks
 * - Lossless binary metadata stripping for JPEG, PNG, and WebP (preserves pixels & ICC color profiles)
 * - Lossless EXIF writing for JPEG (APP1) and PNG (eXIf chunk with IEEE CRC32)
 * - Zero-dependency uncompressed ZIP builder for batch downloads
 */
(function (global) {
  'use strict';

  // =========================================================================
  // CRC32 TABLE (Shared by PNG eXIf writer & ZIP builder)
  // =========================================================================
  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(bytes, start = 0, end = bytes.length) {
    let c = 0xFFFFFFFF;
    for (let i = start; i < end; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // =========================================================================
  // BINARY HELPERS
  // =========================================================================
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

  function readRational(view, offset, little, signed) {
    if (offset + 8 > view.byteLength) return null;
    const num = signed ? view.getInt32(offset, little) : view.getUint32(offset, little);
    const den = signed ? view.getInt32(offset + 4, little) : view.getUint32(offset + 4, little);
    return den ? num / den : null;
  }

  function readTagValue(view, tiffStart, entryOffset, little) {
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
    if (type === 1) {
      return view.getUint8(valueOffset);
    }
    if (type === 3) {
      return valueOffset + 2 <= view.byteLength ? view.getUint16(valueOffset, little) : null;
    }
    if (type === 4) {
      return valueOffset + 4 <= view.byteLength ? view.getUint32(valueOffset, little) : null;
    }
    if (type === 5 || type === 10) {
      const signed = type === 10;
      if (count === 1) return readRational(view, valueOffset, little, signed);
      const arr = [];
      for (let i = 0; i < Math.min(count, 8); i++) {
        const val = readRational(view, valueOffset + i * 8, little, signed);
        if (val !== null) arr.push(val);
      }
      return arr;
    }
    return null;
  }

  // Standard EXIF / TIFF / GPS tag names for Full Metadata inspection
  const IFD0_TAG_NAMES = {
    0x0100: 'ImageWidth', 0x0101: 'ImageLength', 0x0102: 'BitsPerSample',
    0x0103: 'Compression', 0x010E: 'ImageDescription', 0x010F: 'Make',
    0x0110: 'Model', 0x0112: 'Orientation', 0x011A: 'XResolution',
    0x011B: 'YResolution', 0x0128: 'ResolutionUnit', 0x0131: 'Software',
    0x0132: 'DateTime', 0x013B: 'Artist', 0x013E: 'WhitePoint',
    0x0213: 'YCbCrPositioning', 0x8298: 'Copyright',
    0x8769: 'ExifIFDPointer', 0x8825: 'GPSInfoIFDPointer'
  };

  const EXIF_TAG_NAMES = {
    0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8822: 'ExposureProgram',
    0x8827: 'ISOSpeedRatings', 0x8830: 'SensitivityType', 0x8832: 'RecommendedExposureIndex',
    0x8833: 'ISOSpeed', 0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal',
    0x9004: 'CreateDate', 0x9010: 'OffsetTime', 0x9011: 'OffsetTimeOriginal',
    0x9012: 'OffsetTimeDigitized', 0x9101: 'ComponentsConfiguration',
    0x9102: 'CompressedBitsPerPixel', 0x9201: 'ShutterSpeedValue',
    0x9202: 'ApertureValue', 0x9203: 'BrightnessValue', 0x9204: 'ExposureBiasValue',
    0x9205: 'MaxApertureValue', 0x9206: 'SubjectDistance', 0x9207: 'MeteringMode',
    0x9208: 'LightSource', 0x9209: 'Flash', 0x920A: 'FocalLength',
    0x9214: 'SubjectArea', 0x927C: 'MakerNote', 0x9286: 'UserComment',
    0x9290: 'SubSecTime', 0x9291: 'SubSecTimeOriginal', 0x9292: 'SubSecTimeDigitized',
    0xA000: 'FlashpixVersion', 0xA001: 'ColorSpace', 0xA002: 'PixelXDimension',
    0xA003: 'PixelYDimension', 0xA005: 'InteropIFDPointer', 0xA20E: 'FocalPlaneXResolution',
    0xA20F: 'FocalPlaneYResolution', 0xA210: 'FocalPlaneResolutionUnit',
    0xA217: 'SensingMethod', 0xA300: 'FileSource', 0xA301: 'SceneType',
    0xA401: 'CustomRendered', 0xA402: 'ExposureMode', 0xA403: 'WhiteBalance',
    0xA404: 'DigitalZoomRatio', 0xA405: 'FocalLengthIn35mmFilm',
    0xA406: 'SceneCaptureType', 0xA407: 'GainControl', 0xA408: 'Contrast',
    0xA409: 'Saturation', 0xA40A: 'Sharpness', 0xA40C: 'SubjectDistanceRange',
    0xA420: 'ImageUniqueID', 0xA430: 'CameraOwnerName', 0xA431: 'BodySerialNumber',
    0xA432: 'LensSpecification', 0xA433: 'LensMake', 0xA434: 'LensModel',
    0xA435: 'LensSerialNumber', 0xA460: 'CompositeImage'
  };

  const GPS_TAG_NAMES = {
    0x0000: 'GPSVersionID', 0x0001: 'GPSLatitudeRef', 0x0002: 'GPSLatitude',
    0x0003: 'GPSLongitudeRef', 0x0004: 'GPSLongitude', 0x0005: 'GPSAltitudeRef',
    0x0006: 'GPSAltitude', 0x0007: 'GPSTimeStamp', 0x0008: 'GPSSatellites',
    0x0009: 'GPSStatus', 0x000A: 'GPSMeasureMode', 0x000B: 'GPSDOP',
    0x000C: 'GPSSpeedRef', 0x000D: 'GPSSpeed', 0x0010: 'GPSImgDirectionRef',
    0x0011: 'GPSImgDirection', 0x0012: 'GPSMapDatum', 0x001B: 'GPSProcessingMethod',
    0x001D: 'GPSDateStamp', 0x001F: 'GPSHPositioningError'
  };

  function readDisplayTagValue(view, tiffStart, entryOffset, little, tag, group) {
    const type = view.getUint16(entryOffset + 2, little);
    const count = view.getUint32(entryOffset + 4, little);
    const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    const unitSize = typeSizes[type] || 1;
    const totalBytes = unitSize * count;
    const valueOffset = totalBytes <= 4
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, little);

    if (valueOffset < 0 || valueOffset >= view.byteLength) return '';

    // Binary / undefined large payloads (e.g. MakerNote)
    if (tag === 0x927C || (type === 7 && count > 16) || (type === 1 && count > 16)) {
      return `<Binary · ${totalBytes} bytes>`;
    }

    if (type === 2) {
      return readAscii(view, valueOffset, count);
    }
    if (type === 7) {
      // Printable ASCII version tags (ExifVersion 0232, FlashpixVersion 0100)
      const txt = readAscii(view, valueOffset, count);
      if (txt && txt.length === count) return txt;
      const bytes = [];
      for (let i = 0; i < Math.min(count, 8); i++) {
        if (valueOffset + i < view.byteLength) bytes.push(view.getUint8(valueOffset + i));
      }
      return bytes.join(', ');
    }
    if (type === 1) {
      if (count === 1) return String(view.getUint8(valueOffset));
      const arr = [];
      for (let i = 0; i < Math.min(count, 8); i++) {
        if (valueOffset + i < view.byteLength) arr.push(view.getUint8(valueOffset + i));
      }
      return arr.join('.');
    }
    if (type === 3 || type === 4 || type === 9) {
      const readNum = (off) => {
        if (type === 3) return off + 2 <= view.byteLength ? view.getUint16(off, little) : null;
        if (type === 4) return off + 4 <= view.byteLength ? view.getUint32(off, little) : null;
        return off + 4 <= view.byteLength ? view.getInt32(off, little) : null;
      };
      if (count === 1) {
        const v = readNum(valueOffset);
        if (v === null) return '';
        if (group === 'IFD0' && tag === 0x0112) {
          const map = { 1: '1 (Normal)', 3: '3 (Rotate 180)', 6: '6 (Rotate 90 CW)', 8: '8 (Rotate 270 CW)' };
          return map[v] || String(v);
        }
        if (group === 'Exif' && tag === 0xA001) {
          return v === 1 ? 'sRGB' : (v === 65535 ? 'Uncalibrated' : String(v));
        }
        if (group === 'Exif' && tag === 0xA403) {
          return v === 0 ? 'Auto' : (v === 1 ? 'Manual' : String(v));
        }
        return String(v);
      }
      const arr = [];
      for (let i = 0; i < Math.min(count, 6); i++) {
        const v = readNum(valueOffset + i * unitSize);
        if (v !== null) arr.push(v);
      }
      return arr.join(', ') + (count > 6 ? '…' : '');
    }
    if (type === 5 || type === 10) {
      const signed = type === 10;
      if (count === 1) {
        const v = readRational(view, valueOffset, little, signed);
        if (v === null) return '';
        if (group === 'Exif' && tag === 0x829A) return formatShutter(v) || String(v);
        if (group === 'Exif' && tag === 0x829D) return `f/${formatCleanNumber(v, 1)}`;
        if (group === 'Exif' && tag === 0x920A) return `${formatCleanNumber(v, 1)} mm`;
        return Number(v.toFixed(4)).toString();
      }
      const arr = [];
      for (let i = 0; i < Math.min(count, 6); i++) {
        const v = readRational(view, valueOffset + i * 8, little, signed);
        if (v !== null) arr.push(Number(v.toFixed(4)));
      }
      if (group === 'GPS' && (tag === 0x0002 || tag === 0x0004) && arr.length === 3) {
        return `${arr[0]}° ${arr[1]}' ${arr[2]}"`;
      }
      if (group === 'GPS' && tag === 0x0007 && arr.length === 3) {
        return arr.map(n => String(Math.round(n)).padStart(2, '0')).join(':') + ' UTC';
      }
      return arr.join(', ');
    }
    return '';
  }

  function parseIfd(view, tiffStart, ifdOffset, little, tagMap, group, nameDict) {
    const start = tiffStart + ifdOffset;
    if (start < 0 || start + 2 > view.byteLength) return { values: {}, count: 0, tags: [] };
    const entries = view.getUint16(start, little);
    const values = {};
    const tags = [];
    let validCount = 0;
    for (let i = 0; i < entries; i++) {
      const entryOffset = start + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      validCount++;
      const tag = view.getUint16(entryOffset, little);
      if (tagMap[tag]) {
        values[tagMap[tag]] = readTagValue(view, tiffStart, entryOffset, little);
      }
      // Skip internal sub-IFD pointers in Full Metadata display
      if (tag !== 0x8769 && tag !== 0x8825 && tag !== 0xA005) {
        const tagHex = '0x' + tag.toString(16).toUpperCase().padStart(4, '0');
        const name = (nameDict && nameDict[tag]) || `Tag ${tagHex}`;
        const displayVal = readDisplayTagValue(view, tiffStart, entryOffset, little, tag, group);
        if (displayVal !== '') {
          tags.push({ group, tagHex, name, value: displayVal });
        }
      }
    }
    return { values, count: validCount, tags };
  }

  function dmsToDecimal(dms, ref) {
    if (!Array.isArray(dms) || dms.length < 2) return null;
    const d = Number(dms[0]) || 0;
    const m = Number(dms[1]) || 0;
    const s = Number(dms[2]) || 0;
    let dec = d + m / 60 + s / 3600;
    if (!Number.isFinite(dec)) return null;
    if (ref === 'S' || ref === 'W') dec = -Math.abs(dec);
    return Number(dec.toFixed(6));
  }

  function decimalToDms(dec) {
    const abs = Math.abs(dec);
    const d = Math.floor(abs);
    const mFloat = (abs - d) * 60;
    const m = Math.floor(mFloat);
    const s = Math.round((mFloat - m) * 60 * 10000);
    return [[d, 1], [m, 1], [s, 10000]];
  }

  function parseTiffBlock(view, tiffStart) {
    if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return null;
    const endian = view.getUint16(tiffStart, false);
    let little;
    if (endian === 0x4949) little = true;
    else if (endian === 0x4D4D) little = false;
    else return null;

    if (view.getUint16(tiffStart + 2, little) !== 0x002A) return null;
    const firstIfdOffset = view.getUint32(tiffStart + 4, little);

    const ifd0 = parseIfd(view, tiffStart, firstIfdOffset, little, {
      0x010E: 'description',
      0x010F: 'make',
      0x0110: 'model',
      0x0112: 'orientation',
      0x0131: 'software',
      0x0132: 'dateTime',
      0x013B: 'artist',
      0x8298: 'copyright',
      0x8769: 'exifIfdPointer',
      0x8825: 'gpsIfdPointer'
    }, 'IFD0', IFD0_TAG_NAMES);

    let exif = { values: {}, count: 0, tags: [] };
    if (typeof ifd0.values.exifIfdPointer === 'number' && ifd0.values.exifIfdPointer > 0) {
      exif = parseIfd(view, tiffStart, ifd0.values.exifIfdPointer, little, {
        0x829A: 'exposureTime',
        0x829D: 'fNumber',
        0x8827: 'iso',
        0x8833: 'isoSpeed',
        0x9003: 'dateTimeOriginal',
        0x9004: 'createDate',
        0x920A: 'focalLength',
        0xA405: 'focalLength35',
        0xA433: 'lensMake',
        0xA434: 'lensModel'
      }, 'Exif', EXIF_TAG_NAMES);
    }

    let gps = { values: {}, count: 0, tags: [] };
    if (typeof ifd0.values.gpsIfdPointer === 'number' && ifd0.values.gpsIfdPointer > 0) {
      gps = parseIfd(view, tiffStart, ifd0.values.gpsIfdPointer, little, {
        0x0001: 'latRef',
        0x0002: 'lat',
        0x0003: 'lngRef',
        0x0004: 'lng',
        0x0005: 'altRef',
        0x0006: 'alt'
      }, 'GPS', GPS_TAG_NAMES);
    }

    const lat = dmsToDecimal(gps.values.lat, gps.values.latRef);
    const lng = dmsToDecimal(gps.values.lng, gps.values.lngRef);
    const hasGps = (lat !== null && lng !== null) || gps.count > 0;

    return {
      fields: {
        make: ifd0.values.make || '',
        model: ifd0.values.model || '',
        lensModel: exif.values.lensModel || '',
        focalLength: exif.values.focalLength ?? null,
        focalLength35: exif.values.focalLength35 ?? null,
        fNumber: exif.values.fNumber ?? null,
        exposureTime: exif.values.exposureTime ?? null,
        iso: exif.values.iso || exif.values.isoSpeed || null,
        dateTimeOriginal: exif.values.dateTimeOriginal || ifd0.values.dateTime || exif.values.createDate || '',
        artist: ifd0.values.artist || '',
        copyright: ifd0.values.copyright || '',
        description: ifd0.values.description || '',
        software: ifd0.values.software || '',
        orientation: ifd0.values.orientation || 1
      },
      gps: hasGps ? { lat, lng, tagCount: gps.count } : null,
      tagCount: ifd0.count + exif.count + gps.count,
      allTags: [...ifd0.tags, ...exif.tags, ...gps.tags]
    };
  }

  function detectFormat(buffer) {
    const view = new DataView(buffer);
    const len = view.byteLength;
    if (len >= 2 && view.getUint16(0, false) === 0xFFD8) return 'JPEG';
    if (len >= 8 && view.getUint32(0, false) === 0x89504E47) return 'PNG';
    if (len >= 12 && readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WEBP') return 'WEBP';
    if (len >= 4) {
      const h = view.getUint16(0, false);
      if ((h === 0x4949 && view.getUint16(2, true) === 0x002A) ||
          (h === 0x4D4D && view.getUint16(2, false) === 0x002A)) return 'TIFF';
    }
    return 'OTHER';
  }

  function formatCleanNumber(num, maxDecimals) {
    if (typeof num !== 'number' || !Number.isFinite(num) || num <= 0) return '';
    return Number(num.toFixed(maxDecimals)).toString();
  }

  function formatShutter(exp) {
    if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= 0) return '';
    if (exp >= 1) return `${formatCleanNumber(exp, 1)}s`;
    return `1/${Math.max(1, Math.round(1 / exp))}s`;
  }

  function formatCameraLabel(make, model) {
    const m1 = (make || '').trim();
    const m2 = (model || '').trim();
    if (m1 && m2) {
      const first = m1.split(/\s+/)[0].toLowerCase();
      if (m2.toLowerCase().startsWith(m1.toLowerCase()) ||
          (first.length >= 3 && m2.toLowerCase().startsWith(first))) {
        return m2.replace(/\s+/g, ' ').toUpperCase();
      }
      return `${m1} ${m2}`.replace(/\s+/g, ' ').toUpperCase();
    }
    return (m2 || m1).replace(/\s+/g, ' ').toUpperCase();
  }

  function formatSettingsLine(fields) {
    if (!fields) return '';
    const parts = [];
    const fl = fields.focalLength35 > 0 ? fields.focalLength35 : fields.focalLength;
    const flStr = formatCleanNumber(fl, 1);
    if (flStr) parts.push(`${flStr}mm`);
    const fStr = formatCleanNumber(fields.fNumber, 1);
    if (fStr) parts.push(`f/${fStr}`);
    const sh = formatShutter(fields.exposureTime);
    if (sh) parts.push(sh);
    if (fields.iso > 0) parts.push(`ISO ${Math.round(fields.iso)}`);
    return parts.join(' · ');
  }

  // =========================================================================
  // 1. INSPECT METADATA
  // =========================================================================
  function readImageMetadata(buffer) {
    const format = detectFormat(buffer);
    const view = new DataView(buffer);
    const len = view.byteLength;

    let tiffStart = -1;
    let hasExif = false;
    let hasXmp = false;
    let hasIptc = false;
    let hasComment = false;
    let metadataBytes = 0;

    if (format === 'JPEG') {
      let offset = 2;
      while (offset + 4 <= len) {
        if (view.getUint8(offset) !== 0xFF) break;
        while (offset + 1 < len && view.getUint8(offset + 1) === 0xFF) offset++;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xDA || marker === 0xD9) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
          offset += 2;
          continue;
        }
        const segLen = view.getUint16(offset + 2, false);
        if (segLen < 2 || offset + 2 + segLen > len) break;

        if (marker === 0xE1) {
          const head6 = readAscii(view, offset + 4, 6);
          const head29 = readAscii(view, offset + 4, 29);
          if (head6 === 'Exif') {
            hasExif = true;
            if (tiffStart < 0) tiffStart = offset + 10;
            metadataBytes += 2 + segLen;
          } else if (head29.startsWith('http://ns.adobe.com/xap/')) {
            hasXmp = true;
            metadataBytes += 2 + segLen;
          }
        } else if (marker === 0xED) {
          hasIptc = true;
          metadataBytes += 2 + segLen;
        } else if (marker === 0xFE) {
          hasComment = true;
          metadataBytes += 2 + segLen;
        }
        offset += 2 + segLen;
      }
    } else if (format === 'PNG') {
      let offset = 8;
      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        if (offset + 12 + chunkLen > len) break;
        if (type === 'eXIf') {
          hasExif = true;
          if (tiffStart < 0) tiffStart = offset + 8;
          metadataBytes += 12 + chunkLen;
        } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
          hasComment = true;
          metadataBytes += 12 + chunkLen;
        }
        if (type === 'IEND') break;
        offset += 12 + chunkLen;
      }
    } else if (format === 'WEBP') {
      let offset = 12;
      while (offset + 8 <= len) {
        const type = readAscii(view, offset, 4);
        const chunkLen = view.getUint32(offset + 4, true);
        const padded = chunkLen + (chunkLen % 2);
        if (offset + 8 + chunkLen > len) break;
        if (type === 'EXIF') {
          hasExif = true;
          const payload = offset + 8;
          if (tiffStart < 0) {
            tiffStart = readAscii(view, payload, 6) === 'Exif' ? payload + 6 : payload;
          }
          metadataBytes += 8 + padded;
        } else if (type === 'XMP ') {
          hasXmp = true;
          metadataBytes += 8 + padded;
        }
        offset += 8 + padded;
      }
    } else if (format === 'TIFF') {
      hasExif = true;
      tiffStart = 0;
    } else {
      // Fallback scan for embedded Exif\0\0 (e.g. HEIC / AVIF)
      const bytes = new Uint8Array(buffer, 0, Math.min(len, 262144));
      for (let i = 0; i < bytes.length - 10; i++) {
        if (bytes[i] === 0x45 && bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 &&
            bytes[i + 3] === 0x66 && bytes[i + 4] === 0x00 && bytes[i + 5] === 0x00) {
          const pos = i + 6;
          const m = view.getUint16(pos, false);
          if ((m === 0x4949 && view.getUint16(pos + 2, true) === 0x002A) ||
              (m === 0x4D4D && view.getUint16(pos + 2, false) === 0x002A)) {
            hasExif = true;
            tiffStart = pos;
            break;
          }
        }
      }
    }

    const parsed = tiffStart >= 0 ? parseTiffBlock(view, tiffStart) : null;
    const fields = parsed ? parsed.fields : {
      make: '', model: '', lensModel: '', focalLength: null, focalLength35: null,
      fNumber: null, exposureTime: null, iso: null, dateTimeOriginal: '',
      artist: '', copyright: '', description: '', software: '', orientation: 1
    };
    const gps = parsed ? parsed.gps : null;
    const tagCount = parsed ? parsed.tagCount : 0;
    const hasMetadata = hasExif || hasXmp || hasIptc || hasComment || tagCount > 0;

    return {
      format,
      losslessStripSupported: format === 'JPEG' || format === 'PNG' || format === 'WEBP',
      losslessEditSupported: format === 'JPEG' || format === 'PNG',
      hasMetadata,
      hasExif,
      hasGps: Boolean(gps),
      hasXmp,
      hasIptc,
      hasComment,
      metadataBytes,
      tagCount,
      allTags: parsed ? parsed.allTags : [],
      gps,
      fields,
      cameraLabel: formatCameraLabel(fields.make, fields.model),
      settingsLine: formatSettingsLine(fields)
    };
  }

  // =========================================================================
  // 2. LOSSLESS METADATA STRIPPER (JPEG / PNG / WebP)
  // =========================================================================
  function concatUint8Arrays(chunks) {
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }

  function stripImageMetadata(buffer) {
    const format = detectFormat(buffer);
    const src = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const len = src.length;

    if (format === 'JPEG') {
      const chunks = [src.subarray(0, 2)]; // SOI
      let offset = 2;
      let removedSegments = 0;

      while (offset + 2 <= len) {
        if (src[offset] !== 0xFF) {
          chunks.push(src.subarray(offset));
          break;
        }
        let markerPos = offset;
        while (markerPos + 1 < len && src[markerPos + 1] === 0xFF) markerPos++;
        const marker = src[markerPos + 1];

        // Start of Scan or EOI: copy rest of image bitstream verbatim
        if (marker === 0xDA || marker === 0xD9) {
          chunks.push(src.subarray(offset));
          break;
        }
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
          chunks.push(src.subarray(offset, markerPos + 2));
          offset = markerPos + 2;
          continue;
        }
        if (markerPos + 4 > len) {
          chunks.push(src.subarray(offset));
          break;
        }
        const segLen = view.getUint16(markerPos + 2, false);
        const segEnd = markerPos + 2 + segLen;
        if (segLen < 2 || segEnd > len) {
          chunks.push(src.subarray(offset));
          break;
        }

        let strip = false;
        if (marker === 0xE1) {
          const head6 = readAscii(view, markerPos + 4, 6);
          const head29 = readAscii(view, markerPos + 4, 29);
          if (head6 === 'Exif' || head29.startsWith('http://ns.adobe.com/xap/')) {
            strip = true;
          }
        } else if (marker === 0xED || marker === 0xFE) {
          // APP13 (IPTC/Photoshop) or COM (Comments)
          strip = true;
        }

        if (strip) {
          removedSegments++;
        } else {
          chunks.push(src.subarray(offset, segEnd));
        }
        offset = segEnd;
      }

      const out = concatUint8Arrays(chunks);
      return {
        bytes: out,
        mime: 'image/jpeg',
        ext: 'jpg',
        lossless: true,
        removedBytes: Math.max(0, len - out.length),
        removedSegments
      };
    }

    if (format === 'PNG') {
      const chunks = [src.subarray(0, 8)];
      let offset = 8;
      let removedSegments = 0;

      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        const chunkEnd = offset + 12 + chunkLen;
        if (chunkEnd > len) {
          chunks.push(src.subarray(offset));
          break;
        }
        if (type === 'eXIf' || type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
          removedSegments++;
        } else {
          chunks.push(src.subarray(offset, chunkEnd));
        }
        offset = chunkEnd;
        if (type === 'IEND') break;
      }

      const out = concatUint8Arrays(chunks);
      return {
        bytes: out,
        mime: 'image/png',
        ext: 'png',
        lossless: true,
        removedBytes: Math.max(0, len - out.length),
        removedSegments
      };
    }

    if (format === 'WEBP') {
      const header = new Uint8Array(src.subarray(0, 12));
      const chunks = [header];
      let offset = 12;
      let removedSegments = 0;

      while (offset + 8 <= len) {
        const type = readAscii(view, offset, 4);
        const chunkLen = view.getUint32(offset + 4, true);
        const padded = chunkLen + (chunkLen % 2);
        const chunkEnd = Math.min(len, offset + 8 + padded);
        if (type === 'EXIF' || type === 'XMP ') {
          removedSegments++;
        } else if (type === 'VP8X' && chunkLen >= 10) {
          const vp8x = new Uint8Array(src.subarray(offset, chunkEnd));
          // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags
          vp8x[8] = vp8x[8] & ~0x0C;
          chunks.push(vp8x);
        } else {
          chunks.push(src.subarray(offset, chunkEnd));
        }
        offset = chunkEnd;
      }

      const out = concatUint8Arrays(chunks);
      const outView = new DataView(out.buffer);
      outView.setUint32(4, out.length - 8, true);
      return {
        bytes: out,
        mime: 'image/webp',
        ext: 'webp',
        lossless: true,
        removedBytes: Math.max(0, len - out.length),
        removedSegments
      };
    }

    return null;
  }

  // =========================================================================
  // 3. LOSSLESS EXIF WRITER (Builds Standard Little-Endian TIFF & Injects)
  // =========================================================================
  function parseShutterInput(str) {
    if (typeof str === 'number' && Number.isFinite(str) && str > 0) return str;
    const clean = String(str || '').trim().replace(/s$/i, '').trim();
    if (!clean) return null;
    if (clean.includes('/')) {
      const [n, d] = clean.split('/').map(Number);
      if (Number.isFinite(n) && Number.isFinite(d) && n > 0 && d > 0) {
        return { num: Math.round(n), den: Math.round(d) };
      }
      return null;
    }
    const val = Number(clean);
    if (!Number.isFinite(val) || val <= 0) return null;
    if (val >= 1) return { num: Math.round(val * 100), den: 100 };
    return { num: 1, den: Math.max(1, Math.round(1 / val)) };
  }

  function toRational(val, scale = 100) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return null;
    return { num: Math.round(n * scale), den: scale };
  }

  function encodeAscii(str) {
    const clean = String(str || '').replace(/[^\x20-\x7E]/g, '').trim();
    if (!clean) return null;
    const out = new Uint8Array(clean.length + 1);
    for (let i = 0; i < clean.length; i++) out[i] = clean.charCodeAt(i);
    out[clean.length] = 0;
    return out;
  }

  function buildTiffExifBytes(edits) {
    const ifd0Entries = [];
    const exifEntries = [];
    const gpsEntries = [];

    function addAscii(list, tag, val) {
      const bytes = encodeAscii(val);
      if (bytes) list.push({ tag, type: 2, count: bytes.length, data: bytes });
    }
    function addShort(list, tag, val) {
      const n = Math.round(Number(val));
      if (Number.isFinite(n) && n >= 0 && n <= 65535) {
        const b = new Uint8Array(2);
        new DataView(b.buffer).setUint16(0, n, true);
        list.push({ tag, type: 3, count: 1, data: b });
      }
    }
    function addRational(list, tag, rat) {
      if (!rat || !rat.den) return;
      const b = new Uint8Array(8);
      const v = new DataView(b.buffer);
      v.setUint32(0, rat.num >>> 0, true);
      v.setUint32(4, rat.den >>> 0, true);
      list.push({ tag, type: 5, count: 1, data: b });
    }
    function addRationalArray(list, tag, pairs) {
      const b = new Uint8Array(pairs.length * 8);
      const v = new DataView(b.buffer);
      pairs.forEach(([num, den], idx) => {
        v.setUint32(idx * 8, num >>> 0, true);
        v.setUint32(idx * 8 + 4, den >>> 0, true);
      });
      list.push({ tag, type: 5, count: pairs.length, data: b });
    }

    // IFD0 tags
    addAscii(ifd0Entries, 0x010E, edits.description);
    addAscii(ifd0Entries, 0x010F, edits.make);
    addAscii(ifd0Entries, 0x0110, edits.model);
    if (edits.orientation && edits.orientation >= 1 && edits.orientation <= 8) {
      addShort(ifd0Entries, 0x0112, edits.orientation);
    }
    addAscii(ifd0Entries, 0x0131, edits.software);
    addAscii(ifd0Entries, 0x0132, edits.dateTimeOriginal);
    addAscii(ifd0Entries, 0x013B, edits.artist);
    addAscii(ifd0Entries, 0x8298, edits.copyright);

    // ExifIFD tags
    const shutterRat = parseShutterInput(edits.exposureTime);
    if (shutterRat) addRational(exifEntries, 0x829A, shutterRat);
    const fRat = toRational(edits.fNumber, 100);
    if (fRat) addRational(exifEntries, 0x829D, fRat);
    if (edits.iso && Number(edits.iso) > 0) addShort(exifEntries, 0x8827, Number(edits.iso));
    addAscii(exifEntries, 0x9003, edits.dateTimeOriginal);
    addAscii(exifEntries, 0x9004, edits.dateTimeOriginal);
    const flRat = toRational(edits.focalLength, 100);
    if (flRat) addRational(exifEntries, 0x920A, flRat);
    if (edits.focalLength35 && Number(edits.focalLength35) > 0) {
      addShort(exifEntries, 0xA405, Number(edits.focalLength35));
    }
    addAscii(exifEntries, 0xA434, edits.lensModel);

    // GPS IFD tags (only if valid lat & lng provided)
    const lat = edits.gpsLat !== '' && edits.gpsLat !== null && edits.gpsLat !== undefined ? Number(edits.gpsLat) : NaN;
    const lng = edits.gpsLng !== '' && edits.gpsLng !== null && edits.gpsLng !== undefined ? Number(edits.gpsLng) : NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      addAscii(gpsEntries, 0x0001, lat >= 0 ? 'N' : 'S');
      addRationalArray(gpsEntries, 0x0002, decimalToDms(lat));
      addAscii(gpsEntries, 0x0003, lng >= 0 ? 'E' : 'W');
      addRationalArray(gpsEntries, 0x0004, decimalToDms(lng));
    }

    if (ifd0Entries.length === 0 && exifEntries.length === 0 && gpsEntries.length === 0) {
      return null;
    }

    // Reserve pointer entries in IFD0
    const hasExifSub = exifEntries.length > 0;
    const hasGpsSub = gpsEntries.length > 0;
    if (hasExifSub) ifd0Entries.push({ tag: 0x8769, type: 4, count: 1, pointer: 'exif' });
    if (hasGpsSub) ifd0Entries.push({ tag: 0x8825, type: 4, count: 1, pointer: 'gps' });

    ifd0Entries.sort((a, b) => a.tag - b.tag);
    exifEntries.sort((a, b) => a.tag - b.tag);
    gpsEntries.sort((a, b) => a.tag - b.tag);

    function calcIfdSize(entries) {
      const dirSize = 2 + entries.length * 12 + 4;
      let extra = 0;
      for (const e of entries) {
        if (e.data && e.data.length > 4) {
          extra += e.data.length + (e.data.length % 2);
        }
      }
      return { dirSize, total: dirSize + extra };
    }

    const ifd0Offset = 8;
    const ifd0Size = calcIfdSize(ifd0Entries);
    const exifOffset = ifd0Offset + ifd0Size.total;
    const exifSize = hasExifSub ? calcIfdSize(exifEntries) : { dirSize: 0, total: 0 };
    const gpsOffset = exifOffset + exifSize.total;
    const gpsSize = hasGpsSub ? calcIfdSize(gpsEntries) : { dirSize: 0, total: 0 };
    const totalSize = gpsOffset + gpsSize.total;

    const out = new Uint8Array(totalSize);
    const view = new DataView(out.buffer);
    // TIFF Little-Endian Header
    out[0] = 0x49; out[1] = 0x49;
    view.setUint16(2, 0x002A, true);
    view.setUint32(4, ifd0Offset, true);

    function writeIfd(entries, startOffset) {
      view.setUint16(startOffset, entries.length, true);
      let dataOffset = startOffset + 2 + entries.length * 12 + 4;
      entries.forEach((e, idx) => {
        const pos = startOffset + 2 + idx * 12;
        view.setUint16(pos, e.tag, true);
        view.setUint16(pos + 2, e.type, true);
        view.setUint32(pos + 4, e.count, true);
        if (e.pointer === 'exif') {
          view.setUint32(pos + 8, exifOffset, true);
        } else if (e.pointer === 'gps') {
          view.setUint32(pos + 8, gpsOffset, true);
        } else if (e.data.length <= 4) {
          out.set(e.data, pos + 8);
        } else {
          view.setUint32(pos + 8, dataOffset, true);
          out.set(e.data, dataOffset);
          dataOffset += e.data.length + (e.data.length % 2);
        }
      });
      view.setUint32(startOffset + 2 + entries.length * 12, 0, true); // next IFD = 0
    }

    writeIfd(ifd0Entries, ifd0Offset);
    if (hasExifSub) writeIfd(exifEntries, exifOffset);
    if (hasGpsSub) writeIfd(gpsEntries, gpsOffset);
    return out;
  }

  function writeImageExif(buffer, edits) {
    const format = detectFormat(buffer);
    const tiffBytes = buildTiffExifBytes(edits);

    // If user cleared every single field, simply strip metadata losslessly
    if (!tiffBytes) {
      return stripImageMetadata(buffer);
    }

    if (format === 'JPEG') {
      // First strip old Exif/XMP/IPTC/COM segments so stale GPS or tags never linger
      const cleaned = stripImageMetadata(buffer);
      const src = cleaned.bytes;
      const view = new DataView(src.buffer, src.byteOffset, src.byteLength);

      // Build APP1 Exif segment
      const segLen = 2 + 6 + tiffBytes.length;
      const app1 = new Uint8Array(2 + segLen);
      const av = new DataView(app1.buffer);
      av.setUint16(0, 0xFFE1, false);
      av.setUint16(2, segLen, false);
      app1.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 4);
      app1.set(tiffBytes, 10);

      // Insert right after SOI (or after APP0 JFIF if present)
      let insertAt = 2;
      if (src.length >= 6 && src[2] === 0xFF && src[3] === 0xE0) {
        const app0Len = view.getUint16(4, false);
        if (4 + app0Len <= src.length) insertAt = 4 + app0Len;
      }

      const out = concatUint8Arrays([
        src.subarray(0, insertAt),
        app1,
        src.subarray(insertAt)
      ]);
      return { bytes: out, mime: 'image/jpeg', ext: 'jpg', lossless: true };
    }

    if (format === 'PNG') {
      const cleaned = stripImageMetadata(buffer);
      const src = cleaned.bytes;
      const view = new DataView(src.buffer, src.byteOffset, src.byteLength);

      // Build PNG eXIf chunk: length(4) + "eXIf"(4) + tiffBytes + crc32(4)
      const chunk = new Uint8Array(12 + tiffBytes.length);
      const cv = new DataView(chunk.buffer);
      cv.setUint32(0, tiffBytes.length, false);
      chunk.set([0x65, 0x58, 0x49, 0x66], 4);
      chunk.set(tiffBytes, 8);
      cv.setUint32(8 + tiffBytes.length, crc32(chunk, 4, 8 + tiffBytes.length), false);

      // Insert right after IHDR chunk
      const ihdrLen = view.getUint32(8, false);
      const insertAt = 8 + 12 + ihdrLen;
      const out = concatUint8Arrays([
        src.subarray(0, insertAt),
        chunk,
        src.subarray(insertAt)
      ]);
      return { bytes: out, mime: 'image/png', ext: 'png', lossless: true };
    }

    return null;
  }

  // =========================================================================
  // 4. ZERO-DEPENDENCY UNCOMPRESSED ZIP BUILDER (STORE / Method 0)
  // =========================================================================
  function createZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const data = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes);
      const sum = crc32(data);

      // Local file header (30 bytes + name)
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // STORE (no compression)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, sum, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, data);

      // Central directory header (46 bytes + name)
      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, sum, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      centralParts.push(central);
      offset += local.length + data.length;
    }

    const centralSize = centralParts.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const zipBytes = concatUint8Arrays([...localParts, ...centralParts, eocd]);
    return new Blob([zipBytes], { type: 'application/zip' });
  }

  // =========================================================================
  // 5. LOCAL CROSS-TAB PHOTO HANDOFF (IndexedDB — Supports Large Binaries)
  // =========================================================================
  function openHandoffDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open('recneo_local_handoff', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveHandoffPhoto(name, mime, buffer) {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const db = await openHandoffDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('photos', 'readwrite');
        const store = tx.objectStore('photos');
        // Best-effort cleanup of stale handoffs older than 10 minutes
        const cutoff = Date.now() - 10 * 60 * 1000;
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            if (cursor.value && cursor.value.createdAt < cutoff) cursor.delete();
            cursor.continue();
          }
        };
        store.put({
          id,
          name: name || 'photo.jpg',
          mime: mime || 'image/jpeg',
          bytes: new Uint8Array(buffer.slice(0)),
          createdAt: Date.now()
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return id;
    } finally {
      db.close();
    }
  }

  async function takeHandoffPhoto(id) {
    if (!id) return null;
    const db = await openHandoffDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('photos', 'readwrite');
        const store = tx.objectStore('photos');
        const getReq = store.get(id);
        let record = null;
        getReq.onsuccess = () => {
          record = getReq.result || null;
          if (record) store.delete(id);
        };
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  global.RecneoExif = {
    detectFormat,
    readImageMetadata,
    stripImageMetadata,
    writeImageExif,
    createZipBlob,
    saveHandoffPhoto,
    takeHandoffPhoto,
    formatCleanNumber,
    formatShutter,
    formatCameraLabel,
    formatSettingsLine
  };
})(typeof window !== 'undefined' ? window : globalThis);
