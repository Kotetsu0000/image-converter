import { createRequestId } from '../core/utils'
import type { RasterImage } from '../core/types'
import { requestWorker } from '../worker/request'
import type {
  DecodeHeifRequest,
  WorkerResponse,
} from '../worker/tasks'

export async function decodeHeif(file: File): Promise<RasterImage> {
  const buffer = await file.arrayBuffer()
  const request: DecodeHeifRequest = {
    kind: 'decode-heif',
    requestId: createRequestId(),
    payload: {
      buffer,
    },
  }

  return requestWorker(request, {
    transfer: [buffer],
    select(message: WorkerResponse) {
      if (message.kind === 'decode-result' && message.payload.decoded.kind === 'raster') {
        return message.payload.decoded
      }
      return undefined
    },
  })
}
