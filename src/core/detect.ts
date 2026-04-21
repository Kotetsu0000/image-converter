import { getExtension, readBlobAsArrayBuffer, readBlobAsText } from './utils'
import type { DetectedFormat, DetectionResult } from './types'

const HEADER_BYTES = 64 * 1024
const TEXT_SNIFF_BYTES = 8 * 1024

const mimeMap: Record<string, DetectedFormat> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
}

const extensionMap: Record<string, DetectedFormat> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
  svg: 'svg',
  bmp: 'bmp',
  tif: 'tiff',
  tiff: 'tiff',
  avif: 'avif',
  heic: 'heic',
  heif: 'heif',
}

const heicBrands = new Set(['heic', 'heix', 'hevc', 'hevx'])
const heifBrands = new Set(['mif1', 'msf1'])
const avifBrands = new Set(['avif', 'avis'])

export async function detectImageFormat(file: File): Promise<DetectionResult> {
  const header = await readBlobAsArrayBuffer(file, HEADER_BYTES)
  const bytes = new Uint8Array(header)
  const extension = getExtension(file.name)
  const mime = file.type || undefined

  const signature = detectBySignature(bytes)
  if (signature !== 'unknown') {
    return {
      format: signature,
      source: 'signature',
      mime,
      extension,
      isAnimated: signature === 'gif' ? detectGifAnimation(bytes) : undefined,
      fileName: file.name,
      fileSize: file.size,
    }
  }

  if (mime && mimeMap[mime]) {
    return {
      format: mimeMap[mime],
      source: 'mime',
      mime,
      extension,
      fileName: file.name,
      fileSize: file.size,
    }
  }

  if (extension && extensionMap[extension]) {
    return {
      format: extensionMap[extension],
      source: 'extension',
      mime,
      extension,
      fileName: file.name,
      fileSize: file.size,
    }
  }

  const maybeSvg = await detectSvgByText(file)
  if (maybeSvg) {
    return {
      format: 'svg',
      source: 'text-sniff',
      mime,
      extension,
      fileName: file.name,
      fileSize: file.size,
    }
  }

  return {
    format: 'unknown',
    source: 'fallback',
    mime,
    extension,
    fileName: file.name,
    fileSize: file.size,
  }
}

function detectBySignature(bytes: Uint8Array): DetectedFormat {
  if (matches(bytes, [0xff, 0xd8, 0xff])) {
    return 'jpeg'
  }

  if (matches(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'png'
  }

  if (
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === 'RIFF' &&
    ascii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'webp'
  }

  const gifSignature = ascii(bytes, 0, 6)
  if (gifSignature === 'GIF87a' || gifSignature === 'GIF89a') {
    return 'gif'
  }

  if (ascii(bytes, 0, 2) === 'BM') {
    return 'bmp'
  }

  if (
    matches(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    matches(bytes, [0x4d, 0x4d, 0x00, 0x2a]) ||
    matches(bytes, [0x49, 0x49, 0x2b, 0x00]) ||
    matches(bytes, [0x4d, 0x4d, 0x00, 0x2b])
  ) {
    return 'tiff'
  }

  const isoFormat = detectIsoBmff(bytes)
  if (isoFormat !== 'unknown') {
    return isoFormat
  }

  return 'unknown'
}

function detectIsoBmff(bytes: Uint8Array): DetectedFormat {
  if (bytes.length < 16 || ascii(bytes, 4, 4) !== 'ftyp') {
    return 'unknown'
  }

  const brands: string[] = []
  for (let offset = 8; offset + 4 <= Math.min(bytes.length, 48); offset += 4) {
    brands.push(ascii(bytes, offset, 4))
  }

  if (brands.some((brand) => avifBrands.has(brand))) {
    return 'avif'
  }

  if (brands.some((brand) => heicBrands.has(brand))) {
    return 'heic'
  }

  if (brands.some((brand) => heifBrands.has(brand))) {
    return 'heif'
  }

  return 'unknown'
}

async function detectSvgByText(file: File): Promise<boolean> {
  const text = await readBlobAsText(file, TEXT_SNIFF_BYTES)
  const normalized = text
    .replace(/^\uFEFF/, '')
    .replace(/^\s*<\?xml[\s\S]*?\?>/i, '')
    .trimStart()

  return /^<svg[\s>]/i.test(normalized)
}

function detectGifAnimation(bytes: Uint8Array): boolean {
  if (bytes.length < 13) {
    return false
  }

  let offset = 13
  const packed = bytes[10]
  if ((packed & 0x80) !== 0) {
    offset += 3 * (2 ** ((packed & 0x07) + 1))
  }

  let frames = 0
  while (offset < bytes.length) {
    const blockId = bytes[offset]
    if (blockId === 0x3b) {
      break
    }

    if (blockId === 0x2c) {
      frames += 1
      offset += 10
      if (offset >= bytes.length) {
        break
      }
      const localPacked = bytes[offset - 1]
      if ((localPacked & 0x80) !== 0) {
        offset += 3 * (2 ** ((localPacked & 0x07) + 1))
      }
      offset = skipSubBlocks(bytes, offset)
      if (frames > 1) {
        return true
      }
      continue
    }

    if (blockId === 0x21) {
      offset += 2
      offset = skipSubBlocks(bytes, offset)
      continue
    }

    break
  }

  return false
}

function skipSubBlocks(bytes: Uint8Array, start: number): number {
  let offset = start
  while (offset < bytes.length) {
    const size = bytes[offset]
    offset += 1
    if (size === 0) {
      return offset
    }
    offset += size
  }
  return offset
}

function matches(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value)
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length))
}
