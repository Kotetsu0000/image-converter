import '../styles/main.css'

import { createInitialState, type AppState, type ConversionTask } from './state'
import {
  renderFileMeta,
  renderShell,
  renderStatus,
  renderSupportMatrix,
  renderTasks,
  updateActionAvailability,
  type UiRefs,
} from './ui'
import { detectImageFormat } from '../core/detect'
import { AppError, logAppError, toAppError } from '../core/errors'
import { clamp, createRequestId, formatLabel } from '../core/utils'
import { buildDownloadLinks, revokeDownloadLinks } from '../download/links'
import { decodeGif } from '../decoders/gif'
import { decodeHeif } from '../decoders/heif'
import { decodeNativeRaster } from '../decoders/native'
import { decodeSvg, rasterizeSvg } from '../decoders/svg'
import { decodeTiff } from '../decoders/tiff'
import type {
  ConversionArtifact,
  DecodedImage,
  DetectionResult,
  FormatSupportItem,
  OutputFormat,
  RuntimeSupport,
} from '../core/types'
import type { SingleConvertRequest, WorkerResponse } from '../worker/tasks'

const AUTO_OUTPUT_FORMATS: OutputFormat[] = ['jpeg', 'png', 'webp', 'gif', 'avif']
const MAX_WORKER_COUNT = 3
const CONVERSION_TIMEOUT_MS = 30_000

export function bootstrapApp(): void {
  const root = document.querySelector<HTMLElement>('#app')
  if (!root) {
    throw new Error('Application root was not found')
  }

  const runtimeSupport = detectRuntimeSupport()
  const refs = renderShell(root, runtimeSupport)
  const state = createInitialState(runtimeSupport)
  const workerPool = createWorkerPool(getParallelWorkerCount())

  renderSupportMatrix(
    refs,
    createInputSupportItems(),
    createOutputSupportItems(runtimeSupport),
  )
  applyState(refs, state)

  refs.browseButton.addEventListener('click', () => refs.fileInput.click())
  refs.dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      refs.fileInput.click()
    }
  })

  refs.fileInput.addEventListener('change', async () => {
    const file = refs.fileInput.files?.[0]
    if (file) {
      await loadFile(file, refs, state, workerPool)
    }
  })

  refs.qualityInput.addEventListener('input', () => {
    refs.qualityValue.textContent = refs.qualityInput.value
  })

  refs.retryFailedButton.addEventListener('click', async () => {
    const retryFormats = getRetryableFormats(state.tasks)
    if (retryFormats.length > 0) {
      await runConversions(retryFormats, refs, state, workerPool)
    }
  })

  refs.resultList.addEventListener('click', async (event) => {
    const target = event.target as HTMLElement
    const button = target.closest<HTMLButtonElement>('button[data-action]')
    if (!button) {
      return
    }

    const format = button.dataset.format as OutputFormat | undefined
    if (!format) {
      return
    }

    if (button.dataset.action === 'download') {
      const task = state.tasks.find(
        (item) => item.format === format && item.status === 'success' && item.download,
      )
      if (task?.download) {
        triggerDownload(task.download.url, task.download.filename)
      }
      return
    }

    if (button.dataset.action === 'retry') {
      await runConversions([format], refs, state, workerPool)
    }
  })

  setupDropZone(refs, state, workerPool)
  window.addEventListener('beforeunload', () => {
    clearTasks(state)
    workerPool.terminate()
  })
}

