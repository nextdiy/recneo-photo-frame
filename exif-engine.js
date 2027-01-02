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
    let hasC2pa = false;
    let c2paBytes = 0;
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
          const head35 = readAscii(view, offset + 4, 35);
          if (head6 === 'Exif') {
            hasExif = true;
            if (tiffStart < 0) tiffStart = offset + 10;
            metadataBytes += 2 + segLen;
          } else if (head35.startsWith('http://ns.adobe.com/xap/') || head35.startsWith('http://ns.adobe.com/xmp/')) {
            hasXmp = true;
            metadataBytes += 2 + segLen;
          }
        } else if (marker === 0xEB) {
          if (isJpegC2paSegment(view, offset + 4, segLen - 2)) {
            hasC2pa = true;
            c2paBytes += 2 + segLen;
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
        } else if (type === 'caBX') {
          hasC2pa = true;
          c2paBytes += 12 + chunkLen;
          metadataBytes += 12 + chunkLen;
        } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
          if (type === 'iTXt' && readAscii(view, offset + 8, 20) === 'XML:com.adobe.xmp') {
            hasXmp = true;
          } else {
            hasComment = true;
          }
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
        } else if (type === 'C2PA' || type === 'JUMB') {
          hasC2pa = true;
          c2paBytes += 8 + padded;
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
    const hasMetadata = hasExif || hasXmp || hasIptc || hasComment || hasC2pa || tagCount > 0;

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
      hasC2pa,
      c2paBytes,
      metadataBytes,
      tagCount,
      allTags: parsed ? parsed.allTags : [],
      gps,
      fields,
      cameraLabel: formatCameraLabel(fields.make, fields.model),
      settingsLine: formatSettingsLine(fields)
    };
  }

  function isJpegC2paSegment(view, payloadOffset, payloadLen) {
    if (payloadLen < 12 || payloadOffset + payloadLen > view.byteLength) return false;
    // JPEG XT APP11 JUMBF common identifier "JP" (0x4A 0x50)
    if (view.getUint8(payloadOffset) === 0x4A && view.getUint8(payloadOffset + 1) === 0x50) {
      return true;
    }
    // Fallback check for ASCII "jumb" / "c2pa" in the first 64 bytes
    const sample = readAscii(view, payloadOffset, Math.min(payloadLen, 64)).toLowerCase();
    return sample.includes('c2pa') || sample.includes('jumb');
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

  function stripImageMetadata(buffer, options) {
    const opts = options || {};
    const stripExif = opts.stripExif !== false;
    const stripXmp = opts.stripXmp !== false;
    const stripIptc = opts.stripIptc !== false;
    const stripC2pa = opts.stripC2pa !== false;
    const stripComments = opts.stripComments !== false;

    const format = detectFormat(buffer);
    const src = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const len = src.length;

    if (format === 'JPEG') {
      const chunks = [src.subarray(0, 2)]; // SOI
      let offset = 2;
      let removedSegments = 0;
      let removedC2paSegments = 0;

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
        let isC2pa = false;
        if (marker === 0xE1) {
          const head6 = readAscii(view, markerPos + 4, 6);
          const head35 = readAscii(view, markerPos + 4, 35);
          if (head6 === 'Exif' && stripExif) {
            strip = true;
          } else if ((head35.startsWith('http://ns.adobe.com/xap/') || head35.startsWith('http://ns.adobe.com/xmp/')) && stripXmp) {
            strip = true;
          }
        } else if (marker === 0xEB && stripC2pa && isJpegC2paSegment(view, markerPos + 4, segLen - 2)) {
          strip = true;
          isC2pa = true;
        } else if (marker === 0xED && stripIptc) {
          // APP13 (IPTC/Photoshop)
          strip = true;
        } else if (marker === 0xFE && stripComments) {
          // COM (Comments)
          strip = true;
        }

        if (strip) {
          removedSegments++;
          if (isC2pa) removedC2paSegments++;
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
        removedSegments,
        removedC2paSegments
      };
    }

    if (format === 'PNG') {
      const chunks = [src.subarray(0, 8)];
      let offset = 8;
      let removedSegments = 0;
      let removedC2paSegments = 0;

      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        const chunkEnd = offset + 12 + chunkLen;
        if (chunkEnd > len) {
          chunks.push(src.subarray(offset));
          break;
        }
        let strip = false;
        let isC2pa = false;
        if (type === 'eXIf' && stripExif) {
          strip = true;
        } else if (type === 'caBX' && stripC2pa) {
          strip = true;
          isC2pa = true;
        } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
          const isPngXmp = type === 'iTXt' && readAscii(view, offset + 8, 20) === 'XML:com.adobe.xmp';
          if (isPngXmp ? stripXmp : stripComments) {
            strip = true;
          }
        }

        if (strip) {
          removedSegments++;
          if (isC2pa) removedC2paSegments++;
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
        removedSegments,
        removedC2paSegments
      };
    }

    if (format === 'WEBP') {
      const header = new Uint8Array(src.subarray(0, 12));
      const chunks = [header];
      let offset = 12;
      let removedSegments = 0;
      let removedC2paSegments = 0;

      while (offset + 8 <= len) {
        const type = readAscii(view, offset, 4);
        const chunkLen = view.getUint32(offset + 4, true);
        const padded = chunkLen + (chunkLen % 2);
        const chunkEnd = Math.min(len, offset + 8 + padded);
        if ((type === 'EXIF' && stripExif) || (type === 'XMP ' && stripXmp) || ((type === 'C2PA' || type === 'JUMB') && stripC2pa)) {
          removedSegments++;
          if (type === 'C2PA' || type === 'JUMB') removedC2paSegments++;
        } else if (type === 'VP8X' && chunkLen >= 10) {
          const vp8x = new Uint8Array(src.subarray(offset, chunkEnd));
          // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags selectively
          if (stripExif) vp8x[8] = vp8x[8] & ~0x08;
          if (stripXmp) vp8x[8] = vp8x[8] & ~0x04;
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
        removedSegments,
        removedC2paSegments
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

  function writeImageExif(buffer, edits, options) {
    const opts = options || {};
    const stripOpts = opts.preserveNonExif
      ? { stripExif: true, stripXmp: false, stripIptc: false, stripC2pa: false, stripComments: false }
      : undefined;
    const format = detectFormat(buffer);
    const tiffBytes = buildTiffExifBytes(edits);

    // If user cleared every single field, simply strip metadata losslessly
    if (!tiffBytes) {
      return stripImageMetadata(buffer, stripOpts);
    }

    if (format === 'JPEG') {
      // Strip old Exif (and by default XMP/IPTC/C2PA/COM so stale GPS or AI tags never linger)
      const cleaned = stripImageMetadata(buffer, stripOpts);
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
      const cleaned = stripImageMetadata(buffer, stripOpts);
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

  // =========================================================================
  // 6. AI METADATA, C2PA, PNG PROMPT & NOVELAI STEALTH ENGINE
  // =========================================================================
  async function decompressBytes(bytes, format) {
    if (typeof DecompressionStream === 'undefined') return null;
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(bytes).then(() => writer.close());
      const reader = ds.readable.getReader();
      const parts = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) parts.push(value);
      }
      await writePromise;
      return concatUint8Arrays(parts);
    } catch (_) {
      return null;
    }
  }

  function decodeUtf8(bytes) {
    try {
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch (_) {
      let s = '';
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return s;
    }
  }

  function decodeLatin1(bytes) {
    let out = '';
    const step = 16384;
    for (let i = 0; i < bytes.length; i += step) {
      const slice = bytes.subarray(i, Math.min(bytes.length, i + step));
      out += String.fromCharCode.apply(null, slice);
    }
    return out;
  }

  function extractPrintableRuns(bytes, minLen = 4, maxBytes = 262144) {
    const limit = Math.min(bytes.length, maxBytes);
    const runs = [];
    let cur = '';
    for (let i = 0; i < limit; i++) {
      const b = bytes[i];
      if (b >= 32 && b <= 126) {
        cur += String.fromCharCode(b);
      } else {
        if (cur.length >= minLen) runs.push(cur);
        cur = '';
      }
    }
    if (cur.length >= minLen) runs.push(cur);
    return runs;
  }

  function extractExifUserComment(buffer, format) {
    const view = new DataView(buffer);
    const len = view.byteLength;
    let tiffStart = -1;

    if (format === 'JPEG') {
      let offset = 2;
      while (offset + 4 <= len) {
        if (view.getUint8(offset) !== 0xFF) break;
        while (offset + 1 < len && view.getUint8(offset + 1) === 0xFF) offset++;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xDA || marker === 0xD9) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { offset += 2; continue; }
        const segLen = view.getUint16(offset + 2, false);
        if (segLen < 2 || offset + 2 + segLen > len) break;
        if (marker === 0xE1 && readAscii(view, offset + 4, 6) === 'Exif') {
          tiffStart = offset + 10;
          break;
        }
        offset += 2 + segLen;
      }
    } else if (format === 'PNG') {
      let offset = 8;
      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        if (offset + 12 + chunkLen > len) break;
        if (type === 'eXIf') { tiffStart = offset + 8; break; }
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
          const p = offset + 8;
          tiffStart = readAscii(view, p, 6) === 'Exif' ? p + 6 : p;
          break;
        }
        offset += 8 + padded;
      }
    }

    if (tiffStart < 0 || tiffStart + 8 > len) return '';
    const endian = view.getUint16(tiffStart, false);
    const little = endian === 0x4949 ? true : (endian === 0x4D4D ? false : null);
    if (little === null || view.getUint16(tiffStart + 2, little) !== 0x002A) return '';

    const ifd0Start = tiffStart + view.getUint32(tiffStart + 4, little);
    if (ifd0Start < 0 || ifd0Start + 2 > len) return '';
    const ifd0Count = view.getUint16(ifd0Start, little);
    let exifIfdOffset = -1;
    for (let i = 0; i < ifd0Count; i++) {
      const e = ifd0Start + 2 + i * 12;
      if (e + 12 > len) break;
      if (view.getUint16(e, little) === 0x8769) {
        exifIfdOffset = view.getUint32(e + 8, little);
        break;
      }
    }
    if (exifIfdOffset <= 0) return '';
    const exifStart = tiffStart + exifIfdOffset;
    if (exifStart < 0 || exifStart + 2 > len) return '';
    const exifCount = view.getUint16(exifStart, little);
    for (let i = 0; i < exifCount; i++) {
      const e = exifStart + 2 + i * 12;
      if (e + 12 > len) break;
      if (view.getUint16(e, little) === 0x9286) {
        const count = view.getUint32(e + 4, little);
        const valOff = count <= 4 ? e + 8 : tiffStart + view.getUint32(e + 8, little);
        if (count < 9 || valOff < 0 || valOff + count > len) return '';
        const raw = new Uint8Array(buffer, valOff, count);
        const prefix = readAscii(view, valOff, 8);
        const body = raw.subarray(8);
        if (prefix.startsWith('UNICODE')) {
          try {
            // Detect UTF-16BE vs UTF-16LE by checking zero-byte positions
            let zeroEven = 0, zeroOdd = 0;
            for (let k = 0; k < Math.min(body.length, 64); k += 2) {
              if (body[k] === 0) zeroEven++;
              if (body[k + 1] === 0) zeroOdd++;
            }
            const enc = zeroEven >= zeroOdd ? 'utf-16be' : 'utf-16le';
            return new TextDecoder(enc).decode(body).replace(/\0+$/g, '').trim();
          } catch (_) {
            return decodeUtf8(body).replace(/\0+/g, '').trim();
          }
        }
        return decodeUtf8(body).replace(/\0+$/g, '').trim();
      }
    }
    return '';
  }

  function parseC2paSummary(rawChunks, container) {
    if (!rawChunks.length) {
      return {
        present: false,
        bytes: 0,
        segmentCount: 0,
        container: '',
        claimGenerator: '',
        actions: [],
        digitalSourceType: '',
        hasAiAssertion: false
      };
    }
    const merged = concatUint8Arrays(rawChunks);
    const runs = extractPrintableRuns(merged, 4, 524288);
    const joined = runs.join('\n');

    // Detect claim_generator value from CBOR/JUMBF string runs
    let claimGenerator = '';
    for (let i = 0; i < runs.length - 1; i++) {
      if (runs[i].includes('claim_generator') && !runs[i + 1].startsWith('c2pa.')) {
        const cand = runs[i + 1].trim();
        if (cand.length >= 2 && cand.length <= 120) {
          claimGenerator = cand;
          break;
        }
      }
    }
    if (!claimGenerator) {
      const known = [
        [/ChatGPT|OpenAI|DALL[·\- ]?E/i, 'OpenAI / ChatGPT'],
        [/Adobe\s+Firefly/i, 'Adobe Firefly'],
        [/Adobe\s+Photoshop/i, 'Adobe Photoshop'],
        [/Adobe\s+Lightroom/i, 'Adobe Lightroom'],
        [/Google\s+LLC|Imagen|Gemini|Made with Google AI/i, 'Google AI'],
        [/Midjourney/i, 'Midjourney'],
        [/Leica/i, 'Leica Content Credentials'],
        [/Sony/i, 'Sony Content Credentials'],
        [/Nikon/i, 'Nikon Content Credentials'],
        [/Content\s+Credentials|c2pa/i, 'C2PA Content Credentials']
      ];
      for (const [re, label] of known) {
        if (re.test(joined)) { claimGenerator = label; break; }
      }
    }

    const actions = [];
    const actionChecks = [
      'c2pa.created',
      'c2pa.edited',
      'c2pa.converted',
      'c2pa.placed',
      'c2pa.resized',
      'c2pa.cropped',
      'c2pa.color_adjustments',
      'c2pa.drawing'
    ];
    for (const act of actionChecks) {
      if (joined.includes(act)) actions.push(act);
    }

    let digitalSourceType = '';
    const dstMatch = joined.match(/digitalsourcetype\/([a-zA-Z0-9_-]+)/i)
      || joined.match(/(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia|trainedAlgorithmicData|digitalCapture)/);
    if (dstMatch) digitalSourceType = dstMatch[1];

    const hasAiAssertion = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia|trainedAlgorithmicData|OpenAI|ChatGPT|DALL[·\- ]?E|Firefly|Midjourney|Google AI|Imagen|Gemini/i.test(joined);

    return {
      present: true,
      bytes: merged.length,
      segmentCount: rawChunks.length,
      container,
      claimGenerator: claimGenerator || 'C2PA Manifest',
      actions,
      digitalSourceType,
      hasAiAssertion
    };
  }

  function parseXmpAndIptcAi(xmpStrings, iptcStrings) {
    const xmpText = xmpStrings.join('\n');
    const iptcText = iptcStrings.join('\n');
    const combined = `${xmpText}\n${iptcText}`;

    if (!combined.trim()) {
      return {
        present: false,
        digitalSourceType: '',
        creatorTool: '',
        credit: '',
        aiSoftware: '',
        isCompositeAi: false,
        hasAiFlag: false
      };
    }

    let digitalSourceType = '';
    const dstPatterns = [
      /DigitalSourceType[^>]*?(?:rdf:resource=["'][^"']*\/([a-zA-Z0-9_-]+)["']|>\s*(?:https?:\/\/[^<\s]*\/)?([a-zA-Z0-9_-]+)\s*<)/i,
      /DigitalSourceType=["'](?:https?:\/\/[^"']*\/)?([a-zA-Z0-9_-]+)["']/i,
      /(compositeWithTrainedAlgorithmicMedia|trainedAlgorithmicMedia|algorithmicMedia|trainedAlgorithmicData)/
    ];
    for (const re of dstPatterns) {
      const m = combined.match(re);
      if (m) {
        digitalSourceType = (m[1] || m[2] || '').trim();
        if (digitalSourceType) break;
      }
    }

    let creatorTool = '';
    const ctMatch = xmpText.match(/xmp:CreatorTool=["']([^"']+)["']/i)
      || xmpText.match(/<xmp:CreatorTool[^>]*>([^<]+)<\/xmp:CreatorTool>/i)
      || xmpText.match(/tiff:Software=["']([^"']+)["']/i);
    if (ctMatch) creatorTool = ctMatch[1].trim();

    let credit = '';
    const crMatch = xmpText.match(/photoshop:Credit=["']([^"']+)["']/i)
      || xmpText.match(/<photoshop:Credit[^>]*>([^<]+)<\/photoshop:Credit>/i);
    if (crMatch) credit = crMatch[1].trim();

    if (!credit && /Made with Google AI/i.test(combined)) credit = 'Made with Google AI';

    let aiSoftware = '';
    const swMatch = combined.match(/(OpenAI|ChatGPT|DALL[·\- ]?E|Adobe\s+Firefly|Midjourney|Stable\s+Diffusion|ComfyUI|NovelAI|Flux|Imagen|Gemini|Ideogram|Leonardo\.Ai|InvokeAI|Automatic1111|Civitai)/i);
    if (swMatch) aiSoftware = swMatch[1];

    const isCompositeAi = /compositeWithTrainedAlgorithmicMedia/i.test(digitalSourceType);
    const hasAiFlag = Boolean(
      /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia|trainedAlgorithmicData/i.test(digitalSourceType) ||
      /Google AI|OpenAI|Firefly|Midjourney|AI[- ]generated/i.test(credit) ||
      aiSoftware
    );

    return {
      present: Boolean(xmpText.trim() || iptcText.trim()),
      digitalSourceType,
      creatorTool,
      credit,
      aiSoftware,
      isCompositeAi,
      hasAiFlag
    };
  }

  function parseA1111Parameters(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    let positive = text;
    let negative = '';
    let paramLine = '';

    const negIdx = text.indexOf('\nNegative prompt:');
    const stepsIdx = text.lastIndexOf('\nSteps:');

    if (stepsIdx >= 0) {
      paramLine = text.slice(stepsIdx + 1).trim();
      const head = text.slice(0, stepsIdx);
      if (negIdx >= 0 && negIdx < stepsIdx) {
        positive = head.slice(0, negIdx).trim();
        negative = head.slice(negIdx + '\nNegative prompt:'.length).trim();
      } else {
        positive = head.trim();
      }
    } else if (negIdx >= 0) {
      positive = text.slice(0, negIdx).trim();
      negative = text.slice(negIdx + '\nNegative prompt:'.length).trim();
    }

    const params = {};
    if (paramLine) {
      // Split key: value pairs while respecting quoted JSON values
      const regex = /([A-Za-z0-9 _-]+):\s*("[^"]*"|[^,]+)(?:,\s*|$)/g;
      let m;
      while ((m = regex.exec(paramLine)) !== null) {
        const k = m[1].trim();
        const v = m[2].trim().replace(/^"|"$/g, '');
        if (k) params[k] = v;
      }
    }

    return {
      generator: 'Stable Diffusion / A1111',
      positive,
      negative,
      params,
      raw: text
    };
  }

  function parseComfyUiPrompt(promptJsonStr, workflowJsonStr) {
    let nodes = null;
    try {
      nodes = JSON.parse(promptJsonStr);
    } catch (_) {
      return null;
    }
    if (!nodes || typeof nodes !== 'object') return null;

    const positives = [];
    const negatives = [];
    const params = {};
    const nodeEntries = Object.values(nodes).filter(n => n && typeof n === 'object');
    params.Nodes = String(nodeEntries.length);

    for (const node of nodeEntries) {
      const ct = String(node.class_type || '');
      const inp = node.inputs || {};
      if (/CheckpointLoader|UNETLoader|DiffusionModelLoader/i.test(ct)) {
        const model = inp.ckpt_name || inp.unet_name || inp.model_name;
        if (model && !params.Model) params.Model = String(model);
      }
      if (/KSampler|SamplerCustom/i.test(ct)) {
        if (inp.steps !== undefined && !params.Steps) params.Steps = String(inp.steps);
        if (inp.cfg !== undefined && !params['CFG scale']) params['CFG scale'] = String(inp.cfg);
        if (inp.sampler_name && !params.Sampler) params.Sampler = String(inp.sampler_name);
        if (inp.scheduler && !params.Scheduler) params.Scheduler = String(inp.scheduler);
        if (inp.seed !== undefined && !params.Seed) params.Seed = String(inp.seed);
        if (inp.noise_seed !== undefined && !params.Seed) params.Seed = String(inp.noise_seed);
      }
      if (/CLIPTextEncode/i.test(ct) && typeof inp.text === 'string' && inp.text.trim()) {
        const title = String((node._meta && node._meta.title) || '').toLowerCase();
        if (title.includes('neg')) negatives.push(inp.text.trim());
        else positives.push(inp.text.trim());
      }
    }

    return {
      generator: 'ComfyUI',
      positive: positives.join('\n\n'),
      negative: negatives.join('\n\n'),
      params,
      raw: JSON.stringify(nodes, null, 2),
      hasWorkflow: Boolean(workflowJsonStr)
    };
  }

  function parseNovelAiPayload(rawStr, descriptionFallback, sourceFallback) {
    let obj = null;
    try {
      obj = JSON.parse(rawStr);
    } catch (_) {
      return null;
    }
    if (!obj || typeof obj !== 'object') return null;
    // Some NovelAI stealth payloads wrap Comment inside a JSON string
    let inner = obj;
    if (typeof obj.Comment === 'string') {
      try { inner = JSON.parse(obj.Comment); } catch (_) { inner = obj; }
    }
    const positive = inner.prompt || obj.Description || descriptionFallback || '';
    const negative = inner.uc || inner.negative_prompt || '';
    const params = {};
    if (obj.Source || sourceFallback) params.Model = String(obj.Source || sourceFallback);
    if (inner.steps !== undefined) params.Steps = String(inner.steps);
    if (inner.scale !== undefined) params['CFG scale'] = String(inner.scale);
    if (inner.sampler) params.Sampler = String(inner.sampler);
    if (inner.seed !== undefined) params.Seed = String(inner.seed);
    if (inner.width && inner.height) params.Size = `${inner.width}x${inner.height}`;
    if (inner.sm !== undefined) params.SMEA = inner.sm ? (inner.sm_dyn ? 'SMEA + DYN' : 'SMEA') : 'Off';

    return {
      generator: 'NovelAI',
      positive: String(positive).trim(),
      negative: String(negative).trim(),
      params,
      raw: JSON.stringify(obj, null, 2)
    };
  }

  // NovelAI / sd-webui-stealth-pnginfo LSB reader (column-major, MSB-first)
  async function readNovelAiStealth(imageData) {
    if (!imageData || !imageData.data || !imageData.width || !imageData.height) {
      return { present: false };
    }
    const { width, height, data } = imageData;
    const totalPixels = width * height;
    if (totalPixels < 200) return { present: false };

    function readStream(channelMode) {
      const bitCap = channelMode === 'alpha' ? totalPixels : totalPixels * 3;
      const magicLen = 15; // "stealth_pnginfo" / "stealth_pngcomp" / "stealth_rgbinfo" / "stealth_rgbcomp"
      if (bitCap < (magicLen + 4) * 8) return null;

      let pxIdx = 0;
      let chanIdx = 0;

      function nextBit() {
        if (channelMode === 'alpha') {
          if (pxIdx >= totalPixels) return -1;
          const x = Math.floor(pxIdx / height);
          const y = pxIdx % height;
          pxIdx++;
          return data[(y * width + x) * 4 + 3] & 1;
        }
        if (pxIdx >= totalPixels) return -1;
        const x = Math.floor(pxIdx / height);
        const y = pxIdx % height;
        const bit = data[(y * width + x) * 4 + chanIdx] & 1;
        chanIdx++;
        if (chanIdx === 3) { chanIdx = 0; pxIdx++; }
        return bit;
      }

      function readBytes(count) {
        const out = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
          let byte = 0;
          for (let b = 0; b < 8; b++) {
            const bit = nextBit();
            if (bit < 0) return null;
            byte = (byte << 1) | bit;
          }
          out[i] = byte;
        }
        return out;
      }

      const magicBytes = readBytes(magicLen);
      if (!magicBytes) return null;
      const magic = decodeLatin1(magicBytes);
      const validMagics = channelMode === 'alpha'
        ? ['stealth_pnginfo', 'stealth_pngcomp']
        : ['stealth_rgbinfo', 'stealth_rgbcomp'];
      if (!validMagics.includes(magic)) return null;

      const lenBytes = readBytes(4);
      if (!lenBytes) return null;
      const bitLength = ((lenBytes[0] << 24) | (lenBytes[1] << 16) | (lenBytes[2] << 8) | lenBytes[3]) >>> 0;
      const byteLength = bitLength >>> 3;
      if (!byteLength || byteLength > 2 * 1024 * 1024 || (magicLen + 4 + byteLength) * 8 > bitCap) {
        return null;
      }
      const payload = readBytes(byteLength);
      if (!payload) return null;
      return {
        mode: channelMode,
        magic,
        compressed: magic.endsWith('comp'),
        payload
      };
    }

    const found = readStream('alpha') || readStream('rgb');
    if (!found) return { present: false };

    let text = '';
    if (found.compressed) {
      const inflated = await decompressBytes(found.payload, 'gzip');
      if (inflated) text = decodeUtf8(inflated);
    } else {
      text = decodeUtf8(found.payload);
    }

    const parsed = parseNovelAiPayload(text) || parseA1111Parameters(text) || {
      generator: 'NovelAI Stealth',
      positive: text.slice(0, 2000),
      negative: '',
      params: {},
      raw: text
    };

    return {
      present: true,
      mode: found.mode,
      magic: found.magic,
      compressed: found.compressed,
      bytes: found.payload.length,
      ...parsed
    };
  }

  // Embeds uncompressed NovelAI-compatible stealth_pnginfo into ImageData alpha LSB (for Demo & tests)
  function embedNovelAiStealth(imageData, text) {
    const { width, height, data } = imageData;
    const enc = new TextEncoder();
    const magicBytes = enc.encode('stealth_pnginfo');
    const payloadBytes = enc.encode(String(text || ''));
    const bitLength = payloadBytes.length * 8;
    const header = new Uint8Array(magicBytes.length + 4 + payloadBytes.length);
    header.set(magicBytes, 0);
    header[15] = (bitLength >>> 24) & 0xFF;
    header[16] = (bitLength >>> 16) & 0xFF;
    header[17] = (bitLength >>> 8) & 0xFF;
    header[18] = bitLength & 0xFF;
    header.set(payloadBytes, 19);

    const totalBits = header.length * 8;
    if (totalBits > width * height) {
      throw new Error('Image too small for stealth payload');
    }

    // Set all alpha to 254/255 first so image looks fully opaque
    for (let i = 3; i < data.length; i += 4) data[i] = 255;

    let bitPos = 0;
    for (let x = 0; x < width && bitPos < totalBits; x++) {
      for (let y = 0; y < height && bitPos < totalBits; y++) {
        const byteVal = header[bitPos >>> 3];
        const bit = (byteVal >>> (7 - (bitPos & 7))) & 1;
        const idx = (y * width + x) * 4 + 3;
        data[idx] = (data[idx] & 0xFE) | bit; // 254 or 255 (imperceptible)
        bitPos++;
      }
    }
    return imageData;
  }

  // Injects a valid PNG chunk (with IEEE CRC32) right after IHDR (used for Demo & tests)
  function injectPngChunk(pngBytes, type, payloadBytes) {
    const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
    const view = new DataView(src.buffer, src.byteOffset, src.byteLength);
    const ihdrLen = view.getUint32(8, false);
    const insertAt = 8 + 12 + ihdrLen;
    const payload = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes);
    const chunk = new Uint8Array(12 + payload.length);
    const cv = new DataView(chunk.buffer);
    cv.setUint32(0, payload.length, false);
    for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
    chunk.set(payload, 8);
    cv.setUint32(8 + payload.length, crc32(chunk, 4, 8 + payload.length), false);
    return concatUint8Arrays([src.subarray(0, insertAt), chunk, src.subarray(insertAt)]);
  }

  async function inspectAiMetadata(buffer, options) {
    const opts = options || {};
    const base = readImageMetadata(buffer);
    const format = base.format;
    const view = new DataView(buffer);
    const src = new Uint8Array(buffer);
    const len = view.byteLength;

    const c2paRawChunks = [];
    let c2paContainer = '';
    const xmpStrings = [];
    const iptcStrings = [];
    const textEntries = []; // { key, source, value }
    const rawChunks = []; // { container, label, bytes, category }

    if (format === 'JPEG') {
      let offset = 2;
      while (offset + 4 <= len) {
        if (view.getUint8(offset) !== 0xFF) break;
        while (offset + 1 < len && view.getUint8(offset + 1) === 0xFF) offset++;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xDA || marker === 0xD9) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { offset += 2; continue; }
        const segLen = view.getUint16(offset + 2, false);
        if (segLen < 2 || offset + 2 + segLen > len) break;
        const pStart = offset + 4;
        const pLen = segLen - 2;

        if (marker === 0xE1) {
          const head6 = readAscii(view, pStart, 6);
          const head35 = readAscii(view, pStart, 35);
          if (head6 === 'Exif') {
            rawChunks.push({ container: 'JPEG APP1', label: `EXIF${base.tagCount ? ` (${base.tagCount} tags)` : ''}`, bytes: 2 + segLen, category: 'exif' });
          } else if (head35.startsWith('http://ns.adobe.com/xap/') || head35.startsWith('http://ns.adobe.com/xmp/')) {
            xmpStrings.push(decodeUtf8(src.subarray(pStart, pStart + pLen)));
            rawChunks.push({ container: 'JPEG APP1', label: 'Adobe XMP', bytes: 2 + segLen, category: 'xmp' });
          }
        } else if (marker === 0xEB && isJpegC2paSegment(view, pStart, pLen)) {
          c2paContainer = 'JPEG APP11';
          c2paRawChunks.push(src.subarray(pStart, pStart + pLen));
          rawChunks.push({ container: 'JPEG APP11', label: 'C2PA / JUMBF', bytes: 2 + segLen, category: 'c2pa' });
        } else if (marker === 0xED) {
          iptcStrings.push(extractPrintableRuns(src.subarray(pStart, pStart + pLen), 4).join(' '));
          rawChunks.push({ container: 'JPEG APP13', label: 'IPTC / Photoshop', bytes: 2 + segLen, category: 'iptc' });
        } else if (marker === 0xFE) {
          const comTxt = decodeUtf8(src.subarray(pStart, pStart + pLen)).replace(/\0+$/g, '').trim();
          if (comTxt) textEntries.push({ key: 'JPEG Comment', source: 'JPEG COM', value: comTxt });
          rawChunks.push({ container: 'JPEG COM', label: 'Comment', bytes: 2 + segLen, category: 'text' });
        }
        offset += 2 + segLen;
      }
    } else if (format === 'PNG') {
      let offset = 8;
      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        const pStart = offset + 8;
        if (offset + 12 + chunkLen > len) break;

        if (type === 'eXIf') {
          rawChunks.push({ container: 'PNG eXIf', label: `EXIF${base.tagCount ? ` (${base.tagCount} tags)` : ''}`, bytes: 12 + chunkLen, category: 'exif' });
        } else if (type === 'caBX') {
          c2paContainer = 'PNG caBX';
          c2paRawChunks.push(src.subarray(pStart, pStart + chunkLen));
          rawChunks.push({ container: 'PNG caBX', label: 'C2PA / JUMBF', bytes: 12 + chunkLen, category: 'c2pa' });
        } else if (type === 'tEXt') {
          const chunk = src.subarray(pStart, pStart + chunkLen);
          const nul = chunk.indexOf(0);
          if (nul > 0) {
            const key = decodeLatin1(chunk.subarray(0, nul));
            const val = decodeLatin1(chunk.subarray(nul + 1));
            textEntries.push({ key, source: 'PNG tEXt', value: val });
            rawChunks.push({ container: 'PNG tEXt', label: key, bytes: 12 + chunkLen, category: 'text' });
          }
        } else if (type === 'zTXt') {
          const chunk = src.subarray(pStart, pStart + chunkLen);
          const nul = chunk.indexOf(0);
          if (nul > 0 && nul + 2 < chunk.length) {
            const key = decodeLatin1(chunk.subarray(0, nul));
            const inflated = await decompressBytes(chunk.subarray(nul + 2), 'deflate');
            if (inflated) {
              textEntries.push({ key, source: 'PNG zTXt', value: decodeUtf8(inflated) });
            }
            rawChunks.push({ container: 'PNG zTXt', label: `${key} (zlib)`, bytes: 12 + chunkLen, category: 'text' });
          }
        } else if (type === 'iTXt') {
          const chunk = src.subarray(pStart, pStart + chunkLen);
          const nul1 = chunk.indexOf(0);
          if (nul1 > 0 && nul1 + 3 <= chunk.length) {
            const key = decodeLatin1(chunk.subarray(0, nul1));
            const compFlag = chunk[nul1 + 1];
            let pos = nul1 + 3;
            const nul2 = chunk.indexOf(0, pos);
            if (nul2 >= 0) {
              const nul3 = chunk.indexOf(0, nul2 + 1);
              if (nul3 >= 0) {
                const rawVal = chunk.subarray(nul3 + 1);
                let val = '';
                if (compFlag === 1) {
                  const inflated = await decompressBytes(rawVal, 'deflate');
                  val = inflated ? decodeUtf8(inflated) : '';
                } else {
                  val = decodeUtf8(rawVal);
                }
                if (key === 'XML:com.adobe.xmp') {
                  xmpStrings.push(val);
                  rawChunks.push({ container: 'PNG iTXt', label: 'XML:com.adobe.xmp', bytes: 12 + chunkLen, category: 'xmp' });
                } else {
                  if (val) textEntries.push({ key, source: 'PNG iTXt', value: val });
                  rawChunks.push({ container: 'PNG iTXt', label: key, bytes: 12 + chunkLen, category: 'text' });
                }
              }
            }
          }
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
        const pStart = offset + 8;
        if (pStart + chunkLen > len) break;
        if (type === 'EXIF') {
          rawChunks.push({ container: 'WebP EXIF', label: `EXIF${base.tagCount ? ` (${base.tagCount} tags)` : ''}`, bytes: 8 + padded, category: 'exif' });
        } else if (type === 'XMP ') {
          xmpStrings.push(decodeUtf8(src.subarray(pStart, pStart + chunkLen)));
          rawChunks.push({ container: 'WebP XMP', label: 'Adobe XMP', bytes: 8 + padded, category: 'xmp' });
        } else if (type === 'C2PA' || type === 'JUMB') {
          c2paContainer = `WebP ${type}`;
          c2paRawChunks.push(src.subarray(pStart, pStart + chunkLen));
          rawChunks.push({ container: `WebP ${type}`, label: 'C2PA / JUMBF', bytes: 8 + padded, category: 'c2pa' });
        }
        offset += 8 + padded;
      }
    }

    // Also inspect EXIF UserComment & ComfyUI WebP/JPEG EXIF Make/ImageDescription ("Prompt:" / "Workflow:")
    const userComment = extractExifUserComment(buffer, format);
    if (userComment) {
      textEntries.push({ key: 'UserComment', source: 'EXIF', value: userComment });
    }
    const exifFieldsToCheck = [base.fields && base.fields.description, base.fields && base.fields.make];
    for (const val of exifFieldsToCheck) {
      if (!val || typeof val !== 'string') continue;
      if (/^Prompt:\s*\{/i.test(val)) {
        textEntries.push({ key: 'prompt', source: 'EXIF (ComfyUI)', value: val.replace(/^Prompt:\s*/i, '') });
      } else if (/^Workflow:\s*\{/i.test(val)) {
        textEntries.push({ key: 'workflow', source: 'EXIF (ComfyUI)', value: val.replace(/^Workflow:\s*/i, '') });
      }
    }

    const c2pa = parseC2paSummary(c2paRawChunks, c2paContainer);
    const iptcAi = parseXmpAndIptcAi(xmpStrings, iptcStrings);

    // Parse structured AI prompts from PNG text chunks / EXIF UserComment / ComfyUI EXIF
    const byKey = {};
    for (const entry of textEntries) {
      if (!byKey[entry.key]) byKey[entry.key] = entry.value;
    }

    let promptInfo = null;
    if (byKey.parameters && /Steps:|Negative prompt:|CFG scale:|Sampler:|Model:/i.test(byKey.parameters)) {
      promptInfo = parseA1111Parameters(byKey.parameters);
    } else if (byKey.prompt && byKey.prompt.trim().startsWith('{')) {
      promptInfo = parseComfyUiPrompt(byKey.prompt, byKey.workflow);
    } else if ((byKey.Software && /NovelAI/i.test(byKey.Software)) || (byKey.Source && /NovelAI/i.test(byKey.Source)) || (byKey.Comment && /"uc"\s*:|"steps"\s*:/.test(byKey.Comment))) {
      promptInfo = parseNovelAiPayload(byKey.Comment || '{}', byKey.Description || '', byKey.Source || '');
    } else if (userComment && /Steps:|Negative prompt:|CFG scale:/i.test(userComment)) {
      promptInfo = parseA1111Parameters(userComment);
    } else if (byKey.invokeai_metadata || byKey['sd-metadata'] || byKey.sui_image_params) {
      const k = byKey.invokeai_metadata ? 'InvokeAI' : (byKey.sui_image_params ? 'SwarmUI' : 'Stable Diffusion');
      const raw = byKey.invokeai_metadata || byKey.sui_image_params || byKey['sd-metadata'];
      promptInfo = { generator: k, positive: '', negative: '', params: {}, raw };
    } else if (byKey.Description && (byKey.Author || byKey.Software || /--\w+/.test(byKey.Description))) {
      promptInfo = {
        generator: /Midjourney/i.test(byKey.Author || byKey.Software || '') || /--ar |--v |--stylize /.test(byKey.Description) ? 'Midjourney' : (byKey.Software || 'AI Image Metadata'),
        positive: byKey.Description,
        negative: '',
        params: byKey.Author ? { Author: byKey.Author } : {},
        raw: byKey.Description
      };
    }

    const stealth = opts.imageData ? await readNovelAiStealth(opts.imageData) : { present: false };
    if (stealth && stealth.present) {
      rawChunks.push({
        container: stealth.mode === 'alpha' ? 'PNG Alpha LSB' : 'PNG RGB LSB',
        label: stealth.magic,
        bytes: stealth.bytes || 0,
        category: 'stealth'
      });
    }

    const hasAiPrompt = Boolean(promptInfo) || Boolean(byKey.workflow);
    const hasStealth = Boolean(stealth && stealth.present);
    const exifSoftwareAi = Boolean(base.fields && /OpenAI|ChatGPT|DALL|Midjourney|Firefly|NovelAI|ComfyUI|Stable Diffusion|Flux|Imagen|Gemini/i.test(base.fields.software || base.fields.description || ''));

    const aiDetected = Boolean(c2pa.present || iptcAi.hasAiFlag || hasAiPrompt || hasStealth || exifSoftwareAi);

    let instagramAiRisk = 'none';
    if (c2pa.hasAiAssertion || /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia/i.test(iptcAi.digitalSourceType || c2pa.digitalSourceType || '')) {
      instagramAiRisk = 'high';
    } else if (c2pa.present || iptcAi.hasAiFlag || hasAiPrompt || hasStealth || exifSoftwareAi) {
      instagramAiRisk = 'medium';
    }

    return {
      ...base,
      c2pa,
      iptcAi,
      promptInfo,
      comfyWorkflowPresent: Boolean(byKey.workflow),
      textEntries,
      rawChunks,
      stealth,
      aiDetected,
      instagramAiRisk
    };
  }

  // =========================================================================
  // 7. LOSSLESS BINARY DPI READER & WRITER (JPEG JFIF/EXIF/8BIM + PNG pHYs)
  // =========================================================================
  function parseTiffDpi(view, tiffStart) {
    if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return null;
    const endian = view.getUint16(tiffStart, false);
    const little = endian === 0x4949 ? true : (endian === 0x4D4D ? false : null);
    if (little === null || view.getUint16(tiffStart + 2, little) !== 0x002A) return null;
    const firstIfdOffset = view.getUint32(tiffStart + 4, little);
    const ifdStart = tiffStart + firstIfdOffset;
    if (ifdStart < 0 || ifdStart + 2 > view.byteLength) return null;
    const count = view.getUint16(ifdStart, little);

    let xRes = null;
    let yRes = null;
    let unit = 2; // EXIF spec default: 2 = inches
    let xMeta = null;
    let yMeta = null;
    let unitMeta = null;

    for (let i = 0; i < count; i++) {
      const entryOffset = ifdStart + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, little);
      const type = view.getUint16(entryOffset + 2, little);
      const cnt = view.getUint32(entryOffset + 4, little);

      if ((tag === 0x011A || tag === 0x011B) && type === 5 && cnt === 1) {
        const valOff = tiffStart + view.getUint32(entryOffset + 8, little);
        const val = readRational(view, valOff, little, false);
        if (tag === 0x011A) { xRes = val; xMeta = { offset: valOff, little }; }
        else { yRes = val; yMeta = { offset: valOff, little }; }
      } else if (tag === 0x0128 && type === 3 && cnt === 1) {
        unit = view.getUint16(entryOffset + 8, little);
        unitMeta = { offset: entryOffset + 8, little };
      }
    }

    if (xRes === null && yRes === null) return { x: null, y: null, unit, xMeta, yMeta, unitMeta };
    const factor = unit === 3 ? 2.54 : 1; // 3 = pixels/cm -> pixels/inch
    const xDpi = xRes ? Math.round(xRes * factor) : null;
    const yDpi = yRes ? Math.round(yRes * factor) : xDpi;
    return { x: xDpi, y: yDpi, unit, xMeta, yMeta, unitMeta };
  }

  function patchTiffDpiInPlace(bytes, tiffStart, xDpi, yDpi) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const info = parseTiffDpi(view, tiffStart);
    if (!info) return false;
    let patched = false;
    if (info.xMeta && info.xMeta.offset + 8 <= bytes.length) {
      view.setUint32(info.xMeta.offset, Math.round(xDpi) >>> 0, info.xMeta.little);
      view.setUint32(info.xMeta.offset + 4, 1, info.xMeta.little);
      patched = true;
    }
    if (info.yMeta && info.yMeta.offset + 8 <= bytes.length) {
      view.setUint32(info.yMeta.offset, Math.round(yDpi) >>> 0, info.yMeta.little);
      view.setUint32(info.yMeta.offset + 4, 1, info.yMeta.little);
      patched = true;
    }
    if (info.unitMeta && info.unitMeta.offset + 2 <= bytes.length) {
      view.setUint16(info.unitMeta.offset, 2, info.unitMeta.little); // 2 = inches
      patched = true;
    }
    return patched;
  }

  function buildMinimalDpiExifApp1(xDpi, yDpi) {
    // Minimal standard little-endian TIFF with IFD0: XResolution (0x011A), YResolution (0x011B), ResolutionUnit (0x0128 = 2)
    // TIFF layout (66 bytes):
    // 0..7:   "II", 42, IFD0 offset = 8
    // 8..9:   entry count = 3
    // 10..21: 0x011A RATIONAL(5) count=1 offset=50
    // 22..33: 0x011B RATIONAL(5) count=1 offset=58
    // 34..45: 0x0128 SHORT(3)    count=1 value=2
    // 46..49: next IFD = 0
    // 50..57: xDpi / 1
    // 58..65: yDpi / 1
    const tiffLen = 66;
    const totalLen = 2 + 2 + 6 + tiffLen; // FF E1 + segLen + "Exif\0\0" + tiff
    const seg = new Uint8Array(totalLen);
    const v = new DataView(seg.buffer);
    seg[0] = 0xFF; seg[1] = 0xE1;
    v.setUint16(2, totalLen - 2, false);
    seg[4] = 0x45; seg[5] = 0x78; seg[6] = 0x69; seg[7] = 0x66; seg[8] = 0x00; seg[9] = 0x00;
    const t = 10;
    seg[t] = 0x49; seg[t + 1] = 0x49;
    v.setUint16(t + 2, 0x002A, true);
    v.setUint32(t + 4, 8, true);
    v.setUint16(t + 8, 3, true);
    // Entry 0: XResolution
    v.setUint16(t + 10, 0x011A, true); v.setUint16(t + 12, 5, true); v.setUint32(t + 14, 1, true); v.setUint32(t + 18, 50, true);
    // Entry 1: YResolution
    v.setUint16(t + 22, 0x011B, true); v.setUint16(t + 24, 5, true); v.setUint32(t + 26, 1, true); v.setUint32(t + 30, 58, true);
    // Entry 2: ResolutionUnit = 2 (inches)
    v.setUint16(t + 34, 0x0128, true); v.setUint16(t + 36, 3, true); v.setUint32(t + 38, 1, true); v.setUint16(t + 42, 2, true);
    // Next IFD = 0
    v.setUint32(t + 46, 0, true);
    // Rationals
    v.setUint32(t + 50, Math.round(xDpi) >>> 0, true); v.setUint32(t + 54, 1, true);
    v.setUint32(t + 58, Math.round(yDpi) >>> 0, true); v.setUint32(t + 62, 1, true);
    return seg;
  }

  function buildJfifApp0(xDpi, yDpi) {
    const seg = new Uint8Array(18);
    const v = new DataView(seg.buffer);
    seg[0] = 0xFF; seg[1] = 0xE0;
    v.setUint16(2, 16, false);
    // "JFIF\0"
    seg[4] = 0x4A; seg[5] = 0x46; seg[6] = 0x49; seg[7] = 0x46; seg[8] = 0x00;
    seg[9] = 1; seg[10] = 1; // version 1.01
    seg[11] = 1; // units = 1 (dots per inch)
    v.setUint16(12, Math.min(65535, Math.max(1, Math.round(xDpi))), false);
    v.setUint16(14, Math.min(65535, Math.max(1, Math.round(yDpi))), false);
    seg[16] = 0; seg[17] = 0;
    return seg;
  }

  function scanApp13Resolution(view, pStart, pLen, patchDpi) {
    // Photoshop 3.0\0 header = 14 bytes
    if (pLen < 26) return null;
    if (readAscii(view, pStart, 14) !== 'Photoshop 3.0') return null;
    let pos = pStart + 14;
    const end = pStart + pLen;
    while (pos + 12 <= end) {
      if (readAscii(view, pos, 4) !== '8BIM') break;
      const resId = view.getUint16(pos + 4, false);
      const nameLen = view.getUint8(pos + 6);
      const nameTotal = (1 + nameLen) + ((1 + nameLen) % 2);
      const sizeOff = pos + 6 + nameTotal;
      if (sizeOff + 4 > end) break;
      const dataSize = view.getUint32(sizeOff, false);
      const dataOff = sizeOff + 4;
      if (dataOff + dataSize > end) break;
      if (resId === 0x03ED && dataSize >= 16) {
        if (patchDpi) {
          const xFixed = (Math.min(32767, Math.max(1, Math.round(patchDpi.x))) << 16) >>> 0;
          const yFixed = (Math.min(32767, Math.max(1, Math.round(patchDpi.y))) << 16) >>> 0;
          view.setUint32(dataOff, xFixed, false);
          view.setUint16(dataOff + 4, 1, false); // 1 = pixels/inch
          view.setUint32(dataOff + 8, yFixed, false);
          view.setUint16(dataOff + 12, 1, false); // 1 = pixels/inch
          return { x: patchDpi.x, y: patchDpi.y, patched: true };
        }
        const hRes = view.getUint32(dataOff, false) / 65536;
        const hUnit = view.getUint16(dataOff + 4, false); // 1 = ppi, 2 = ppcm
        const vRes = view.getUint32(dataOff + 8, false) / 65536;
        const vUnit = view.getUint16(dataOff + 12, false);
        const x = Math.round(hUnit === 2 ? hRes * 2.54 : hRes);
        const y = Math.round(vUnit === 2 ? vRes * 2.54 : vRes);
        return { x: x > 0 ? x : null, y: y > 0 ? y : null };
      }
      pos = dataOff + dataSize + (dataSize % 2);
    }
    return null;
  }

  function buildPngPhysChunk(xDpi, yDpi) {
    const xPpm = Math.max(1, Math.round(xDpi / 0.0254));
    const yPpm = Math.max(1, Math.round(yDpi / 0.0254));
    const chunk = new Uint8Array(21); // 4 len + 4 type + 9 data + 4 crc
    const v = new DataView(chunk.buffer);
    v.setUint32(0, 9, false);
    chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73; // "pHYs"
    v.setUint32(8, xPpm >>> 0, false);
    v.setUint32(12, yPpm >>> 0, false);
    chunk[16] = 1; // unit = meters
    v.setUint32(17, crc32(chunk, 4, 17), false);
    return chunk;
  }

  function readImageDpi(buffer) {
    const format = detectFormat(buffer);
    const view = new DataView(buffer);
    const len = view.byteLength;
    let width = null;
    let height = null;
    const sources = { jfif: null, exif: null, photoshop: null, phys: null };

    if (format === 'JPEG') {
      let offset = 2;
      while (offset + 4 <= len) {
        if (view.getUint8(offset) !== 0xFF) break;
        while (offset + 1 < len && view.getUint8(offset + 1) === 0xFF) offset++;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xDA || marker === 0xD9) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { offset += 2; continue; }
        const segLen = view.getUint16(offset + 2, false);
        if (segLen < 2 || offset + 2 + segLen > len) break;
        const pStart = offset + 4;
        const pLen = segLen - 2;

        if (marker === 0xE0 && pLen >= 12 && readAscii(view, pStart, 5) === 'JFIF') {
          const units = view.getUint8(pStart + 7);
          const xDen = view.getUint16(pStart + 8, false);
          const yDen = view.getUint16(pStart + 10, false);
          if (units === 1 && xDen > 0) {
            sources.jfif = { x: xDen, y: yDen || xDen, unit: 'inch' };
          } else if (units === 2 && xDen > 0) {
            sources.jfif = { x: Math.round(xDen * 2.54), y: Math.round((yDen || xDen) * 2.54), unit: 'cm' };
          }
        } else if (marker === 0xE1 && pLen >= 14 && readAscii(view, pStart, 6) === 'Exif') {
          const ex = parseTiffDpi(view, pStart + 6);
          if (ex && ex.x) sources.exif = { x: ex.x, y: ex.y || ex.x, unit: ex.unit === 3 ? 'cm' : 'inch' };
        } else if (marker === 0xED) {
          const ps = scanApp13Resolution(view, pStart, pLen, null);
          if (ps && ps.x) sources.photoshop = { x: ps.x, y: ps.y || ps.x, unit: 'inch' };
        } else if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) ||
                   (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
          if (pLen >= 5 && width === null) {
            height = view.getUint16(pStart + 1, false);
            width = view.getUint16(pStart + 3, false);
          }
        }
        offset += 2 + segLen;
      }
    } else if (format === 'PNG') {
      if (len >= 24) {
        width = view.getUint32(16, false);
        height = view.getUint32(20, false);
      }
      let offset = 8;
      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        const pStart = offset + 8;
        if (offset + 12 + chunkLen > len) break;
        if (type === 'pHYs' && chunkLen === 9) {
          const xPpm = view.getUint32(pStart, false);
          const yPpm = view.getUint32(pStart + 4, false);
          const unit = view.getUint8(pStart + 8);
          if (unit === 1 && xPpm > 0) {
            sources.phys = {
              x: Math.round(xPpm * 0.0254),
              y: Math.round((yPpm || xPpm) * 0.0254),
              xPpm,
              yPpm
            };
          }
        } else if (type === 'eXIf' && chunkLen >= 8) {
          const ex = parseTiffDpi(view, pStart);
          if (ex && ex.x) sources.exif = { x: ex.x, y: ex.y || ex.x, unit: ex.unit === 3 ? 'cm' : 'inch' };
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
        const pStart = offset + 8;
        if (pStart + chunkLen > len) break;
        if (type === 'EXIF' && chunkLen >= 8) {
          const tiffOff = readAscii(view, pStart, 6) === 'Exif' ? pStart + 6 : pStart;
          const ex = parseTiffDpi(view, tiffOff);
          if (ex && ex.x) sources.exif = { x: ex.x, y: ex.y || ex.x, unit: ex.unit === 3 ? 'cm' : 'inch' };
        }
        offset += 8 + padded;
      }
    }

    // Priority order matches real-world viewers (Photoshop/Preview/Windows):
    // PNG: pHYs > EXIF; JPEG: EXIF > JFIF > Photoshop
    const primary = format === 'PNG'
      ? (sources.phys || sources.exif)
      : (sources.exif || sources.jfif || sources.photoshop);

    return {
      format,
      width,
      height,
      dpiX: primary ? primary.x : null,
      dpiY: primary ? primary.y : null,
      effectiveDpiX: primary ? primary.x : 72,
      effectiveDpiY: primary ? primary.y : 72,
      isDefault: !primary,
      sources,
      losslessDpiSupported: format === 'JPEG' || format === 'PNG'
    };
  }

  function writeImageDpi(buffer, targetDpiX, targetDpiY, options) {
    const opts = options || {};
    const skipExifInject = Boolean(opts.skipExifInject);
    const xDpi = Math.min(2400, Math.max(1, Math.round(Number(targetDpiX) || 300)));
    const yDpi = Math.min(2400, Math.max(1, Math.round(Number(targetDpiY) || xDpi)));
    const format = detectFormat(buffer);
    const src = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const len = src.length;
    const updatedTargets = [];

    if (format === 'JPEG') {
      const chunks = [];
      let offset = 2;
      let hasJfif = false;
      let hasExif = false;
      let exifPatched = false;

      while (offset + 2 <= len) {
        if (src[offset] !== 0xFF) {
          chunks.push(src.subarray(offset));
          break;
        }
        let markerPos = offset;
        while (markerPos + 1 < len && src[markerPos + 1] === 0xFF) markerPos++;
        const marker = src[markerPos + 1];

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

        const pStart = markerPos + 4;
        const pLen = segLen - 2;

        if (marker === 0xE0 && pLen >= 12 && readAscii(view, pStart, 5) === 'JFIF') {
          hasJfif = true;
          const copy = new Uint8Array(src.subarray(offset, segEnd));
          const relP = (markerPos - offset) + 4;
          const cv = new DataView(copy.buffer);
          copy[relP + 7] = 1; // dots per inch
          cv.setUint16(relP + 8, xDpi, false);
          cv.setUint16(relP + 10, yDpi, false);
          chunks.push(copy);
          updatedTargets.push('JFIF APP0');
        } else if (marker === 0xE1 && pLen >= 14 && readAscii(view, pStart, 6) === 'Exif') {
          hasExif = true;
          const copy = new Uint8Array(src.subarray(offset, segEnd));
          const relTiff = (markerPos - offset) + 10;
          if (patchTiffDpiInPlace(copy, relTiff, xDpi, yDpi)) {
            exifPatched = true;
            updatedTargets.push('EXIF APP1');
          }
          chunks.push(copy);
        } else if (marker === 0xED) {
          const copy = new Uint8Array(src.subarray(offset, segEnd));
          const relP = (markerPos - offset) + 4;
          const cv = new DataView(copy.buffer);
          const psRes = scanApp13Resolution(cv, relP, pLen, { x: xDpi, y: yDpi });
          if (psRes && psRes.patched) updatedTargets.push('Photoshop APP13');
          chunks.push(copy);
        } else {
          chunks.push(src.subarray(offset, segEnd));
        }
        offset = segEnd;
      }

      const prefix = [src.subarray(0, 2)]; // SOI
      if (!hasJfif) {
        prefix.push(buildJfifApp0(xDpi, yDpi));
        updatedTargets.unshift('JFIF APP0');
      }
      if (!hasExif && !skipExifInject) {
        prefix.push(buildMinimalDpiExifApp1(xDpi, yDpi));
        updatedTargets.push('EXIF APP1');
      }

      const out = concatUint8Arrays([...prefix, ...chunks]);
      return {
        bytes: out,
        mime: 'image/jpeg',
        ext: 'jpg',
        lossless: true,
        dpiX: xDpi,
        dpiY: yDpi,
        exifPatched: exifPatched || (!hasExif && !skipExifInject),
        updatedTargets
      };
    }

    if (format === 'PNG') {
      const chunks = [src.subarray(0, 8)];
      const physChunk = buildPngPhysChunk(xDpi, yDpi);
      let offset = 8;
      let physInserted = false;

      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        const chunkEnd = offset + 12 + chunkLen;
        if (chunkEnd > len) {
          chunks.push(src.subarray(offset));
          break;
        }

        if (type === 'IHDR') {
          chunks.push(src.subarray(offset, chunkEnd));
          chunks.push(physChunk);
          physInserted = true;
          updatedTargets.push('PNG pHYs');
        } else if (type === 'pHYs') {
          // Replaced by the freshly built pHYs right after IHDR
        } else if (type === 'eXIf' && chunkLen >= 8) {
          const copy = new Uint8Array(src.subarray(offset, chunkEnd));
          if (patchTiffDpiInPlace(copy, 8, xDpi, yDpi)) {
            const cv = new DataView(copy.buffer);
            cv.setUint32(8 + chunkLen, crc32(copy, 4, 8 + chunkLen), false);
            updatedTargets.push('PNG eXIf');
          }
          chunks.push(copy);
        } else {
          chunks.push(src.subarray(offset, chunkEnd));
        }

        offset = chunkEnd;
        if (type === 'IEND') break;
      }

      if (!physInserted) {
        chunks.splice(1, 0, physChunk);
        updatedTargets.push('PNG pHYs');
      }

      const out = concatUint8Arrays(chunks);
      return {
        bytes: out,
        mime: 'image/png',
        ext: 'png',
        lossless: true,
        dpiX: xDpi,
        dpiY: yDpi,
        updatedTargets
      };
    }

    return null;
  }

  // =========================================================================
  // 8. COMPOSABLE EXPORT-TIME BINARY PIPELINE (Privacy + AI Clean + DPI)
  // =========================================================================
  function applyExportPipeline(buffer, options) {
    const opts = options || {};
    const format = detectFormat(buffer);
    let currentBuf = buffer;
    let bytes = new Uint8Array(buffer);
    let mime = format === 'PNG' ? 'image/png' : (format === 'WEBP' ? 'image/webp' : 'image/jpeg');
    let ext = format === 'PNG' ? 'png' : (format === 'WEBP' ? 'webp' : 'jpg');
    let lossless = format === 'JPEG' || format === 'PNG' || format === 'WEBP';
    let strippedMetadata = false;
    let strippedAiTags = false;
    let dpiResult = null;

    // Step 1: Strip metadata (either all EXIF/GPS/XMP/IPTC/C2PA, or AI/C2PA/XMP/IPTC while keeping camera EXIF)
    if (opts.stripAllMetadata) {
      const s = stripImageMetadata(currentBuf, {
        stripExif: true,
        stripXmp: true,
        stripIptc: true,
        stripC2pa: true,
        stripComments: true
      });
      if (s && s.bytes) {
        bytes = s.bytes;
        mime = s.mime;
        ext = s.ext;
        currentBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        strippedMetadata = true;
        strippedAiTags = true;
      }
    } else if (opts.stripAiTags) {
      const s = stripImageMetadata(currentBuf, {
        stripExif: false,
        stripXmp: true,
        stripIptc: true,
        stripC2pa: true,
        stripComments: true
      });
      if (s && s.bytes) {
        bytes = s.bytes;
        mime = s.mime;
        ext = s.ext;
        currentBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        strippedAiTags = true;
      }
    }

    // Step 2: Write target DPI (after stripping so DPI header is preserved; avoids re-injecting EXIF if EXIF was stripped)
    const targetDpi = Number(opts.targetDpi) || 0;
    if (targetDpi > 0) {
      const d = writeImageDpi(currentBuf, targetDpi, targetDpi, {
        skipExifInject: Boolean(opts.stripAllMetadata || opts.skipExifInject)
      });
      if (d && d.bytes) {
        bytes = d.bytes;
        mime = d.mime;
        ext = d.ext;
        dpiResult = d;
      }
    }

    return {
      bytes,
      mime,
      ext,
      lossless,
      strippedMetadata,
      strippedAiTags,
      dpiX: dpiResult ? dpiResult.dpiX : null,
      dpiY: dpiResult ? dpiResult.dpiY : null,
      updatedTargets: dpiResult ? dpiResult.updatedTargets : []
    };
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
    formatSettingsLine,
    inspectAiMetadata,
    readNovelAiStealth,
    embedNovelAiStealth,
    injectPngChunk,
    readImageDpi,
    writeImageDpi,
    applyExportPipeline
  };
})(typeof window !== 'undefined' ? window : globalThis);
