# image-converter

GitHub Pages 向けのフロントエンド専用画像形式変換アプリです。画像はブラウザ内だけで処理し、外部 API や外部変換サービスには送信しません。

## 現在の実装範囲

- 入力: JPEG / PNG / WebP / SVG
- 部分対応: GIF
  - 静止 GIF は読み込み可能
  - アニメーション GIF は検出して未対応表示
- 出力: JPEG / PNG / WebP
- 変換モード: 単一変換 / 一括生成
- Worker: 再エンコードと一括生成を担当

## ディレクトリ

```text
spec/                 仕様書
src/app/              UI と状態管理
src/core/             型、形式判定、共通処理、エラー
src/decoders/         入力デコーダ
src/encoders/         出力エンコーダ
src/worker/           Worker 本体とタスク
src/download/         Blob URL と命名
src/styles/           スタイル
.github/workflows/    GitHub Pages デプロイ
```

## 仕様書

- [要件定義](spec/requirements.md)
- [アーキテクチャ](spec/architecture.md)
- [実装計画](spec/implementation-plan.md)

## 開発

この環境では Node.js / npm / pnpm の実行確認ができていません。通常環境では以下で利用できます。

```bash
npm install
npm run dev
npm run build
npm run lint
```

## GitHub Pages

- `vite.config.ts` で `base: '/image-converter/'` を設定
- `.github/workflows/deploy.yml` で Pages へ自動デプロイ
- Worker は `new URL('../worker/index.ts', import.meta.url)` で解決
