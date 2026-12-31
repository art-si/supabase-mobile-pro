import { computed, ref, watch } from 'vue'
import { publicAvatar } from '../../api/auth/account-profile.ts'

type Account = { id: string; user_metadata?: Record<string, unknown> }

// Prefer the business profile. Only ask the account service for a fresh URL
// after the known pictures are missing or have failed to load.
export function useAccountPhoto(
  profile: () => { avatarUrl?: string } | undefined | null,
  account: () => Account | undefined | null,
  refreshAccount: () => Promise<Account>,
) {
  const failed = ref<string[]>([])
  const fallback = ref<string[]>([])
  // The previous page resource can outlive its session until the next render.
  const profileOwner = ref(account()?.id)
  watch(profile, () => { profileOwner.value = account()?.id }, { flush: 'sync' })
  const identity = computed(() => {
    const owner = account()?.id
    return owner && owner === profileOwner.value ? profile() : undefined
  })
  let refreshed = false
  const photo = computed(() => {
    if (!identity.value) return
    const metadata = account()?.user_metadata
    for (const raw of [identity.value.avatarUrl, metadata?.avatar_url, metadata?.picture, ...fallback.value]) {
      const url = publicAvatar(raw)
      if (url && !/["'<>]/.test(url) && !failed.value.includes(url)) return url
    }
  })

  watch([profile, () => account()?.id], () => {
    failed.value = []
    fallback.value = []
    refreshed = false
  }, { flush: 'sync' })

  watch([identity, photo, () => account()?.id], async ([record, url, owner], _, onCleanup) => {
    if (!record || !owner || url || refreshed) return
    refreshed = true
    let current = true
    onCleanup(() => { current = false })
    try {
      const user = await refreshAccount()
      if (!current || user.id !== owner || account()?.id !== owner || record !== identity.value) return
      fallback.value = [user.user_metadata?.avatar_url, user.user_metadata?.picture].map(publicAvatar)
    } catch {
      // A missing picture must not prevent use of the account page.
    }
  }, { immediate: true })

  function rejectPhoto(url: string) {
    if (url && photo.value === url) failed.value.push(url)
  }

  return { photo, rejectPhoto }
}
