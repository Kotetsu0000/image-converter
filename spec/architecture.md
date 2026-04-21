# 画像形式変換アプリ アーキテクチャ

## ディレクトリ方針

```text
src/
  app/        UI と状態管理
  core/       型、判定、共通処理、エラー
  decoders/   入力形式ごとの読み込み
  encoders/   出力形式ごとの変換
  worker/     重い処理
  download/   Blob URL とファイル名生成
  styles/     画面スタイル
```

## パイプライン

1. ファイル受け取り
2. 形式判定
3. デコード
4. 内部表現へ正規化
5. Worker でエンコード
6. Blob URL を生成してダウンロードリンク表示

## 内部表現

### RasterImage

- `ImageData` を中心に保持
- `width`, `height`, `hasAlpha`

### AnimatedImage

- 初期版では型だけ用意
- GIF アニメーション対応時に利用する

### VectorImage

- `svgText`
- 必要に応じてラスタライズ

## Worker 分担

### メインスレッド

- UI 更新
- ファイル入力
- 形式判定
- 軽量デコード
- 進捗表示

### Worker

- JPEG / PNG / WebP への再エンコード
- 一括生成
- 進捗通知

## 形式判定優先順位

1. 先頭バイナリ
2. MIME type
3. 拡張子
4. SVG の text sniff

## セキュリティ方針

- SVG 内の `script`, `foreignObject`, `iframe`, `object`, `embed` を除去
- `on*` 属性を除去
- `href`, `xlink:href` は `#` と `data:` 以外を除去
- 外部 API を使わない
