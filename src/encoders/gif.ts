import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { AppError } from '../core/errors'
import type { ConversionOptions } from '../core/types'

export async function encodeGif(
  imageData: ImageData,
  options: ConversionOptions,
): Promise<Blob> {
  void options

  const palette = quantize(imageData.data, 256)
  const index = applyPalette(imageData.data, palette)
  const gif = GIFEncoder()

  gif.writeFrame(index, imageData.width, imageData.height, {
    palette,
  })
  gif.finish()

  const bytes = gif.bytes()
  if (!bytes.byteLength) {
    throw new AppError(
      'GIF の書き出しに失敗しました',
      'encode',
      'Encoded GIF is empty',
    )
  }

  const stableBytes = new Uint8Array(bytes.byteLength)
  stableBytes.set(bytes)

  return new Blob([stableBytes], { type: 'image/gif' })
}
