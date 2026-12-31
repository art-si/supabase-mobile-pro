<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { UserFacingError } from '../../../utils/errors/user-facing-error'
import type { BusinessSession } from '../../../stores/session/business-auth'
import { huaweiGrant, huaweiPolicy, huaweiProvider } from '../../../utils/account/login/huawei-login'
import { createSupabaseRest, getUserFacingErrorMessage } from '../../../api/transport/supabase-rest'
import { createNativeOAuthFlow } from '../../../utils/account/login/native-oauth-flow'
import { sessionToken } from '../../../stores/session/session-snapshot'
import MobileAuthProviders from '../MobileAuthProviders/index.vue'
// #ifdef H5
import { createMobileOAuth } from '../../../api/auth/mobile-oauth'
// #endif
// #ifdef APP-ANDROID || APP-HARMONY
import { onShow } from '@dcloudio/uni-app'
import { openNativeWebsite } from '../../../utils/navigation/external-links'
// #endif
// #ifdef APP-ANDROID
import { createAndroidPKCE } from '@/uni_modules/mobile-pro-links'
// #endif
// #ifdef APP-HARMONY
import { createHarmonyPKCE } from '@/uni_modules/mobile-pro-links'
// #endif

const props = defineProps<{
  app: string
  api: string
  publicKey: string
  callback: string
  redirect?: string
  hideUnavailable?: boolean
  accept: (grant: BusinessSession) => Promise<void>
}>()
const emit = defineEmits<{ success: [] }>()
const origin = (props.api || '').trim().replace(/\/$/, '')
const client = createSupabaseRest<BusinessSession>(origin, props.publicKey, 12000)
const flow = createNativeOAuthFlow(origin, props.callback, ['huawei'])
const identity = { key: 'huawei', provider: huaweiProvider }
const policy = ref<ReturnType<typeof huaweiPolicy>>()
const busy = ref(false)
const error = ref('')
let active = true
let supported = false
// #ifdef H5
const web = createMobileOAuth({
  app: props.app, endpoint: origin, publicKey: props.publicKey,
  redirect: props.redirect || import.meta.env.VITE_MOBILE_H5_OAUTH_REDIRECT_URL || '',
  dev: import.meta.env.DEV,
  returnLoginGrant: true,
})
supported = web.supportsMobileOAuth()
// #endif
// #ifdef APP-ANDROID || APP-HARMONY
supported = flow.available(identity)
// #endif
const choices = computed(() => policy.value && (!props.hideUnavailable || (supported && !policy.value.pending)) ? [{
  key: identity.key, label: '华为', iconSrc: '', pending: policy.value.pending,
  disabled: policy.value.pending || !supported,
}] : [])

async function refreshPolicy() {
  const data = await client.request<unknown>('/rest/v1/sys_param?select=param_value&param_key=eq.website.config&enabled=eq.true&limit=1')
  if (active) policy.value = huaweiPolicy(data)
}

async function resolveChannel() {
  await refreshPolicy()
  if (!active || !policy.value || policy.value.pending || !supported) {
    throw new UserFacingError('华为登录暂未开放，请使用账号密码登录')
  }
  return policy.value.channel
}

async function accept(value: unknown) {
  let grant: BusinessSession
  try {
    grant = huaweiGrant(value)
    if (!active) throw new UserFacingError('授权已取消')
  } catch (cause) {
    const access = sessionToken((value as { access_token?: unknown } | undefined)?.access_token)
    if (access) void client.signOut(access, true).catch(() => {})
    throw cause
  }
  // Business admission owns revocation if the user does not have an application profile.
  await props.accept(grant)
  if (active) emit('success')
}

async function finishNative(attempt: NonNullable<ReturnType<typeof flow.consume>>) {
  const channel = await resolveChannel()
  if (attempt.provider !== channel.provider || attempt.key !== channel.key) throw new UserFacingError('授权方式已变更')
  await accept(await client.request('/auth/v1/token?grant_type=pkce', {
    method: 'POST', body: { auth_code: attempt.code, code_verifier: attempt.verifier },
  }))
}

async function perform(task: () => Promise<void>) {
  if (!active || busy.value) return
  busy.value = true
  error.value = ''
  try { await task() }
  catch (cause) {
    flow.cancel()
    if (active) error.value = getUserFacingErrorMessage(cause, '华为登录未完成，请重试')
  } finally { busy.value = false }
}

function login() {
  if (!supported || !policy.value || policy.value.pending) return
  void perform(async () => {
    const channel = await resolveChannel()
    // #ifdef H5
    return web.startMobileOAuth(channel, () => active)
    // #endif
    // #ifdef APP-ANDROID
    await openNativeWebsite(flow.begin(channel, createAndroidPKCE()))
    // #endif
    // #ifdef APP-HARMONY
    await openNativeWebsite(flow.begin(channel, createHarmonyPKCE()))
    // #endif
  })
}

// #ifdef APP-ANDROID || APP-HARMONY
onShow(() => {
  const entry = uni.getEnterOptionsSync() as { appScheme?: string }
  if (!entry.appScheme) return
  void perform(async () => {
    const attempt = flow.consume(entry.appScheme || '')
    if (attempt) await finishNative(attempt)
  })
})
// #endif
onMounted(() => {
  if (!origin || !props.publicKey) return
  // #ifdef H5
  if (web.hasMobileOAuthCallback()) {
    void perform(async () => {
      const result = await web.consumeMobileOAuthCallback(resolveChannel)
      if (result) await accept(result.grant)
    }).then(() => {
      // A cancelled callback exits before resolving the site policy.
      if (active && error.value && !policy.value) void refreshPolicy().catch(() => {})
    })
    return
  }
  // #endif
  // A failed optional channel lookup must not interrupt password login.
  void refreshPolicy().catch(() => {})
})
onBeforeUnmount(() => { active = false; flow.cancel() })
</script>

<template>
  <view v-if="choices.length || error" class="mobile-workbench-auth__options">
    <MobileAuthProviders v-if="choices.length" workbench :items="choices" :busy-key="busy ? 'huawei' : ''"
      :hint="supported ? undefined : '当前环境无法使用华为登录，请使用账号密码登录'" @select="login" />
    <text v-if="error" class="mobile-workbench-auth__error" role="alert">{{ error }}</text>
  </view>
</template>
