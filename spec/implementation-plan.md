# 画像形式変換アプリ 実装計画

## Phase 1

- Vite + TypeScript の静的構成へ整理
- ファイル選択とドラッグ&ドロップ
- 形式判定モジュール
- JPEG / PNG / WebP / SVG 入力
- GIF の静止画のみ部分対応
- JPEG / PNG / WebP 出力
- Worker 経由の単一変換と一括生成
- Blob URL ダウンロード
- GitHub Pages デプロイ設定

## Phase 2

- GIF フレーム展開
- GIF 出力
- HEIC / HEIF Wasm デコーダ
- 背景色・品質プリセットの強化
- 進捗表示の詳細化

## Phase 3

- TIFF 対応
- AVIF 入出力検討
- SVG ベクター化
- バッチ処理最適化

## 初期版の実装判断

- 特殊形式は曖昧に失敗させず、明示的に未対応表示する
- まず標準形式を確実に動かす
- Wasm 系形式は拡張ポイントだけ先に用意する
