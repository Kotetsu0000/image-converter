declare module 'utif' {
  export interface TiffIfd {
    width?: number
    height?: number
    data?: Uint8Array
    [key: string]: unknown
  }

  export function decode(buffer: ArrayBuffer): TiffIfd[]
  export function decodeImage(buffer: ArrayBuffer, ifd: TiffIfd): void
  export function toRGBA8(ifd: TiffIfd): Uint8Array
}

declare module 'gifuct-js' {
  export interface ParsedGif {
    lsd: {
      width: number
      height: number
    }
  }

  export interface GifFramePatch {
    delay?: number
    disposalType?: number
    transparentIndex?: number
    dims: {
      left: number
      top: number
      width: number
      height: number
    }
    patch: Uint8ClampedArray
  }

  export function parseGIF(buffer: ArrayBuffer | Uint8Array): ParsedGif
  export function decompressFrames(
    gif: ParsedGif,
    buildPatch: boolean,
  ): GifFramePatch[]
}

declare module 'libheif-js/wasm-bundle' {
  interface HeifImage {
    get_width(): number
    get_height(): number
    display(
      target: {
        data: Uint8ClampedArray
        width: number
        height: number
      },
      callback: (displayData?: {
        data: Uint8ClampedArray
        width: number
        height: number
      }) => void,
    ): void
  }

  interface HeifDecoder {
    decode(buffer: ArrayBuffer | Uint8Array): HeifImage[]
  }

  interface LibHeifModule {
    HeifDecoder: new () => HeifDecoder
  }

  const libheif: LibHeifModule
  export default libheif
}

declare module 'gifenc' {
  export interface GifEncoderInstance {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: {
        palette?: number[][]
        delay?: number
        repeat?: number
      },
    ): void
    finish(): void
    bytes(): Uint8Array
  }

  export function GIFEncoder(options?: unknown): GifEncoderInstance
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: unknown,
  ): number[][]
  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: number[][],
    format?: string,
  ): Uint8Array
}
