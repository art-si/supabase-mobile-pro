import { getUserFacingErrorMessage } from './supabase-errors'

export function showRequestError(error: unknown, fallback: string, duration = 3000) {
  uni.showToast({ title: getUserFacingErrorMessage(error, fallback), icon: 'none', duration })
}
