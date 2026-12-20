import { describe, expect, it } from 'vitest';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_DATA_URL_LENGTH,
  detectRasterMimeFromBytes,
  isValidProductImageDataUrl,
  processProductImageFile
} from '../imageUpload';

function makeFile(bytes: Uint8Array, name: string, type: string): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], name, { type });
}

describe('product image upload validation & magic-byte detection', () => {
  it('detects valid JPEG, PNG, and WebP magic bytes', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00, // chunk size
      0x57, 0x45, 0x42, 0x50, // WEBP
      0x56, 0x50, 0x38, 0x20
    ]);

    expect(detectRasterMimeFromBytes(jpeg)).toBe('image/jpeg');
    expect(detectRasterMimeFromBytes(png)).toBe('image/png');
    expect(detectRasterMimeFromBytes(webp)).toBe('image/webp');
  });

  it('rejects SVG, plain text, WAV/RIFF non-WebP, and truncated byte headers', () => {
    const enc = new TextEncoder();
    expect(detectRasterMimeFromBytes(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectRasterMimeFromBytes(enc.encode('hello world plain text'))).toBeNull();
    expect(detectRasterMimeFromBytes(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectRasterMimeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    // RIFF....WAVE is not WebP
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);
    expect(detectRasterMimeFromBytes(wav)).toBeNull();
  });

  it('validates raster data URLs and strictly rejects SVG, non-base64, and oversized strings', () => {
    expect(isValidProductImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(isValidProductImageDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isValidProductImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(true);

    // Explicitly forbidden types and payloads
    expect(isValidProductImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(false);
    expect(isValidProductImageDataUrl('data:image/gif;base64,R0lGODlhAQABAIAAAP///wAA')).toBe(false);
    expect(isValidProductImageDataUrl('javascript:alert(1)')).toBe(false);
    expect(isValidProductImageDataUrl('https://example.com/photo.png')).toBe(false);
    expect(isValidProductImageDataUrl('data:image/png;base64,')).toBe(false);
    expect(isValidProductImageDataUrl('data:image/png;base64,abc<script>')).toBe(false);
    expect(isValidProductImageDataUrl(null)).toBe(false);
    expect(isValidProductImageDataUrl(undefined)).toBe(false);
    expect(isValidProductImageDataUrl(123)).toBe(false);

    const oversized = `data:image/webp;base64,${'A'.repeat(MAX_PRODUCT_IMAGE_DATA_URL_LENGTH)}`;
    expect(isValidProductImageDataUrl(oversized)).toBe(false);
  });

  it('rejects oversized files, SVG files, spoofed MIME types, and plain text in processProductImageFile', async () => {
    const enc = new TextEncoder();

    // Oversized file (> 5 MB)
    const oversizedBytes = new Uint8Array(MAX_PRODUCT_IMAGE_BYTES + 1);
    oversizedBytes[0] = 0xff;
    oversizedBytes[1] = 0xd8;
    oversizedBytes[2] = 0xff;
    const oversizedFile = makeFile(oversizedBytes, 'huge.jpg', 'image/jpeg');
    expect(await processProductImageFile(oversizedFile)).toEqual({ ok: false, errorCode: 'too_large' });

    // SVG file with SVG MIME type
    const svgBytes = enc.encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const svgFile = makeFile(svgBytes, 'icon.svg', 'image/svg+xml');
    expect(await processProductImageFile(svgFile)).toEqual({ ok: false, errorCode: 'invalid_type' });

    // SVG payload disguised with image/png MIME type (magic-byte check must catch it)
    const spoofedSvgFile = makeFile(svgBytes, 'fake.png', 'image/png');
    expect(await processProductImageFile(spoofedSvgFile)).toEqual({ ok: false, errorCode: 'invalid_type' });

    // Plain text with empty MIME type
    const textFile = makeFile(enc.encode('not an image at all'), 'notes.txt', '');
    expect(await processProductImageFile(textFile)).toEqual({ ok: false, errorCode: 'invalid_type' });
  });
});
