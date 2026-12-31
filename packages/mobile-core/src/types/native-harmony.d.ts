declare module '@/uni_modules/mobile-pro-harmony' {
  export function decodeDockInk(png: ArrayBuffer, width: number, height: number): Promise<ArrayBuffer>
  export function paintHarmonyDock(ink: ArrayBuffer, args: number[], sample: number): Promise<ArrayBuffer>
  export function getHarmonyWashBounds(): number[]
  export function paintHarmonyWash(args: number[]): Promise<ArrayBuffer>
  export function isX64HarmonyEmulator(): boolean
  export function isHarmonyMotionReduced(): boolean
  export function getSystemFontScale(): number
  export function watchSystemFontScale(callback: () => void): void
  export function reserveJsonRequest(): number
  export function sendJsonRequest(id: number, url: string, method: string, headers: string, body: string | null, timeoutMs: number): Promise<{ statusCode: number; headers: string; body: string }>
  export function abortJsonRequest(id: number): void
  export function reserveMultipartUpload(): number
  export function sendMultipartUpload(id: number, path: string, url: string, field: string, headers: string, fields: string, timeout: number, onProgress: (total: number, sent: number) => void): Promise<{ statusCode: number; headers: string; body: string }>
  export function abortMultipartUpload(id: number): void
  export function reserveVideoPoster(): number
  export function loadVideoPoster(id: number, source: string): Promise<{ poster: string; errorCode: number }>
  export function abortVideoPoster(id: number): void
}
