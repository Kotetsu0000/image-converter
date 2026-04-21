/// <reference lib="webworker" />

import {
  createWorkerErrorMessage,
  handleWorkerRequest,
  type WorkerRequest,
} from './tasks'

const ctx: DedicatedWorkerGlobalScope = self as DedicatedWorkerGlobalScope

ctx.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data

  try {
    const response = await handleWorkerRequest(request, (progressMessage) => {
      ctx.postMessage(progressMessage)
    })
    ctx.postMessage(response)
  } catch (error) {
    ctx.postMessage(createWorkerErrorMessage(request.requestId, error))
  }
}
