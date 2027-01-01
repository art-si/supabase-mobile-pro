import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, ref } from 'vue'
import { useAccountPhoto } from '../../packages/mobile-core/src/composables/media/useAccountPhoto.ts'

const main = 'https://example.org/main.png'
const cached = 'https://example.org/cached.png'
const fresh = 'https://example.org/fresh.png'

function setup(t) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const profile = ref()
  const account = ref({ id: 'a' })
  const pending = []
  const state = scope.run(() => useAccountPhoto(
    () => profile.value, () => account.value,
    () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
  ))
  return { ...state, pending, profile, account, scope }
}

test('the profile wins, late failures are ignored and a working image avoids another request', async t => {
  const { profile, account, photo, rejectPhoto, pending } = setup(t)
  account.value.user_metadata = { avatar_url: cached }
  profile.value = { avatarUrl: main }
  await nextTick()
  assert.equal(photo.value, main)
  rejectPhoto(cached)
  rejectPhoto(main)
  assert.equal(photo.value, cached)
  rejectPhoto(main)
  await nextTick()
  assert.equal(photo.value, cached)
  assert.equal(pending.length, 0)
})

test('try fresh metadata once per profile after known URLs fail, then allow a later refresh', async t => {
  const { profile, account, photo, rejectPhoto, pending } = setup(t)
  account.value.user_metadata = { avatar_url: cached, picture: 'http://example.org/photo' }
  profile.value = { avatarUrl: ' https://example.org/main.png ' }
  rejectPhoto(main)
  rejectPhoto(cached)
  await nextTick()
  assert.equal(pending.length, 1)
  pending[0].resolve({ id: 'a', user_metadata: { avatar_url: main, picture: fresh } })
  await nextTick()
  assert.equal(photo.value, fresh)
  rejectPhoto(fresh)
  await nextTick()
  assert.equal(photo.value, undefined)
  assert.equal(pending.length, 1)
  profile.value = { avatarUrl: main }
  await nextTick()
  assert.equal(photo.value, main)
})

test('a session change immediately hides the old photo until the new profile loads', async t => {
  const { profile, account, photo, pending } = setup(t)
  profile.value = { avatarUrl: main }
  assert.equal(photo.value, main)
  account.value = { id: 'b', user_metadata: { picture: fresh } }
  assert.equal(photo.value, undefined)
  await nextTick()
  assert.equal(pending.length, 0)
  profile.value = {}
  assert.equal(photo.value, fresh)
  account.value = null
  assert.equal(photo.value, undefined)
})

test('another account or a disposed page cannot receive a late photo', async t => {
  const { profile, account, photo, pending, scope } = setup(t)
  profile.value = {}
  await nextTick()
  account.value = { id: 'b' }
  profile.value = {}
  await nextTick()
  pending[0].resolve({ id: 'a', user_metadata: { avatar_url: main } })
  pending[1].resolve({ id: 'a', user_metadata: { picture: cached } })
  await nextTick()
  assert.equal(photo.value, undefined)
  profile.value = {}
  await nextTick()
  scope.stop()
  pending[2].resolve({ id: 'b', user_metadata: { picture: fresh } })
  await nextTick()
  assert.equal(photo.value, undefined)
})

test('no profile means no request and a failed account lookup keeps the fallback', async t => {
  const { profile, photo, pending } = setup(t)
  await nextTick()
  assert.equal(pending.length, 0)
  profile.value = { avatarUrl: 'https://not-safe@example.org/picture' }
  await nextTick()
  pending[0].reject(new Error('offline'))
  await nextTick()
  assert.equal(photo.value, undefined)
  assert.equal(pending.length, 1)
})

test('a manual pull supersedes a working session photo and a later passive profile read keeps the new one', async t => {
  const { account, profile, photo, refreshPhoto, pending } = setup(t)
  account.value.user_metadata = { avatar_url: cached }
  profile.value = {}
  await nextTick()
  assert.equal(pending.length, 0)
  const pull = refreshPhoto()
  assert.equal(refreshPhoto(), pull)
  assert.equal(photo.value, cached)
  pending[0].resolve({ id: 'a', user_metadata: { picture: fresh } })
  await pull
  assert.equal(photo.value, fresh)
  profile.value = {}
  await nextTick()
  assert.equal(photo.value, fresh)
  const offline = refreshPhoto()
  pending[1].reject(new Error('offline'))
  await offline
  assert.equal(photo.value, fresh)
  profile.value = { avatarUrl: main }
  await refreshPhoto()
  assert.equal(photo.value, main)
  assert.equal(pending.length, 2)
})

test('an account that removed its avatar or changed during reload never displays the old picture', async t => {
  const { account, profile, photo, refreshPhoto, pending } = setup(t)
  account.value.user_metadata = { picture: cached }
  profile.value = {}
  const pull = refreshPhoto()
  pending[0].resolve({ id: 'a', user_metadata: { avatar_url: null } })
  await pull
  assert.equal(photo.value, undefined)
  const later = refreshPhoto()
  account.value = { id: 'b', user_metadata: { avatar_url: main } }
  assert.equal(photo.value, undefined)
  profile.value = {}
  pending[1].resolve({ id: 'a', user_metadata: { avatar_url: fresh } })
  await later
  assert.equal(photo.value, main)
})

test('an identical URL from the account service retries a transient failure only once', async t => {
  const { account, profile, photo, rejectPhoto, pending } = setup(t)
  account.value.user_metadata = { avatar_url: cached }
  profile.value = {}
  rejectPhoto(cached)
  await nextTick()
  assert.equal(photo.value, undefined)
  pending[0].resolve({ id: 'a', user_metadata: { picture: cached } })
  await nextTick()
  assert.equal(photo.value, cached)
  rejectPhoto(cached)
  await nextTick()
  assert.equal(photo.value, undefined)
  assert.equal(pending.length, 1)
})
