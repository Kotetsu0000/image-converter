import { formatBytes, formatLabel } from '../core/utils'
import type {
  AppIssue,
  DecodedImage,
  DetectionResult,
  FormatSupportItem,
  RuntimeSupport,
  StatusInfo,
} from '../core/types'
import type { ConversionTask, ConversionTaskStatus } from './state'

export interface UiRefs {
  fileInput: HTMLInputElement
  dropZone: HTMLElement
  browseButton: HTMLButtonElement
  qualityInput: HTMLInputElement
  qualityValue: HTMLElement
  backgroundInput: HTMLInputElement
  retryFailedButton: HTMLButtonElement
  currentFile: HTMLElement
  detectionFormat: HTMLElement
  detectionSource: HTMLElement
  imageSize: HTMLElement
  animationStatus: HTMLElement
  statusMessage: HTMLElement
  progressValue: HTMLElement
  progressBar: HTMLElement
  issueBox: HTMLElement
  resultList: HTMLElement
  inputSupportList: HTMLElement
  outputSupportList: HTMLElement
}

export function renderShell(
  root: HTMLElement,
  runtimeSupport: RuntimeSupport,
): UiRefs {
  const autoTargets = getAutoTargetLabels(runtimeSupport).join(' / ')

  root.innerHTML = `
    <div class="page-shell">
      <header class="hero-panel">
        <div class="hero-bar">
          <p class="eyebrow">Local Image Conversion</p>
          <p class="hero-note">画像はブラウザ内だけで処理されます</p>
        </div>
      </header>
      <main class="layout-grid">
        <section class="panel panel-input" aria-labelledby="input-heading">
          <div class="panel-head">
            <div>
              <p class="panel-kicker">Input</p>
              <h2 id="input-heading">入力</h2>
            </div>
            <p class="panel-note">ファイル選択またはドラッグ&ドロップ</p>
          </div>
          <div id="drop-zone" class="drop-zone" tabindex="0" aria-label="画像ファイルのドロップ領域">
            <p class="drop-title">画像をドロップ</p>
            <p class="drop-subtitle">またはローカルファイルを選択</p>
            <button id="browse-button" type="button" class="action secondary">ファイルを選択</button>
            <input id="file-input" type="file" accept="image/*,.svg,.heic,.heif,.tif,.tiff,.avif,.bmp" hidden />
          </div>
        </section>
        <section class="panel panel-status" aria-labelledby="status-heading">
          <div class="panel-head">
            <div>
              <p class="panel-kicker">Results</p>
              <h2 id="status-heading">変換結果</h2>
            </div>
          </div>
          <p id="status-message" class="status-message">画像を選択してください</p>
          <div class="progress-track">
            <div id="progress-bar" class="progress-bar" style="width: 0%"></div>
          </div>
          <p id="progress-value" class="progress-value">待機中</p>
          <div id="issue-box" class="issue-box hidden" role="alert"></div>
          <div class="results-block">
            <ul id="result-list" class="result-list"></ul>
          </div>
        </section>
        <div class="section-divider" aria-hidden="true"></div>
        <section class="panel panel-output" aria-labelledby="output-heading">
          <div class="panel-head">
            <div>
              <p class="panel-kicker">Auto Convert</p>
              <h2 id="output-heading">自動変換設定</h2>
            </div>
          </div>
          <div class="field">
            <span>自動変換対象</span>
            <p class="static-value">${autoTargets}</p>
          </div>
          <label class="field">
            <span>画質</span>
            <div class="range-field">
              <input id="quality-input" type="range" min="0.1" max="1" step="0.05" value="0.92" />
              <strong id="quality-value">0.92</strong>
            </div>
          </label>
          <label class="field">
            <span>JPEG 背景色</span>
            <input id="background-input" type="color" value="#ffffff" />
          </label>
          <div class="button-row">
            <button id="retry-failed-button" type="button" class="action secondary" disabled>失敗分を再試行</button>
          </div>
        </section>
        <section class="panel panel-meta" aria-labelledby="meta-heading">
          <div class="panel-head compact">
            <div>
              <p class="panel-kicker">Detected</p>
              <h2 id="meta-heading">読み取り結果</h2>
            </div>
          </div>
          <dl class="meta-grid">
            <div>
              <dt>ファイル</dt>
              <dd id="current-file">未選択</dd>
            </div>
            <div>
              <dt>検出形式</dt>
              <dd id="detection-format">-</dd>
            </div>
            <div>
              <dt>判定根拠</dt>
              <dd id="detection-source">-</dd>
            </div>
            <div>
              <dt>画像サイズ</dt>
              <dd id="image-size">-</dd>
            </div>
            <div>
              <dt>アニメーション</dt>
              <dd id="animation-status">-</dd>
            </div>
          </dl>
        </section>
        <section class="panel panel-support" aria-labelledby="support-heading">
          <div class="panel-head compact support-head">
            <div>
              <p class="panel-kicker">Support</p>
              <h2 id="support-heading">対応状況</h2>
            </div>
          </div>
          <div class="support-grid">
            <div>
              <h3 class="support-title">入力対応</h3>
              <ul id="input-support-list" class="support-list"></ul>
            </div>
            <div>
              <h3 class="support-title">出力対応</h3>
              <ul id="output-support-list" class="support-list"></ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  `

  const refs: UiRefs = {
    fileInput: query(root, '#file-input'),
    dropZone: query(root, '#drop-zone'),
    browseButton: query(root, '#browse-button'),
    qualityInput: query(root, '#quality-input'),
    qualityValue: query(root, '#quality-value'),
    backgroundInput: query(root, '#background-input'),
    retryFailedButton: query(root, '#retry-failed-button'),
    currentFile: query(root, '#current-file'),
    detectionFormat: query(root, '#detection-format'),
    detectionSource: query(root, '#detection-source'),
    imageSize: query(root, '#image-size'),
    animationStatus: query(root, '#animation-status'),
    statusMessage: query(root, '#status-message'),
    progressValue: query(root, '#progress-value'),
    progressBar: query(root, '#progress-bar'),
    issueBox: query(root, '#issue-box'),
    resultList: query(root, '#result-list'),
    inputSupportList: query(root, '#input-support-list'),
    outputSupportList: query(root, '#output-support-list'),
  }

  refs.qualityValue.textContent = refs.qualityInput.value

  return refs
}

