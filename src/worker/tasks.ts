/// <reference lib="webworker" />

import { AppError, toAppError } from '../core/errors'
import type {
  BatchConversionOptions,
  ConversionArtifact,
  ConversionFailure,
  ConversionOptions,
  DecodedImage,
  RasterImage,
} from '../core/types'
import { encodeRasterImage } from '../encoders/native'
import { encodeGif } from '../encoders/gif'
import { parseGIF, decompressFrames } from 'gifuct-js'
import * as UTIF from 'utif'
import libheif from 'libheif-js/wasm-bundle'

export interface SingleConvertRequest {
  kind: 'single-convert'
  requestId: string
  payload: {
    imageData: ImageData
    options: ConversionOptions
  }
}

export interface BatchConvertRequest {
  kind: 'batch-convert'
  requestId: string
  payload: {
    imageData: ImageData
    options: BatchConversionOptions
  }
}

export interface DecodeGifRequest {
  kind: 'decode-gif'
  requestId: string
  payload: {
    buffer: ArrayBuffer
    isAnimatedHint: boolean
  }
}

export interface DecodeTiffRequest {
  kind: 'decode-tiff'
  requestId: string
  payload: {
    buffer: ArrayBuffer
  }
}

export interface DecodeHeifRequest {
  kind: 'decode-heif'
  requestId: string
  payload: {
    buffer: ArrayBuffer
  }
}

export type WorkerRequest =
  | SingleConvertRequest
  | BatchConvertRequest
  | DecodeGifRequest
  | DecodeTiffRequest
  | DecodeHeifRequest

export interface WorkerProgressMessage {
  kind: 'progress'
  requestId: string
  payload: {
    message: string
    progress: number
  }
}

export interface WorkerSingleResultMessage {
  kind: 'single-result'
  requestId: string
  payload: {
    artifact: ConversionArtifact
  }
}

export interface WorkerBatchResultMessage {
  kind: 'batch-result'
  requestId: string
  payload: {
    artifacts: ConversionArtifact[]
    failures: ConversionFailure[]
  }
}

export interface WorkerErrorMessage {
  kind: 'error'
  requestId: string
  payload: {
    userMessage: string
    stage: string
  }
}

export interface WorkerDecodeResultMessage {
  kind: 'decode-result'
  requestId: string
  payload: {
    decoded: DecodedImage
  }
}

export type WorkerResponse =
  | WorkerProgressMessage
  | WorkerSingleResultMessage
  | WorkerBatchResultMessage
  | WorkerErrorMessage
  | WorkerDecodeResultMessage

export async function handleWorkerRequest(
  request: WorkerRequest,
  notify: (message: WorkerProgressMessage) => void,
): Promise<
  WorkerSingleResultMessage | WorkerBatchResultMessage | WorkerDecodeResultMessage
> {
  if (request.kind === 'decode-gif') {
    notify(progress(request.requestId, 'GIF を解析しています', 20))
    const decoded = await decodeGifBuffer(request.payload.buffer, request.payload.isAnimatedHint)
    notify(progress(request.requestId, 'GIF の解析が完了しました', 100))

    return {
      kind: 'decode-result',
      requestId: request.requestId,
      payload: { decoded },
    }
  }

  if (request.kind === 'decode-tiff') {
    notify(progress(request.requestId, 'TIFF を解析しています', 20))
    const decoded = await decodeTiffBuffer(request.payload.buffer)
    notify(progress(request.requestId, 'TIFF の解析が完了しました', 100))

    return {
      kind: 'decode-result',
      requestId: request.requestId,
      payload: { decoded },
    }
  }

  if (request.kind === 'decode-heif') {
    notify(progress(request.requestId, 'HEIF / HEIC を解析しています', 20))
    const decoded = await decodeHeifBuffer(request.payload.buffer)
    notify(progress(request.requestId, 'HEIF / HEIC の解析が完了しました', 100))

    return {
      kind: 'decode-result',
      requestId: request.requestId,
      payload: { decoded },
    }
  }

  if (request.kind === 'single-convert') {
    notify(progress(request.requestId, 'エンコードを開始しました', 10))
    const artifact = await runSingle(request.payload.imageData, request.payload.options)
    notify(progress(request.requestId, 'エンコードが完了しました', 100))

    return {
      kind: 'single-result',
      requestId: request.requestId,
      payload: { artifact },
    }
  }

  notify(progress(request.requestId, '一括変換を開始しました', 5))
  const result = await runBatch(
    request.payload.imageData,
    request.payload.options,
    (done, total) => {
      const percent = Math.round((done / total) * 100)
      notify(progress(request.requestId, `一括変換中 ${done}/${total}`, percent))
    },
  )
  notify(progress(request.requestId, '一括変換が完了しました', 100))

  return {
    kind: 'batch-result',
    requestId: request.requestId,
    payload: result,
  }
}

