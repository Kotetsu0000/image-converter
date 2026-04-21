import { createRequestId } from '../core/utils'
import type { DecodedImage, DetectionResult } from '../core/types'
import { requestWorker } from '../worker/request'
import type {
  DecodeGifRequest,
  WorkerResponse,
} from '../worker/tasks'

export async function decodeGif(
  file: File,
  detection: DetectionResult,
): Promise<DecodedImage> {
  const buffer = await file.arrayBuffer()
  const request: DecodeGifRequest = {
    kind: 'decode-gif',
    requestId: createRequestId(),
    payload: {
      buffer,
      isAnimatedHint: detection.isAnimated ?? false,
    },
  }

  return requestWorker(request, {
    transfer: [buffer],
    select(message: WorkerResponse) {
      if (message.kind === 'decode-result') {
        return message.payload.decoded
      }
      return undefined
    },
  })
}
