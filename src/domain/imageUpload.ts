export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_IMAGE_DATA_URL_LENGTH = 150_000;

export type RasterImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type ImageUploadResult =
  | { ok: true; dataUrl: string }
  | { ok: false; errorCode: 'too_large' | 'invalid_type' | 'decode_failed' };

const ALLOWED_RASTER_MIMES = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);
const VALID_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const OUTPUT_SIZE = 256;
const ENCODE_QUALITY = 0.82;

export function isValidProductImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_PRODUCT_IMAGE_DATA_URL_LENGTH &&
    VALID_IMAGE_DATA_URL_RE.test(value)
  );
}

export function detectRasterMimeFromBytes(bytes: Uint8Array): RasterImageMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) {
    return 'image/png';
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

interface DecodedRaster {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeRasterBlob(blob: Blob): Promise<DecodedRaster> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          bitmap.close();
        }
      };
    } catch {
      // Fall through to HTMLImageElement decoding if createImageBitmap fails
    }
  }

  if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Image decoder unavailable');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode error'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => {
        // Object URL is revoked in finally below once loaded
      }
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    return new Uint8Array(buffer);
  }

  if (typeof FileReader !== 'undefined') {
    return new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(new Uint8Array(reader.result));
        } else {
          reject(new Error('Failed to read file bytes'));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
      reader.readAsArrayBuffer(file);
    });
  }

  throw new Error('File reading unavailable');
}

export async function processProductImageFile(file: File): Promise<ImageUploadResult> {
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return { ok: false, errorCode: 'too_large' };
  }

  if (file.type && !ALLOWED_RASTER_MIMES.has(file.type)) {
    return { ok: false, errorCode: 'invalid_type' };
  }

  let bytes: Uint8Array;
  try {
    bytes = await readFileBytes(file);
  } catch {
    return { ok: false, errorCode: 'decode_failed' };
  }

  if (bytes.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
    return { ok: false, errorCode: 'too_large' };
  }

  const detectedMime = detectRasterMimeFromBytes(bytes);
  if (!detectedMime) {
    return { ok: false, errorCode: 'invalid_type' };
  }

  if (typeof document === 'undefined') {
    return { ok: false, errorCode: 'decode_failed' };
  }

  let decoded: DecodedRaster | null = null;
  try {
    const normalizedBytes = new Uint8Array(bytes.byteLength);
    normalizedBytes.set(bytes);
    const verifiedBlob = new Blob([normalizedBytes.buffer], { type: detectedMime });
    decoded = await decodeRasterBlob(verifiedBlob);

    if (decoded.width <= 0 || decoded.height <= 0) {
      return { ok: false, errorCode: 'decode_failed' };
    }

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, errorCode: 'decode_failed' };
    }

    const side = Math.min(decoded.width, decoded.height);
    const sx = Math.floor((decoded.width - side) / 2);
    const sy = Math.floor((decoded.height - side) / 2);
    ctx.drawImage(decoded.source, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    let dataUrl = canvas.toDataURL('image/webp', ENCODE_QUALITY);
    if (!dataUrl.startsWith('data:image/webp;base64,')) {
      dataUrl = canvas.toDataURL('image/jpeg', ENCODE_QUALITY);
    }

    if (!isValidProductImageDataUrl(dataUrl)) {
      return { ok: false, errorCode: 'decode_failed' };
    }

    return { ok: true, dataUrl };
  } catch {
    return { ok: false, errorCode: 'decode_failed' };
  } finally {
    decoded?.cleanup();
  }
}
