<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'

const props = defineProps<{ siteKey: string; resetVersion: number }>()
const emit = defineEmits<{ verified: [value: string] }>()
const unavailable = ref(false)
const failed = ref(false)

// #ifdef H5
interface Turnstile {
  render: (element: HTMLElement, options: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}
const targetId = 'mobile-human-check'
const turnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile
let widget = ''
let active = true
let version = 0
// #endif

async function mountWidget() {
  // #ifdef H5
  const invocation = ++version
  failed.value = false
  if (!/^[a-zA-Z0-9_-]{6,90}$/.test(props.siteKey)) { unavailable.value = true; return }
  try {
    if (!turnstile()) {
      await new Promise<void>((resolve, reject) => {
        const element = document.createElement('script')
        element.async = true
        element.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        const timeout = setTimeout(() => { element.remove(); reject(new Error('timeout')) }, 12000)
        element.onload = () => { clearTimeout(timeout); resolve() }
        element.onerror = () => { clearTimeout(timeout); element.remove(); reject(new Error('load failed')) }
        document.head.appendChild(element)
      })
    }
    if (!active || invocation !== version) return
    const api = turnstile()
    const node = document.getElementById(targetId)
    if (!node || !api) throw new Error('widget unavailable')
    if (widget) api.remove(widget)
    widget = api.render(node, {
      sitekey: props.siteKey, size: 'flexible',
      callback: (token: string) => { if (active && invocation === version) { failed.value = false; emit('verified', token) } },
      'expired-callback': () => { if (active && invocation === version) emit('verified', '') },
      'error-callback': () => { if (active && invocation === version) { emit('verified', ''); failed.value = true } },
    })
  } catch {
    if (active && invocation === version) { emit('verified', ''); failed.value = true }
  }
  // #endif
}

// #ifdef H5
onMounted(() => void mountWidget())
watch(() => props.siteKey, () => { emit('verified', ''); if (widget) turnstile()?.remove(widget); widget = ''; unavailable.value = false; void mountWidget() })
watch(() => props.resetVersion, () => { emit('verified', ''); if (widget) turnstile()?.reset(widget) })
onBeforeUnmount(() => { active = false; if (widget) turnstile()?.remove(widget) })
// #endif
// #ifndef H5
unavailable.value = true

// #endif
</script>

<template>
  <view class="mobile-human">
    <view id="mobile-human-check" />
    <!-- #ifdef H5 -->
    <text v-if="unavailable" class="mobile-human__status" role="status">暂时无法完成安全验证。</text>
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <text v-if="unavailable" class="mobile-human__status" role="status">当前客户端无法完成安全验证，请在网页版登录。</text>
    <!-- #endif -->
    <view v-else-if="failed" class="mobile-human__error">
      <text class="mobile-human__status" role="alert">人机验证暂不可用</text>
      <MobileAction variant="link" @click="mountWidget">重试</MobileAction>
    </view>
  </view>
</template>

<style scoped>
.mobile-human { width:100%; max-width:356px; box-sizing:border-box; padding:var(--mobile-space-2) 0; margin:0 auto; }
.mobile-human__status { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-label); line-height:1.5; }
.mobile-human__error { display:flex; align-items:center; justify-content:space-between; }
</style>
