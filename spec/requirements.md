# 画像形式変換アプリ 要件定義

## 目的

- GitHub Pages で配布できる静的アプリとして実装する
- 画像データはブラウザ内のみで扱い、外部送信しない
- 入力形式を自動判定し、判定根拠を画面表示する
- 初期版は JPEG / PNG / WebP / SVG を安定動作の中心にする

## 初期版スコープ

### 対応入力

- `supported`: JPEG / PNG / WebP / SVG
- `partial`: GIF
  - 静止 GIF は先頭フレームをラスタ画像として扱う
  - アニメーション GIF は判定のみ行い、未対応として通知する
- `planned`: HEIC / HEIF / TIFF / BMP / AVIF

### 対応出力

- `supported`: JPEG / PNG / WebP
- `planned`: GIF / AVIF
- `not-initial-scope`: SVG ベクター化

## ユーザー機能

### 入力

- ファイル選択
- ドラッグ&ドロップ
- ファイル名、サイズ、検出形式、判定根拠、画像サイズ、アニメーション有無を表示

### 変換

- 単一変換
  - 出力形式を 1 つ選択
  - JPEG / WebP 向け quality 指定
  - JPEG 向け背景色指定
- 一括生成
  - JPEG / PNG / WebP をまとめて生成
  - 形式ごとに個別ダウンロードリンクを表示

### エラー表示

- 判定不能
- 未対応形式
- デコード失敗
- エンコード失敗
- Worker 初期化失敗

## 非機能要件

- 重い再エンコードと一括生成は Web Worker で実行する
- 画像データ本体をログに出さない
- SVG 読み込み時は危険な要素と外部参照を無効化する
- 形式判定、デコード、エンコード、Worker、UI を分離する

## 受け入れ基準

- GitHub Pages 用 `base` 設定が入っている
- GitHub Actions で Pages へ自動デプロイできる
- JPEG / PNG / WebP / SVG を入力できる
- JPEG / PNG / WebP を出力できる
- 判定根拠が UI に表示される
- 単一変換と一括生成が動作する
- ダウンロードリンクが生成される
