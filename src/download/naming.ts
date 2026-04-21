import { fileNameToBaseName } from '../core/utils'
import type { OutputFormat } from '../core/types'

const extensionMap: Record<OutputFormat, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
  avif: 'avif',
}

export function buildOutputFileName(
  originalFileName: string,
  format: OutputFormat,
): string {
  return `${fileNameToBaseName(originalFileName)}.${extensionMap[format]}`
}
