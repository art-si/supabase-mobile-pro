declare module '@/uni_modules/mobile-pro-links' {
  export function beginFileClipboard(id: string, paste: boolean, url: string): Promise<string>
  export function publishFileClipboard(id: string): Promise<string>
  export function releaseFileClipboard(id: string): void
}
