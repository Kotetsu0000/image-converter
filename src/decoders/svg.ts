import { AppError, toAppError } from '../core/errors'
import type { RasterImage, VectorImage } from '../core/types'

export async function decodeSvg(file: File): Promise<VectorImage> {
  try {
    const rawText = await file.text()
    const svgText = sanitizeSvg(rawText)
    const parsedDimensions = parseSvgDimensions(svgText)
    const measuredDimensions = await measureSvg(svgText)

    return {
      kind: 'vector',
      format: 'svg',
      svgText,
      width: parsedDimensions.width ?? measuredDimensions.width,
      height: parsedDimensions.height ?? measuredDimensions.height,
    }
  } catch (error) {
    throw toAppError(error, 'SVG を読み込めませんでした', 'decode')
  }
}

export async function rasterizeSvg(vector: VectorImage): Promise<RasterImage> {
  const blob = new Blob([vector.svgText], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)

  try {
    const image = await loadImage(url)
    const width = image.naturalWidth || vector.width
    const height = image.naturalHeight || vector.height

    if (!width || !height) {
      throw new AppError(
        'SVG のサイズを取得できませんでした',
        'decode',
        'Unable to resolve SVG size',
      )
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    })

    if (!context) {
      throw new AppError(
        'SVG を描画できませんでした',
        'decode',
        '2D context is unavailable',
      )
    }

    context.drawImage(image, 0, 0, width, height)
    const data = context.getImageData(0, 0, width, height)

    return {
      kind: 'raster',
      width,
      height,
      hasAlpha: true,
      data,
    }
  } catch (error) {
    throw toAppError(error, 'SVG を描画できませんでした', 'decode')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function sanitizeSvg(svgText: string): string {
  const parser = new DOMParser()
  const doc = parser.parseFromString(svgText, 'image/svg+xml')
  const parseError = doc.querySelector('parsererror')

  if (parseError) {
    throw new AppError(
      'SVG を読み込めませんでした',
      'detect',
      'Invalid SVG document',
    )
  }

  doc
    .querySelectorAll('script, foreignObject, iframe, object, embed')
    .forEach((element) => element.remove())

  doc.querySelectorAll('*').forEach((element) => {
    for (const attr of [...element.attributes]) {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim()

      if (name.startsWith('on')) {
        element.removeAttribute(attr.name)
        continue
      }

      if (name === 'href' || name === 'xlink:href') {
        if (!value.startsWith('#') && !value.startsWith('data:')) {
          element.removeAttribute(attr.name)
        }
      }

      if (name === 'style' && /@import|url\(\s*https?:/i.test(value)) {
        element.removeAttribute(attr.name)
      }
    }
  })

  return new XMLSerializer().serializeToString(doc)
}

function parseSvgDimensions(svgText: string): {
  width?: number
  height?: number
} {
  const parser = new DOMParser()
  const doc = parser.parseFromString(svgText, 'image/svg+xml')
  const root = doc.documentElement

  const width = parseDimension(root.getAttribute('width'))
  const height = parseDimension(root.getAttribute('height'))

  if (width && height) {
    return { width, height }
  }

  const viewBox = root.getAttribute('viewBox')
  if (!viewBox) {
    return { width, height }
  }

  const parts = viewBox
    .split(/[\s,]+/)
    .map((value) => Number.parseFloat(value))
    .filter((value) => Number.isFinite(value))

  if (parts.length === 4) {
    return {
      width: width ?? parts[2],
      height: height ?? parts[3],
    }
  }

  return { width, height }
}

function parseDimension(value: string | null): number | undefined {
  if (!value) {
    return undefined
  }

  const match = value.match(/^([0-9]+(?:\.[0-9]+)?)/)
  if (!match) {
    return undefined
  }

  const parsed = Number.parseFloat(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

async function measureSvg(svgText: string): Promise<{
  width: number
  height: number
}> {
  const blob = new Blob([svgText], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)

  try {
    const image = await loadImage(url)
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Failed to load image'))
    image.src = url
  })
}