async function loadFile(
  file: File,
  refs: UiRefs,
  state: AppState,
  workerPool: WorkerPool,
): Promise<void> {
  const jobId = createRequestId()
  state.activeJobId = jobId
  clearIssue(state)
  clearTasks(state)
  state.file = file
  state.detection = null
  state.decoded = null
  state.sourceImageData = null

  setStatus(state, {
    phase: 'loading',
    message: '入力画像を判定しています',
    progress: 5,
  })
  applyState(refs, state)

  try {
    const detection = await detectImageFormat(file)
    if (state.activeJobId !== jobId) {
      return
    }
    state.detection = detection

    setStatus(state, {
      phase: 'decoding',
      message: '画像を読み込んでいます',
      progress: 30,
    })
    applyState(refs, state)

    state.decoded = await decodeByFormat(file, detection)
    if (state.activeJobId !== jobId) {
      return
    }
    state.sourceImageData = await toImageData(state.decoded)
    if (state.activeJobId !== jobId) {
      return
    }

    const formats = getAvailableOutputFormats(state.runtimeSupport)
    state.tasks = formats.map((format) => ({
      format,
      status: 'queued',
    }))

    setStatus(state, {
      phase: 'ready',
      message: '自動変換を開始します',
      progress: 0,
    })
    applyState(refs, state)

    await runConversions(formats, refs, state, workerPool)
  } catch (error) {
    if (state.activeJobId !== jobId) {
      return
    }

    const appError = toAppError(
      error,
      'この画像は読み込めませんでした',
      'load',
      { detection: state.detection?.format },
    )

    logAppError(appError)
    state.decoded = null
    state.sourceImageData = null
    state.issue = {
      userMessage: appError.userMessage,
      stage: appError.stage,
    }
    setStatus(state, {
      phase: 'error',
      message: '読み込みに失敗しました',
      progress: null,
    })
    applyState(refs, state)
  }
}

async function decodeByFormat(
  file: File,
  detection: DetectionResult,
): Promise<DecodedImage> {
  switch (detection.format) {
    case 'jpeg':
    case 'png':
    case 'webp':
    case 'bmp':
      return decodeNativeRaster(file)
    case 'gif':
      return decodeGif(file, detection)
    case 'svg':
      return decodeSvg(file)
    case 'heic':
    case 'heif':
      return decodeHeif(file)
    case 'tiff':
      return decodeTiff(file)
    case 'avif':
      return decodeNativeRaster(file)
    default:
      throw new AppError(
        'この入力形式は現在未対応です',
        'detect',
        'Unsupported or unknown input format',
      )
  }
}

async function runConversions(
  formats: OutputFormat[],
  refs: UiRefs,
  state: AppState,
  workerPool: WorkerPool,
): Promise<void> {
  if (!state.file || !state.sourceImageData || formats.length === 0) {
    return
  }

  const runId = createRequestId()
  state.activeJobId = runId
  clearIssue(state)

  const progressMap = new Map<OutputFormat, number>()
  formats.forEach((format) => {
    progressMap.set(format, 0)
    prepareTask(state, format)
  })

  setStatus(state, {
    phase: 'converting',
    message: '自動変換を実行しています',
    progress: 0,
  })
  applyState(refs, state)

  await Promise.all(
    formats.map(async (format) => {
      try {
        const artifact = await workerPool.convert(
          createSingleConvertRequest(state.sourceImageData!, {
            format,
            quality: clamp(Number.parseFloat(refs.qualityInput.value), 0.1, 1),
            backgroundColor: refs.backgroundInput.value,
          }),
          ({ message, progress }) => {
            if (state.activeJobId !== runId) {
              return
            }

            progressMap.set(format, progress)
            setStatus(state, {
              phase: 'converting',
              message: `${formatLabel(format)}: ${message}`,
              progress: calculateAverageProgress(progressMap, formats),
            })
            applyState(refs, state)
          },
        )

        if (state.activeJobId !== runId) {
          return
        }

        progressMap.set(format, 100)
        setTaskSuccess(state, state.file!.name, artifact)
      } catch (error) {
        if (state.activeJobId !== runId) {
          return
        }

        progressMap.set(format, 100)
        const appError = toAppError(
          error,
          'この形式への変換に失敗しました',
          'encode',
          { format },
        )
        logAppError(appError)
        setTaskFailure(state, format, appError)
      } finally {
        if (state.activeJobId === runId) {
          updateAggregateStatus(state, progressMap, formats)
          applyState(refs, state)
        }
      }
    }),
  )
}

