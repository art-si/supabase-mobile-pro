import { computed, onScopeDispose, ref, watch } from 'vue'
import { publicAvatar } from '../../api/auth/account-profile.ts'

type Account = { id: string; user_metadata?: Record<string, unknown> }

function photoUrl(value: unknown) {
  const url = publicAvatar(value)
  return /["'<>]/.test(url) ? '' : url
}

function pictures(account?: Account | null) {
  const metadata = account?.user_metadata
  return [metadata?.avatar_url, metadata?.picture].map(photoUrl).filter(Boolean)
}

export function useAccountPhoto(
  profile: () => { avatarUrl?: string } | undefined | null,
  account: () => Account | undefined | null,
  refreshAccount: () => Promise<Account>,
) {
  const failed = ref<string[]>([])
  const fresh = ref<string[]>()
  // The previous page resource can outlive its session until the next render.
  const profileOwner = ref(account()?.id)
  watch(profile, () => { profileOwner.value = account()?.id }, { flush: 'sync' })
  const identity = computed(() => {
    const owner = account()?.id
    return owner && owner === profileOwner.value ? profile() : undefined
  })
  const businessPhoto = computed(() => photoUrl(identity.value?.avatarUrl))
  const photo = computed(() => {
    if (!identity.value) return
    const candidates = fresh.value ?? pictures(account())
    return [businessPhoto.value, ...candidates].find(url => url && !failed.value.includes(url))
  })

  let generation = 0
  let requested = false
  let pending: Promise<void> | undefined
  function invalidate() {
    generation++
    requested = false
    pending = undefined
    failed.value = []
  }
  watch(profile, invalidate, { flush: 'sync' })
  watch([() => account()?.id, () => account()?.user_metadata?.avatar_url, () => account()?.user_metadata?.picture], () => {
    invalidate()
    fresh.value = undefined
  }, { flush: 'sync' })
  onScopeDispose(invalidate)

  // An explicit pull must detect a changed account picture even while the
  // old session URL is still valid. Passive opens use the known picture.
  function refreshPhoto() {
    const record = identity.value
    const owner = account()?.id
    if (!record || !owner || (businessPhoto.value && photo.value === businessPhoto.value)) return
    if (pending) return pending
    const current = generation
    requested = true
    pending = refreshAccount().then(user => {
      if (current !== generation || user.id !== owner || account()?.id !== owner || record !== identity.value) return
      const urls = pictures(user)
      fresh.value = urls
      // A temporary image failure may have preceded a fresh response with
      // the same URL. Retry once, only if no different candidate works.
      if (!photo.value && urls.length) failed.value = failed.value.filter(url => url !== urls[0])
    }).catch(() => {
      // A failed lookup must not evict the last working picture.
    }).finally(() => {
      if (current === generation) pending = undefined
    })
    return pending
  }
  watch([identity, photo, () => account()?.id], ([record, url, owner]) => {
    if (record && owner && !url && !requested) void refreshPhoto()
  }, { immediate: true })

  function rejectPhoto(url: string) {
    if (url && photo.value === url) failed.value.push(url)
  }

  return { photo, rejectPhoto, refreshPhoto }
}
