import { AppError } from '../core/errors'
import { clamp, outputFormatToMime } from '../core/utils'
import type { ConversionOptions, OutputFormat } from '../core/types'

export async function encodeRasterImage(
  imageData: ImageData,
  options: ConversionOptions,
): Promise<Blob> {
  const { width, height } = imageData
  const sourceCanvas = new OffscreenCanvas(width, height)
  const sourceContext = sourceCanvas.getContext('2d')

  if (!sourceContext) {
    throw new AppError(
      '画像の書き出しに失敗しました',
      'encode',
      'OffscreenCanvas 2D context is unavailable',
    )
  }

  sourceContext.putImageData(imageData, 0, 0)

  const outputCanvas = new OffscreenCanvas(width, height)
  const outputContext = outputCanvas.getContext('2d')

  if (!outputContext) {
    throw new AppError(
      '画像の書き出しに失敗しました',
      'encode',
      'OffscreenCanvas 2D context is unavailable',
    )
  }

  if (options.format === 'jpeg') {
    outputContext.fillStyle = options.backgroundColor
    outputContext.fillRect(0, 0, width, height)
  }

  outputContext.drawImage(sourceCanvas, 0, 0)

  const blob = await outputCanvas.convertToBlob({
    type: outputFormatToMime(options.format),
    quality: needsQuality(options.format)
      ? clamp(options.quality, 0, 1)
      : undefined,
  })

  if (!blob.size) {
    throw new AppError(
      '画像の書き出しに失敗しました',
      'encode',
      'Encoded blob is empty',
      { format: options.format },
    )
  }

  return blob
}

function needsQuality(format: OutputFormat): boolean {
  return format === 'jpeg' || format === 'webp'
}
