declare module '@/uni_modules/mobile-pro-harmony' {
  export function getSystemFontScale(): number
  export function reserveJsonRequest(): number
  export function sendJsonRequest(id: number, url: string, method: string, headers: string, body: string | null, timeoutMs: number): Promise<{ statusCode: number; headers: string; body: string }>
  export function abortJsonRequest(id: number): void
}