export function renderSupportMatrix(
  refs: UiRefs,
  inputItems: FormatSupportItem[],
  outputItems: FormatSupportItem[],
): void {
  refs.inputSupportList.innerHTML = inputItems.map(renderSupportItem).join('')
  refs.outputSupportList.innerHTML = outputItems.map(renderSupportItem).join('')
}

export function renderFileMeta(
  refs: UiRefs,
  file: File | null,
  detection: DetectionResult | null,
  decoded: DecodedImage | null,
): void {
  refs.currentFile.textContent = file
    ? `${file.name} / ${formatBytes(file.size)}`
    : '未選択'

  refs.detectionFormat.textContent = detection ? formatLabel(detection.format) : '-'
  refs.detectionSource.textContent = detection
    ? formatDetectionSource(detection.source)
    : '-'
  refs.animationStatus.textContent = detection?.isAnimated
    ? 'あり'
    : detection
      ? 'なし'
      : '-'
  refs.imageSize.textContent = formatDimensions(decoded)
}

export function renderStatus(
  refs: UiRefs,
  status: StatusInfo,
  issue: AppIssue | null,
): void {
  refs.statusMessage.textContent = status.message
  refs.progressValue.textContent =
    typeof status.progress === 'number' ? `${status.progress}%` : '待機中'
  refs.progressBar.style.width =
    typeof status.progress === 'number' ? `${status.progress}%` : '0%'

  if (issue) {
    refs.issueBox.classList.remove('hidden')
    refs.issueBox.textContent = issue.userMessage
  } else {
    refs.issueBox.classList.add('hidden')
    refs.issueBox.textContent = ''
  }
}