async function toImageData(decoded: DecodedImage): Promise<ImageData> {
  if (decoded.kind === 'raster') {
    return decoded.data
  }

  if (decoded.kind === 'vector') {
    const raster = await rasterizeSvg(decoded)
    return raster.data
  }

  const firstFrame = decoded.frames[0]
  if (!firstFrame) {
    throw new AppError(
      '画像データを取得できませんでした',
      'decode',
      'Animated image has no frames',
    )
  }

  return firstFrame.imageData
}

function applyState(refs: UiRefs, state: AppState): void {
  renderFileMeta(refs, state.file, state.detection, state.decoded)
  renderStatus(refs, state.status, state.issue)
  renderTasks(refs, state.tasks)
  updateActionAvailability(refs, getRetryableFormats(state.tasks).length > 0)
}

function updateAggregateStatus(
  state: AppState,
  progressMap: Map<OutputFormat, number>,
  formats: OutputFormat[],
): void {
  const processingCount = state.tasks.filter((task) => task.status === 'processing').length
  const retryableCount = getRetryableFormats(state.tasks).length
  const completedCount = formats.filter((format) => (progressMap.get(format) ?? 0) >= 100).length

  if (processingCount > 0) {
    setStatus(state, {
      phase: 'converting',
      message: `自動変換を実行しています (${completedCount}/${formats.length})`,
      progress: calculateAverageProgress(progressMap, formats),
    })
    return
  }

  if (retryableCount > 0) {
    setStatus(state, {
      phase: 'partial',
      message: '一部の形式で変換に失敗しました。再試行できます',
      progress: 100,
    })
    return
  }

  setStatus(state, {
    phase: 'done',
    message: 'すべての変換が完了しました',
    progress: 100,
  })
}

function setStatus(state: AppState, status: AppState['status']): void {
  state.status = status
}

function clearIssue(state: AppState): void {
  state.issue = null
}

function prepareTask(state: AppState, format: OutputFormat): void {
  updateTask(state, format, (task) => {
    if (task.download) {
      revokeDownloadLinks([task.download])
    }

    return {
      ...task,
      status: 'processing',
      download: undefined,
      errorMessage: undefined,
    }
  })
}

function setTaskSuccess(
  state: AppState,
  originalFileName: string,
  artifact: ConversionArtifact,
): void {
  const [download] = buildDownloadLinks(originalFileName, [artifact])

  updateTask(state, artifact.format, (task) => {
    if (task.download) {
      revokeDownloadLinks([task.download])
    }

    return {
      ...task,
      status: 'success',
      download,
      errorMessage: undefined,
    }
  })
}

function setTaskFailure(
  state: AppState,
  format: OutputFormat,
  error: AppError,
): void {
  updateTask(state, format, (task) => ({
    ...task,
    status: error.stage === 'timeout' ? 'timeout' : 'error',
    download: undefined,
    errorMessage: error.userMessage,
  }))
}

function updateTask(
  state: AppState,
  format: OutputFormat,
  update: (task: ConversionTask) => ConversionTask,
): void {
  const index = state.tasks.findIndex((task) => task.format === format)
  if (index >= 0) {
    state.tasks[index] = update(state.tasks[index])
    return
  }

  state.tasks.push(
    update({
      format,
      status: 'queued',
    }),
  )
}

function clearTasks(state: AppState): void {
  const downloads = state.tasks
    .map((task) => task.download)
    .filter((item): item is NonNullable<typeof item> => Boolean(item))

  revokeDownloadLinks(downloads)
  state.tasks = []
}

function getRetryableFormats(tasks: ConversionTask[]): OutputFormat[] {
  return tasks
    .filter((task) => task.status === 'error' || task.status === 'timeout')
    .map((task) => task.format)
}

function calculateAverageProgress(
  progressMap: Map<OutputFormat, number>,
  formats: OutputFormat[],
): number {
  const total = formats.reduce((sum, format) => sum + (progressMap.get(format) ?? 0), 0)
  return Math.round(total / formats.length)
}

