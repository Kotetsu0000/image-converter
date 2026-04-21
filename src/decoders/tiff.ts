import { createRequestId } from '../core/utils'
import type { RasterImage } from '../core/types'
import { requestWorker } from '../worker/request'
import type {
  DecodeTiffRequest,
  WorkerResponse,
} from '../worker/tasks'

export async function decodeTiff(file: File): Promise<RasterImage> {
  const buffer = await file.arrayBuffer()
  const request: DecodeTiffRequest = {
    kind: 'decode-tiff',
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