async function runSingle(
  imageData: ImageData,
  options: ConversionOptions,
): Promise<ConversionArtifact> {
  const blob =
    options.format === 'gif'
      ? await encodeGif(imageData, options)
      : await encodeRasterImage(imageData, options)
  return {
    format: options.format,
    blob,
  }
}

async function runBatch(
  imageData: ImageData,
  options: BatchConversionOptions,
  onProgress: (done: number, total: number) => void,
): Promise<{
  artifacts: ConversionArtifact[]
  failures: ConversionFailure[]
}> {
  const queue = [...options.formats]
  const artifacts: ConversionArtifact[] = []
  const failures: ConversionFailure[] = []
  const concurrency = Math.max(1, options.maxConcurrent)
  let completed = 0

  const worker = async (): Promise<void> => {
    for (;;) {
      const format = queue.shift()
      if (!format) {
        return
      }

      try {
        const blob =
          format === 'gif'
            ? await encodeGif(imageData, {
              format,
              quality: options.quality,
              backgroundColor: options.backgroundColor,
            })
            : await encodeRasterImage(imageData, {
              format,
              quality: options.quality,
              backgroundColor: options.backgroundColor,
            })

        artifacts.push({ format, blob })
      } catch (error) {
        const appError = toAppError(
          error,
          '一部の形式で変換に失敗しました',
          'encode',
          { format },
        )

        failures.push({
          format,
          userMessage: appError.userMessage,
        })
      } finally {
        completed += 1
        onProgress(completed, options.formats.length)
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))

  artifacts.sort(
    (left, right) =>
      options.formats.indexOf(left.format) - options.formats.indexOf(right.format),
  )
  failures.sort(
    (left, right) =>
      options.formats.indexOf(left.format) - options.formats.indexOf(right.format),
  )

  return {
    artifacts,
    failures,
  }
}

async function decodeGifBuffer(
  buffer: ArrayBuffer,
  isAnimatedHint: boolean,
): Promise<DecodedImage> {
  const gif = parseGIF(buffer)
  const frames = decompressFrames(gif, true)
  const width = gif.lsd.width
  const height = gif.lsd.height

  if (frames.length === 0) {
    throw new AppError(
      'GIF を読み込めませんでした',
      'decode',
      'GIF contains no frames',
    )
  }

  const composited = new Uint8ClampedArray(width * height * 4)
  const animationFrames = frames.map((frame) => {
    const previous =
      frame.disposalType === 3 ? composited.slice() : null

    drawPatch(composited, width, frame)
    const imageData = new ImageData(composited.slice(), width, height)
    const durationMs = Math.max(20, (frame.delay ?? 10) * 10)

    if (frame.disposalType === 2) {
      clearPatch(composited, width, frame)
    } else if (frame.disposalType === 3 && previous) {
      composited.set(previous)
    }

    return {
      imageData,
      durationMs,
    }
  })

  if (!isAnimatedHint || animationFrames.length === 1) {
    const firstFrame = animationFrames[0]
    return {
      kind: 'raster',
      width,
      height,
      hasAlpha: hasAlphaChannel(firstFrame.imageData),
      data: firstFrame.imageData,
    }
  }

  return {
    kind: 'animated',
    width,
    height,
    frames: animationFrames,
    loopCount: 0,
  }
}

async function decodeTiffBuffer(buffer: ArrayBuffer): Promise<RasterImage> {
  const ifds = UTIF.decode(buffer)
  const firstIfd = ifds[0]

  if (!firstIfd) {
    throw new AppError(
      'TIFF を読み込めませんでした',
      'decode',
      'TIFF contains no images',
    )
  }

  UTIF.decodeImage(buffer, firstIfd)
  const rgba = UTIF.toRGBA8(firstIfd)
  const width = Number(firstIfd.width ?? 0)
  const height = Number(firstIfd.height ?? 0)

  if (!width || !height) {
    throw new AppError(
      'TIFF を読み込めませんでした',
      'decode',
      'TIFF dimensions are invalid',
    )
  }

  const imageData = new ImageData(
    new Uint8ClampedArray(rgba),
    width,
    height,
  )

  return {
    kind: 'raster',
    width,
    height,
    hasAlpha: hasAlphaChannel(imageData),
    data: imageData,
  }
}

async function decodeHeifBuffer(buffer: ArrayBuffer): Promise<RasterImage> {
  const decoder = new libheif.HeifDecoder()
  const images = decoder.decode(buffer)
  const image = images[0]

  if (!image) {
    throw new AppError(
      'HEIC / HEIF を読み込めませんでした',
      'decode',
      'HEIF contains no images',
    )
  }

  const width = image.get_width()
  const height = image.get_height()
  const target = {
    data: new Uint8ClampedArray(width * height * 4),
    width,
    height,
  }

  const displayData = await new Promise<{
    data: Uint8ClampedArray
    width: number
    height: number
  }>((resolve, reject) => {
    image.display(target, (result) => {
      if (!result) {
        reject(
          new AppError(
            'HEIC / HEIF を読み込めませんでした',
            'decode',
            'HEIF display() returned no data',
          ),
        )
        return
      }
      resolve(result)
    })
  })

  const stableData = new Uint8ClampedArray(displayData.data.length)
  stableData.set(displayData.data)
  const imageData = new ImageData(stableData, width, height)

  return {
    kind: 'raster',
    width,
    height,
    hasAlpha: hasAlphaChannel(imageData),
    data: imageData,
  }
}

function drawPatch(
  canvasData: Uint8ClampedArray,
  canvasWidth: number,
  frame: {
    dims: { left: number; top: number; width: number; height: number }
    patch: Uint8ClampedArray
  },
): void {
  const { left, top, width, height } = frame.dims

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceIndex = (y * width + x) * 4
      const alpha = frame.patch[sourceIndex + 3]
      if (alpha === 0) {
        continue
      }

      const targetIndex =
        ((top + y) * canvasWidth + (left + x)) * 4

      canvasData[targetIndex] = frame.patch[sourceIndex]
      canvasData[targetIndex + 1] = frame.patch[sourceIndex + 1]
      canvasData[targetIndex + 2] = frame.patch[sourceIndex + 2]
      canvasData[targetIndex + 3] = alpha
    }
  }
}

function clearPatch(
  canvasData: Uint8ClampedArray,
  canvasWidth: number,
  frame: {
    dims: { left: number; top: number; width: number; height: number }
  },
): void {
  const { left, top, width, height } = frame.dims

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const targetIndex =
        ((top + y) * canvasWidth + (left + x)) * 4

      canvasData[targetIndex] = 0
      canvasData[targetIndex + 1] = 0
      canvasData[targetIndex + 2] = 0
      canvasData[targetIndex + 3] = 0
    }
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

function progress(
  requestId: string,
  message: string,
  progressValue: number,
): WorkerProgressMessage {
  return {
    kind: 'progress',
    requestId,
    payload: {
      message,
      progress: progressValue,
    },
  }
}

export function createWorkerErrorMessage(
  requestId: string,
  error: unknown,
): WorkerErrorMessage {
  const appError =
    error instanceof AppError
      ? error
      : toAppError(error, 'Worker の処理に失敗しました', 'worker')

  return {
    kind: 'error',
    requestId,
    payload: {
      userMessage: appError.userMessage,
      stage: appError.stage,
    },
  }
}
