import crypto from 'crypto';
import type { TechnicalQualityGrade } from './schemas.js';

export const IMAGE_LIMITS = {
  maxDecodedImageBytes: 5 * 1024 * 1024, // 5 MB max per decoded image binary
  maxAggregateDecodedBytes: 11 * 1024 * 1024, // Keeps JSON body + overhead comfortably below Express 15 MB cap
  minDecodedBytes: 64, // Minimum viable header/payload size
  minAbsoluteWidthPx: 64,
  minAbsoluteHeightPx: 64,
  minRecommendedWidthPx: 224,
  minRecommendedHeightPx: 224
};

export interface RawImagePayload {
  angle: 'upper' | 'canopy' | 'underside' | 'seed_tag';
  mimeType?: string;
  dataBase64: string;
  sizeBytes?: number;
}

export interface ValidatedImageArtifact {
  angle: 'upper' | 'canopy' | 'underside' | 'seed_tag';
  detectedMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  cleanBase64: string;
  buffer: Buffer;
  decodedBytes: number;
  sha256: string;
  width: number;
  height: number;
  exifOrientation: number | null;
  blurScore: number; // Higher means higher byte-level edge/entropy variance (0..100)
  brightnessProxy: number; // Rough mean intensity proxy from entropy samples (0..255)
  technicalGrade: TechnicalQualityGrade;
  issues: string[];
}

export interface Stage1ValidationReport {
  overallTechnicalGrade: TechnicalQualityGrade;
  valid: boolean;
  validForAiInference: boolean;
  totalDecodedBytes: number;
  validatedImages: ValidatedImageArtifact[];
  missingAngles: Array<'upper' | 'canopy' | 'underside'>;
  duplicateAnglesDetected: boolean;
  technicalIssues: string[];
  qualityScore: number; // 0.0 .. 1.0 technical score ONLY
  latencyMs: number;
}

export function stripDataUriPrefix(raw: string): { declaredMime: string | null; b64: string } {
  const trimmed = (raw || '').trim();
  const match = /^data:([^;]+);base64,(.*)$/is.exec(trimmed);
  if (match) {
    return {
      declaredMime: match[1].toLowerCase(),
      b64: match[2].replace(/\s+/g, '')
    };
  }
  return {
    declaredMime: null,
    b64: trimmed.replace(/\s+/g, '')
  };
}

export function isStrictBase64(b64: string): boolean {
  if (!b64 || b64.length < 8) return false;
  if (b64.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(b64);
}

export function detectMagicMimeType(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunkHeader = buf.subarray(12, 16).toString('ascii');
  if (chunkHeader === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunkHeader === 'VP8 ' && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunkHeader === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  return null;
}

function parseJpegMetadata(buf: Buffer): {
  width: number;
  height: number;
  exifOrientation: number | null;
  hasEoi: boolean;
} | null {
  let offset = 2;
  let width = 0;
  let height = 0;
  let exifOrientation: number | null = null;
  let hasEoi = false;

  // Check EOI marker near tail for obvious truncation
  if (buf.length >= 4 && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9) {
    hasEoi = true;
  } else {
    // Allow minor trailing padding after EOI in camera containers
    for (let j = Math.max(2, buf.length - 32); j < buf.length - 1; j++) {
      if (buf[j] === 0xff && buf[j + 1] === 0xd9) {
        hasEoi = true;
        break;
      }
    }
  }

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd9) {
      hasEoi = true;
      break;
    }
    if (marker === 0xda) {
      // SOS (Start of Scan): compressed bitstream begins
      break;
    }
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }

    if (offset + 4 > buf.length) break;
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buf.length) {
      return null;
    }

    // APP1 EXIF Orientation tag (0x0112)
    if (marker === 0xe1 && segLen >= 16 && buf.subarray(offset + 4, offset + 10).toString('ascii') === 'Exif\0\0') {
      const tiffStart = offset + 10;
      if (tiffStart + 8 <= buf.length) {
        const byteOrder = buf.subarray(tiffStart, tiffStart + 2).toString('ascii');
        const le = byteOrder === 'II';
        const read16 = (pos: number) => (le ? buf.readUInt16LE(pos) : buf.readUInt16BE(pos));
        const read32 = (pos: number) => (le ? buf.readUInt32LE(pos) : buf.readUInt32BE(pos));
        if (tiffStart + 8 <= offset + 2 + segLen) {
          const ifdOffset = read32(tiffStart + 4);
          const ifdPos = tiffStart + ifdOffset;
          if (ifdPos + 2 <= offset + 2 + segLen) {
            const entries = read16(ifdPos);
            for (let i = 0; i < entries; i++) {
              const entryPos = ifdPos + 2 + i * 12;
              if (entryPos + 12 > offset + 2 + segLen) break;
              const tag = read16(entryPos);
              if (tag === 0x0112) {
                const orient = read16(entryPos + 8);
                if (orient >= 1 && orient <= 8) {
                  exifOrientation = orient;
                }
                break;
              }
            }
          }
        }
      }
    }

    // SOF0 / SOF1 / SOF2 / SOF3 markers contain height & width
    if ((marker >= 0xc0 && marker <= 0xc3) && segLen >= 7) {
      height = buf.readUInt16BE(offset + 5);
      width = buf.readUInt16BE(offset + 7);
    }

    offset += 2 + segLen;
  }

  if (!width || !height) return null;
  return { width, height, exifOrientation, hasEoi };
}