function getAvailableOutputFormats(runtimeSupport: RuntimeSupport): OutputFormat[] {
  return AUTO_OUTPUT_FORMATS.filter(
    (format) =>
      (format !== 'webp' || runtimeSupport.webpEncode) &&
      (format !== 'avif' || runtimeSupport.avifEncode),
  )
}

function createInputSupportItems(): FormatSupportItem[] {
  return [
    { format: 'JPEG', status: 'supported', note: 'ブラウザ標準デコーダで読み込みます' },
    { format: 'PNG', status: 'supported', note: 'ブラウザ標準デコーダで読み込みます' },
    { format: 'WebP', status: 'supported', note: 'ブラウザ標準デコーダで読み込みます' },
    { format: 'SVG', status: 'supported', note: 'サニタイズ後に必要に応じてラスタライズします' },
    { format: 'GIF', status: 'supported', note: 'Worker でフレーム展開に対応します' },
    { format: 'HEIC / HEIF', status: 'supported', note: 'Wasm デコーダで読み込みます' },
    { format: 'TIFF', status: 'supported', note: 'Worker で RGBA 展開します' },
    { format: 'BMP', status: 'supported', note: 'ブラウザ標準デコーダで読み込みます' },
    { format: 'AVIF', status: 'partial', note: '入力対応はブラウザ実装に依存します' },
  ]
}

function createOutputSupportItems(
  runtimeSupport: RuntimeSupport,
): FormatSupportItem[] {
  return [
    { format: 'JPEG', status: 'supported', note: '背景色の指定に対応しています' },
    { format: 'PNG', status: 'supported', note: '透過情報を保持できます' },
    {
      format: 'WebP',
      status: runtimeSupport.webpEncode ? 'supported' : 'partial',
      note: runtimeSupport.webpEncode
        ? 'ブラウザ標準エンコーダを利用できます'
        : 'このブラウザでは出力に対応していません',
    },
    { format: 'GIF', status: 'supported', note: '単一フレーム GIF 出力に対応します' },
    {
      format: 'AVIF',
      status: runtimeSupport.avifEncode ? 'supported' : 'partial',
      note: runtimeSupport.avifEncode
        ? 'ブラウザ標準エンコーダを利用できます'
        : 'このブラウザでは出力に対応していません',
    },
  ]
}

function detectRuntimeSupport(): RuntimeSupport {
  const canvas = document.createElement('canvas')
  const webpEncode = canvas.toDataURL('image/webp').startsWith('data:image/webp')
  const avifEncode = canvas.toDataURL('image/avif').startsWith('data:image/avif')

  return { webpEncode, avifEncode }
}

function getParallelWorkerCount(): number {
  const hardware = navigator.hardwareConcurrency ?? 4
  return Math.min(MAX_WORKER_COUNT, Math.max(1, Math.floor(hardware / 2)))
}

function setupDropZone(
  refs: UiRefs,
  state: AppState,
  workerPool: WorkerPool,
): void {
  const activate = () => refs.dropZone.classList.add('dragging')
  const deactivate = () => refs.dropZone.classList.remove('dragging')

  refs.dropZone.addEventListener('dragenter', (event) => {
    event.preventDefault()
    activate()
  })

  refs.dropZone.addEventListener('dragover', (event) => {
    event.preventDefault()
    activate()
  })

  refs.dropZone.addEventListener('dragleave', (event) => {
    event.preventDefault()
    if (event.currentTarget === refs.dropZone) {
      deactivate()
    }
  })

  refs.dropZone.addEventListener('drop', async (event) => {
    event.preventDefault()
    deactivate()
    const file = event.dataTransfer?.files?.[0]
    if (file) {
      await loadFile(file, refs, state, workerPool)
    }
  })
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  link.click()
}

function createSingleConvertRequest(
  imageData: ImageData,
  options: {
    format: OutputFormat
    quality: number
    backgroundColor: string
  },
): SingleConvertRequest {
  return {
    kind: 'single-convert',
    requestId: createRequestId(),
    payload: {
      imageData,
      options,
    },
  }
}

