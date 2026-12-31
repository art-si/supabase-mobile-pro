import { getUserFacingErrorMessage } from './supabase-errors'
import { showMobileNotice } from '../../composables/overlays/mobile-notice'

export function showRequestError(error: unknown, fallback: string, duration = 3000) {
  showMobileNotice({ title: getUserFacingErrorMessage(error, fallback), kind: 'error', duration })
}
