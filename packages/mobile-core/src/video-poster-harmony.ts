import { reserveVideoPoster, loadVideoPoster, abortVideoPoster } from '@/uni_modules/mobile-pro-harmony'

/** Native worker reservations remain bounded while cancelled SDK work releases. */
export async function decodeHarmonyVideoPoster(path: string, registerCancel: (cancel: () => void) => void): Promise<string> {
  const id = reserveVideoPoster()
  if (!id) return ''
  let completed = false
  try {
    registerCancel(() => abortVideoPoster(id))
    const reply = await loadVideoPoster(id, path)
    completed = true
    return reply.errorCode === 0 ? reply.poster : ''
  } finally {
    if (!completed) abortVideoPoster(id)
  }
}
