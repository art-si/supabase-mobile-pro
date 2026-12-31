import { watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import {
  appearanceUpdate, connectAppearanceAccount, enableManagedWorkspaceAppearance,
  refreshAppearance, type AppearanceChange
} from './appearance-preference'
import { requestJson } from '../../api/transport/json-request'

interface BusinessSession {
  access_token: string
  user?: { id: string }
}

// The host keeps its auth and token refresh policy. Appearance stores no credentials.
export function useBusinessAppearance(
  session: () => BusinessSession | null, endpoint: string, publicKey: string
) {
  enableManagedWorkspaceAppearance()
  const scope = (endpoint || '').replace(/\/+$/, '')
  watch(() => session()?.user?.id, id => {
    if (!id || !publicKey || !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(scope)) {
      connectAppearanceAccount(null)
      return
    }
    function send(value?: AppearanceChange) {
      const current = session()
      if (!current?.access_token || current.user?.id !== id) return Promise.reject(new Error('Session changed'))
      return new Promise<unknown>((resolve, reject) => requestJson({
        url: scope + '/auth/v1/user',
        method: value ? 'PUT' : 'GET',
        header: { apikey: publicKey, Authorization: 'Bearer ' + current.access_token, 'Content-Type': 'application/json' },
        data: value ? appearanceUpdate(value) : undefined,
        timeout: 12000,
        success({ statusCode, data }) {
          const actual = data as { id?: string }
          if (statusCode >= 200 && statusCode < 300 && actual?.id === id && session()?.user?.id === id) resolve(data)
          else reject(new Error('Appearance unavailable'))
        },
        fail() { reject(new Error('Appearance unavailable')) }
      }))
    }
    connectAppearanceAccount({ scope, userId: id, read: () => send(), write: value => send(value) })
  }, { immediate: true, flush: 'sync' })
  onShow(() => { void refreshAppearance('foreground') })
}
