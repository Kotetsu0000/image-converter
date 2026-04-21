import type {
  AppIssue,
  DecodedImage,
  DetectionResult,
  DownloadLinkItem,
  OutputFormat,
  RuntimeSupport,
  StatusInfo,
} from '../core/types'

export type ConversionTaskStatus =
  | 'queued'
  | 'processing'
  | 'success'
  | 'error'
  | 'timeout'

export interface ConversionTask {
  format: OutputFormat
  status: ConversionTaskStatus
  download?: DownloadLinkItem
  errorMessage?: string
}

export interface AppState {
  file: File | null
  detection: DetectionResult | null
  decoded: DecodedImage | null
  sourceImageData: ImageData | null
  tasks: ConversionTask[]
  status: StatusInfo
  issue: AppIssue | null
  runtimeSupport: RuntimeSupport
  activeJobId: string | null
}

export function createInitialState(runtimeSupport: RuntimeSupport): AppState {
  return {
    file: null,
    detection: null,
    decoded: null,
    sourceImageData: null,
    tasks: [],
    issue: null,
    runtimeSupport,
    activeJobId: null,
    status: {
      phase: 'idle',
      message: '画像を選択してください',
      progress: null,
    },
  }
}