/**
 * Computes statistical byte-gradient and distribution spread across compressed/raw body
 * to flag completely flat, blank, dark, or over-uniform broken captures cleanly without external native deps.
 */
function analyzeStatisticalBufferQuality(buf: Buffer): { blurScore: number; brightnessProxy: number; flatFrame: boolean } {
  const start = Math.min(buf.length - 1, 64);
  const sampleLen = Math.min(buf.length - start, 8192);
  if (sampleLen < 16) {
    return { blurScore: 0, brightnessProxy: 0, flatFrame: true };
  }

  let sum = 0;
  let diffSum = 0;
  let uniqueBuckets = new Set<number>();
  for (let i = start; i < start + sampleLen; i++) {
    const val = buf[i];
    sum += val;
    uniqueBuckets.add(val >> 3);
    if (i > start) {
      diffSum += Math.abs(val - buf[i - 1]);
    }
  }
  const mean = sum / sampleLen;
  const avgDiff = diffSum / (sampleLen - 1);
  // Real photographic streams have healthy byte variation and multi-bucket distribution
  const flatFrame = uniqueBuckets.size <= 3 || avgDiff < 1.5;
  const blurScore = Math.min(100, Math.round((avgDiff / 64) * 100));
  return { blurScore, brightnessProxy: Math.round(mean), flatFrame };
}

/**
 * STAGE 1: Synchronous Technical Image & Binary Validation.
 * Never performs semantic plant vs non-plant classification (owned by Stage 2 Gemini).
 */
