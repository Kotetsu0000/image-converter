import type { OutputFormat } from './types'

export async function readBlobAsArrayBuffer(
  blob: Blob,
  byteLength?: number,
): Promise<ArrayBuffer> {
  const target = typeof byteLength === 'number' ? blob.slice(0, byteLength) : blob
  return target.arrayBuffer()
}

export async function readBlobAsText(
  blob: Blob,
  byteLength?: number,
): Promise<string> {
  const buffer = await readBlobAsArrayBuffer(blob, byteLength)
  return new TextDecoder('utf-8', { fatal: false }).decode(buffer)
}

export function getExtension(fileName: string): string | undefined {
  const segments = fileName.split('.')
  if (segments.length < 2) {
    return undefined
  }

  return segments.at(-1)?.toLowerCase()
}

export function formatBytes(size: number): string {
  if (size < 1024) {
    return `${size} B`
  }

  const units = ['KB', 'MB', 'GB']
  let value = size / 1024
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }

  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function createRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function formatLabel(value: string): string {
  return value.toUpperCase()
}

export function outputFormatToMime(format: OutputFormat): string {
  switch (format) {
    case 'jpeg':
      return 'image/jpeg'
    case 'png':
      return 'image/png'
    case 'webp':
      return 'image/webp'
    case 'gif':
      return 'image/gif'
    case 'avif':
      return 'image/avif'
  }
}

export function fileNameToBaseName(fileName: string): string {
  const segments = fileName.split('.')
  return segments.length > 1 ? segments.slice(0, -1).join('.') : fileName
}