type ProgressHandler = (update: { message: string; progress: number }) => void

interface WorkerClient {
  run(
    request: SingleConvertRequest,
    onProgress?: ProgressHandler,
  ): Promise<ConversionArtifact>
  terminate(): void
}

interface WorkerPool {
  convert(
    request: SingleConvertRequest,
    onProgress?: ProgressHandler,
  ): Promise<ConversionArtifact>
  terminate(): void
}

function createWorkerPool(size: number): WorkerPool {
  const clients = Array.from({ length: size }, () => createSingleWorkerClient())
  const idleClients = [...clients]
  const queue: Array<{
    request: SingleConvertRequest
    onProgress?: ProgressHandler
    resolve: (artifact: ConversionArtifact) => void
    reject: (reason?: unknown) => void
  }> = []
  let closed = false

  const schedule = (): void => {
    while (queue.length > 0 && idleClients.length > 0 && !closed) {
      const client = idleClients.shift()
      const job = queue.shift()

      if (!client || !job) {
        return
      }

      client
        .run(job.request, job.onProgress)
        .then(job.resolve, job.reject)
        .finally(() => {
          idleClients.push(client)
          schedule()
        })
    }
  }

  return {
    convert(request, onProgress) {
      if (closed) {
        return Promise.reject(
          new AppError(
            '変換ワーカーを利用できません',
            'worker',
            'Worker pool is already terminated',
          ),
        )
      }

      return new Promise<ConversionArtifact>((resolve, reject) => {
        queue.push({
          request,
          onProgress,
          resolve,
          reject,
        })
        schedule()
      })
    },
    terminate() {
      closed = true
      queue.splice(0).forEach((job) => {
        job.reject(
          new AppError(
            '変換ワーカーを利用できません',
            'worker',
            'Worker pool terminated while jobs were pending',
          ),
        )
      })
      clients.forEach((client) => client.terminate())
    },
  }
}

function createSingleWorkerClient(): WorkerClient {
  let worker = spawnWorker()

  const recreateWorker = (): void => {
    worker.terminate()
    worker = spawnWorker()
  }

  return {
    run(request, onProgress) {
      return new Promise<ConversionArtifact>((resolve, reject) => {
        const timeoutId = window.setTimeout(() => {
          cleanup()
          recreateWorker()
          reject(
            new AppError(
              '変換がタイムアウトしました。再試行してください',
              'timeout',
              'Worker conversion timed out',
              { format: request.payload.options.format },
            ),
          )
        }, CONVERSION_TIMEOUT_MS)

        const cleanup = (): void => {
          window.clearTimeout(timeoutId)
          worker.onmessage = null
          worker.onerror = null
        }

        worker.onmessage = (
          event: MessageEvent<WorkerResponse>,
        ): void => {
          const message = event.data
          if (message.requestId !== request.requestId) {
            return
          }

          if (message.kind === 'progress') {
            onProgress?.({
              message: message.payload.message,
              progress: message.payload.progress,
            })
            return
          }

          cleanup()

          if (message.kind === 'single-result') {
            resolve(message.payload.artifact)
            return
          }

          if (message.kind === 'error') {
            reject(
              new AppError(
                message.payload.userMessage,
                message.payload.stage,
                'Worker returned an error response',
              ),
            )
            return
          }

          reject(
            new AppError(
              '変換ワーカーから予期しない応答が返されました',
              'worker',
              `Unexpected worker response: ${message.kind}`,
            ),
          )
        }

        worker.onerror = (event): void => {
          cleanup()
          recreateWorker()
          reject(
            new AppError(
              '変換ワーカーの初期化に失敗しました',
              'worker',
              event.message || 'Worker initialization failed',
            ),
          )
        }

        worker.postMessage(request)
      })
    },
    terminate() {
      worker.terminate()
    },
  }
}

function spawnWorker(): Worker {
  return new Worker(new URL('../worker/index.ts', import.meta.url), {
    type: 'module',
  })
}
