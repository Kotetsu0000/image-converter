import { AppError } from '../core/errors'
import type { WorkerRequest, WorkerResponse } from './tasks'

interface WorkerRequestOptions<TResult> {
  timeoutMs?: number
  transfer?: Transferable[]
  select: (message: WorkerResponse) => TResult | undefined
}

export function requestWorker<TResult>(
  request: WorkerRequest,
  options: WorkerRequestOptions<TResult>,
): Promise<TResult> {
  const worker = new Worker(new URL('./index.ts', import.meta.url), {
    type: 'module',
  })

  return new Promise<TResult>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup()
      reject(
        new AppError(
          '処理がタイムアウトしました',
          'worker',
          `Worker request timed out: ${request.kind}`,
        ),
      )
    }, options.timeoutMs ?? 30_000)

    const cleanup = (): void => {
      window.clearTimeout(timeoutId)
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data
      if (message.requestId !== request.requestId || message.kind === 'progress') {
        return
      }

      if (message.kind === 'error') {
        cleanup()
        reject(
          new AppError(
            message.payload.userMessage,
            message.payload.stage,
            `Worker request failed: ${request.kind}`,
          ),
        )
        return
      }

      const result = options.select(message)
      if (typeof result === 'undefined') {
        cleanup()
        reject(
          new AppError(
            'Worker の応答形式が想定外でした',
            'worker',
            `Unexpected worker response kind: ${message.kind}`,
          ),
        )
        return
      }

      cleanup()
      resolve(result)
    }

    worker.onerror = (event) => {
      cleanup()
      reject(
        new AppError(
          'Worker の初期化に失敗しました',
          'worker',
          event.message || `Worker startup failed: ${request.kind}`,
        ),
      )
    }

    if (options.transfer && options.transfer.length > 0) {
      worker.postMessage(request, options.transfer)
    } else {
      worker.postMessage(request)
    }
  })
}