export function renderTasks(refs: UiRefs, tasks: ConversionTask[]): void {
  refs.resultList.innerHTML = tasks.length
    ? tasks.map(renderTaskItem).join('')
    : '<li class="result-item empty">画像を入力すると自動で変換が始まります</li>'
}

export function updateActionAvailability(
  refs: UiRefs,
  hasRetryableTasks: boolean,
): void {
  refs.retryFailedButton.disabled = !hasRetryableTasks
}

function renderSupportItem(item: FormatSupportItem): string {
  return `
    <li class="support-item">
      <span class="badge badge-${item.status}">${formatSupportStatus(item.status)}</span>
      <div class="support-copy">
        <strong>${escapeHtml(item.format)}</strong>
        <p>${escapeHtml(item.note)}</p>
      </div>
    </li>
  `
}

function renderTaskItem(task: ConversionTask): string {
  const label = task.download?.label ?? formatLabel(task.format)
  const summary = formatTaskSummary(task)
  const action = renderTaskAction(task)

  return `
    <li class="result-item result-task">
      <div class="result-main">
        <div class="result-heading">
          <strong>${escapeHtml(label)}</strong>
          <span class="task-badge task-${task.status}">${formatTaskStatus(task.status)}</span>
        </div>
        <p class="result-summary">${escapeHtml(summary)}</p>
      </div>
      <div class="result-actions">
        ${action}
      </div>
    </li>
  `
}

function renderTaskAction(task: ConversionTask): string {
  if (task.status === 'success' && task.download) {
    return `
      <button
        type="button"
        class="action primary download-button"
        data-action="download"
        data-format="${task.format}"
      >
        ダウンロード
      </button>
    `
  }

  if (task.status === 'error' || task.status === 'timeout') {
    return `
      <button
        type="button"
        class="action secondary retry-button"
        data-action="retry"
        data-format="${task.format}"
      >
        再試行
      </button>
    `
  }

  return `
    <span class="result-placeholder">
      ${task.status === 'processing' ? '変換中' : '待機中'}
    </span>
  `
}

function formatTaskSummary(task: ConversionTask): string {
  if (task.status === 'success' && task.download) {
    return `${task.download.filename} / ${formatBytes(task.download.size)}`
  }

  if (task.status === 'processing') {
    return '変換を実行しています'
  }

  if (task.status === 'queued') {
    return '処理待ちです'
  }

  return task.errorMessage ?? '変換に失敗しました'
}

function formatDetectionSource(source: DetectionResult['source']): string {
  switch (source) {
    case 'signature':
      return 'シグネチャ'
    case 'mime':
      return 'MIME type'
    case 'extension':
      return '拡張子'
    case 'text-sniff':
      return 'テキスト解析'
    case 'fallback':
      return '判定不能'
  }
}

function formatSupportStatus(status: FormatSupportItem['status']): string {
  switch (status) {
    case 'supported':
      return '対応済み'
    case 'partial':
      return '一部対応'
    case 'unsupported':
      return '未対応'
  }
}

function formatTaskStatus(status: ConversionTaskStatus): string {
  switch (status) {
    case 'queued':
      return '待機中'
    case 'processing':
      return '変換中'
    case 'success':
      return '完了'
    case 'error':
      return '失敗'
    case 'timeout':
      return 'タイムアウト'
  }
}

function formatDimensions(decoded: DecodedImage | null): string {
  if (!decoded) {
    return '-'
  }

  if (decoded.kind === 'vector') {
    return decoded.width && decoded.height
      ? `${decoded.width} × ${decoded.height}`
      : '未取得'
  }

  return `${decoded.width} × ${decoded.height}`
}

function getAutoTargetLabels(runtimeSupport: RuntimeSupport): string[] {
  const labels = ['JPEG', 'PNG', 'GIF']

  if (runtimeSupport.webpEncode) {
    labels.push('WebP')
  }

  if (runtimeSupport.avifEncode) {
    labels.push('AVIF')
  }

  return labels
}

function query<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Missing UI element: ${selector}`)
  }
  return element
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