export function validateAndInspectImages(
  images: RawImagePayload[],
  requirePrimaryAngles = true
): Stage1ValidationReport {
  const start = Date.now();
  const validatedImages: ValidatedImageArtifact[] = [];
  const technicalIssues: string[] = [];
  const seenHashes = new Map<string, string>();
  let totalDecodedBytes = 0;
  let duplicateAnglesDetected = false;
  let hasInvalid = false;
  let hasLow = false;
  let hasMedium = false;

  if (!Array.isArray(images) || images.length === 0) {
    return {
      overallTechnicalGrade: 'INVALID',
      valid: false,
      validForAiInference: false,
      totalDecodedBytes: 0,
      validatedImages: [],
      missingAngles: ['upper', 'canopy', 'underside'],
      duplicateAnglesDetected: false,
      technicalIssues: ['No image payloads provided.'],
      qualityScore: 0,
      latencyMs: Date.now() - start
    };
  }

  for (let idx = 0; idx < images.length; idx++) {
    const raw = images[idx];
    const angle = raw.angle || 'upper';
    const { b64 } = stripDataUriPrefix(raw.dataBase64 || '');
    const issues: string[] = [];

    if (!isStrictBase64(b64)) {
      hasInvalid = true;
      technicalIssues.push(`Image '${angle}' contains invalid or malformed Base64 encoding.`);
      continue;
    }

    const buf = Buffer.from(b64, 'base64');
    const decodedBytes = buf.length;
    totalDecodedBytes += decodedBytes;

    if (decodedBytes < IMAGE_LIMITS.minDecodedBytes) {
      hasInvalid = true;
      technicalIssues.push(`Image '${angle}' (${decodedBytes} bytes) is empty or truncated.`);
      continue;
    }

    if (decodedBytes > IMAGE_LIMITS.maxDecodedImageBytes) {
      hasInvalid = true;
      technicalIssues.push(
        `Image '${angle}' decoded binary (${(decodedBytes / (1024 * 1024)).toFixed(2)} MB) exceeds 5.0 MB limit.`
      );
      continue;
    }

    const detectedMime = detectMagicMimeType(buf);
    if (!detectedMime) {
      hasInvalid = true;
      technicalIssues.push(`Image '${angle}' failed magic-byte validation (supported: JPEG, PNG, WEBP).`);
      continue;
    }

    let width = 0;
    let height = 0;
    let exifOrientation: number | null = null;

    if (detectedMime === 'image/png') {
      const dims = parsePngDimensions(buf);
      if (!dims) {
        hasInvalid = true;
        technicalIssues.push(`PNG image '${angle}' has corrupted IHDR dimensions.`);
        continue;
      }
      width = dims.width;
      height = dims.height;
    } else if (detectedMime === 'image/webp') {
      const dims = parseWebpDimensions(buf);
      if (!dims) {
        hasInvalid = true;
        technicalIssues.push(`WEBP image '${angle}' has corrupted VP8 headers.`);
        continue;
      }
      width = dims.width;
      height = dims.height;
    } else {
      const meta = parseJpegMetadata(buf);
      if (!meta) {
        hasInvalid = true;
        technicalIssues.push(`JPEG image '${angle}' has unreadable SOF frame dimensions or corrupted markers.`);
        continue;
      }
      width = meta.width;
      height = meta.height;
      exifOrientation = meta.exifOrientation;
      if (!meta.hasEoi) {
        hasLow = true;
        issues.push(`JPEG '${angle}' missing clean EOI trailer (possibly clipped upload).`);
      }
    }

    if (width < IMAGE_LIMITS.minAbsoluteWidthPx || height < IMAGE_LIMITS.minAbsoluteHeightPx) {
      hasInvalid = true;
      technicalIssues.push(
        `Image '${angle}' resolution (${width}x${height}) is below minimum 64x64 diagnostic threshold.`
      );
      continue;
    }

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    if (seenHashes.has(sha256)) {
      duplicateAnglesDetected = true;
      hasMedium = true;
      const firstAngle = seenHashes.get(sha256);
      issues.push(`Duplicate image binary matches '${firstAngle}' slot; multi-angle coverage reduced.`);
    } else {
      seenHashes.set(sha256, angle);
    }

    const { blurScore, brightnessProxy, flatFrame } = analyzeStatisticalBufferQuality(buf);

    let imgGrade: TechnicalQualityGrade = 'HIGH';
    if (width < IMAGE_LIMITS.minRecommendedWidthPx || height < IMAGE_LIMITS.minRecommendedHeightPx) {
      imgGrade = 'LOW';
      hasLow = true;
      issues.push(
        `Low resolution (${width}x${height}) on '${angle}' limits microscopic lesion inspection (recommended >= 224x224).`
      );
    }
    if (flatFrame) {
      imgGrade = 'LOW';
      hasLow = true;
      issues.push(`Image '${angle}' shows uniform flat/blank signal variance (severe blur or lens obstruction).`);
    }

    if (exifOrientation && exifOrientation !== 1) {
      issues.push(`EXIF orientation ${exifOrientation} detected on '${angle}'; preserved for downstream visual normalization.`);
    }

    technicalIssues.push(...issues);
    if (imgGrade === 'HIGH' && duplicateAnglesDetected) {
      imgGrade = 'MEDIUM';
    }

    validatedImages.push({
      angle,
      detectedMimeType: detectedMime,
      cleanBase64: b64,
      buffer: buf,
      decodedBytes,
      sha256,
      width,
      height,
      exifOrientation,
      blurScore,
      brightnessProxy,
      technicalGrade: imgGrade,
      issues
    });
  }

  if (totalDecodedBytes > IMAGE_LIMITS.maxAggregateDecodedBytes) {
    hasInvalid = true;
    technicalIssues.push(
      `Aggregate decoded binary size (${(totalDecodedBytes / (1024 * 1024)).toFixed(2)} MB) exceeds 11.0 MB safety cap.`
    );
  }

  const providedAngles = new Set(validatedImages.map(i => i.angle));
  const missingAngles: Array<'upper' | 'canopy' | 'underside'> = [];
  if (requirePrimaryAngles) {
    for (const reqAngle of ['upper', 'canopy', 'underside'] as const) {
      if (!providedAngles.has(reqAngle)) {
        missingAngles.push(reqAngle);
      }
    }
    if (missingAngles.length > 0 && validatedImages.length > 0) {
      hasMedium = true;
      technicalIssues.push(`Partial angle capture: missing ${missingAngles.join(', ')}. Whole-plant/underside accuracy may be limited.`);
    }
  }

  let overallTechnicalGrade: TechnicalQualityGrade = 'HIGH';
  if (hasInvalid || validatedImages.length === 0) {
    overallTechnicalGrade = 'INVALID';
  } else if (hasLow) {
    overallTechnicalGrade = 'LOW';
  } else if (hasMedium) {
    overallTechnicalGrade = 'MEDIUM';
  }

  const qualityScore =
    overallTechnicalGrade === 'HIGH'
      ? 0.94
      : overallTechnicalGrade === 'MEDIUM'
        ? 0.74
        : overallTechnicalGrade === 'LOW'
          ? 0.38
          : 0.0;

  return {
    overallTechnicalGrade,
    valid: overallTechnicalGrade !== 'INVALID',
    validForAiInference: overallTechnicalGrade === 'HIGH' || overallTechnicalGrade === 'MEDIUM',
    totalDecodedBytes,
    validatedImages,
    missingAngles,
    duplicateAnglesDetected,
    technicalIssues,
    qualityScore,
    latencyMs: Date.now() - start
  };
}
