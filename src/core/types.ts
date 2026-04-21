export type DetectedFormat =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'gif'
  | 'svg'
  | 'heic'
  | 'heif'
  | 'tiff'
  | 'bmp'
  | 'avif'
  | 'unknown'

export type DetectionSource =
  | 'signature'
  | 'mime'
  | 'extension'
  | 'text-sniff'
  | 'fallback'

export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'gif' | 'avif'

export type SupportStatus = 'supported' | 'partial' | 'unsupported'

export interface DetectionResult {
  format: DetectedFormat
  source: DetectionSource
  mime?: string
  extension?: string
  isAnimated?: boolean
  fileName: string
  fileSize: number
}

export interface RasterImage {
  kind: 'raster'
  width: number
  height: number
  hasAlpha: boolean
  data: ImageData
}

export interface AnimationFrame {
  imageData: ImageData
  durationMs: number
}

export interface AnimatedImage {
  kind: 'animated'
  width: number
  height: number
  frames: AnimationFrame[]
  loopCount?: number
}

export interface VectorImage {
  kind: 'vector'
  format: 'svg'
  svgText: string
  width?: number
  height?: number
}

export type DecodedImage = RasterImage | AnimatedImage | VectorImage

export interface FormatSupportItem {
  format: string
  status: SupportStatus
  note: string
}

export interface ConversionOptions {
  format: OutputFormat
  quality: number
  backgroundColor: string
}

export interface BatchConversionOptions {
  formats: OutputFormat[]
  quality: number
  backgroundColor: string
  maxConcurrent: number
}

export interface ConversionArtifact {
  format: OutputFormat
  blob: Blob
}

export interface ConversionFailure {
  format: OutputFormat
  userMessage: string
}

export interface DownloadLinkItem {
  format: OutputFormat
  label: string
  filename: string
  url: string
  size: number
}

export interface StatusInfo {
  phase: string
  message: string
  progress: number | null
}

export interface AppIssue {
  userMessage: string
  stage: string
}

export interface RuntimeSupport {
  webpEncode: boolean
  avifEncode: boolean
}
