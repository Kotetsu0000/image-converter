import { buildOutputFileName } from './naming'
import { formatLabel } from '../core/utils'
import type { ConversionArtifact, DownloadLinkItem } from '../core/types'

export function buildDownloadLinks(
  originalFileName: string,
  artifacts: ConversionArtifact[],
): DownloadLinkItem[] {
  return artifacts.map((artifact) => ({
    format: artifact.format,
    label: formatLabel(artifact.format),
    filename: buildOutputFileName(originalFileName, artifact.format),
    url: URL.createObjectURL(artifact.blob),
    size: artifact.blob.size,
  }))
}

export function revokeDownloadLinks(items: DownloadLinkItem[]): void {
  items.forEach((item) => URL.revokeObjectURL(item.url))
}
