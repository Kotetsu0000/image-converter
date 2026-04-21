import { AppError, toAppError } from '../core/errors'
import type { RasterImage } from '../core/types'

export async function decodeNativeRaster(file: Blob): Promise<RasterImage> {
  try {
    const bitmap = await createImageBitmap(file)

    try {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height

      const context = canvas.getContext('2d', {
        willReadFrequently: true,
      })

      if (!context) {
        throw new AppError(
          'この画像は読み込めませんでした',
          'decode',
          '2D context is unavailable',
        )
      }

      context.drawImage(bitmap, 0, 0)
      const data = context.getImageData(0, 0, canvas.width, canvas.height)

      return {
        kind: 'raster',
        width: canvas.width,
        height: canvas.height,
        hasAlpha: hasAlphaChannel(data),
        data,
      }
    } finally {
      bitmap.close()
    }
  } catch (error) {
    throw toAppError(error, 'この画像は読み込めませんでした', 'decode')
  }
}

function hasAlphaChannel(imageData: ImageData): boolean {
  const bytes = imageData.data
  for (let index = 3; index < bytes.length; index += 4) {
    if (bytes[index] < 255) {
      return true
    }
  }
  return false
}
