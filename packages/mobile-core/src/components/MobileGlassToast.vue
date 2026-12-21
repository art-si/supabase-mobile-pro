<script setup lang="ts">
import { watch, onBeforeUnmount } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
// #ifdef H5
// bilalgursen/liquid-glass, GlassToast TypeIcon (MIT, see vendor/liquid-glass).
const marks = {
  success:'M8 12.5l2.75 2.75L16 9.5', info:'M12 11v5.5M12 7.75v.01',
  warning:'M12 10.5v3.75M12 16.9v.01', error:'M9 9l6 6M15 9l-6 6',
  loading:'M21 12a9 9 0 0 0-9-9'
}
// #endif
const message = defineModel<string>({ required:true })
const props = withDefaults(defineProps<{ duration?:number; actionLabel?:string; description?:string
  side?:'bottom'|'top'; align?:'center'|'end'; kind?:'success'|'info'|'warning'|'error'|'loading' }>(), { duration:3600 })
const emit = defineEmits<{ action:[] }>()
const glass = useControlGlass()
let timer: ReturnType<typeof setTimeout> | undefined
let startX = 0
function pause() { clearTimeout(timer) }
function resume() {
  pause()
  if (message.value && props.duration > 0) timer = setTimeout(() => { message.value = '' },props.duration)
}
function swipe(x:number) {
  if (Math.abs(x - startX) > 60) message.value = ''
  resume()
}
function act() { message.value = ''; emit('action') }
watch(message, resume, { immediate:true })
onBeforeUnmount(pause)
</script>
<template>
  <view v-if="message" class="glass-toast" :class="{ 'glass-toast--lit':glass, 'glass-toast--bottom':side==='bottom', 'glass-toast--end':align==='end' }"
    :role="kind==='error'?'alert':'status'" :aria-live="kind==='error'?'assertive':'polite'"
    @touchstart="startX=$event.touches[0].clientX;pause()" @touchend="swipe($event.changedTouches[0].clientX)"
    @touchcancel="resume" @mouseenter="pause" @mouseleave="resume" @focusin="pause" @focusout="resume">
    <slot name="icon">
      <view v-if="kind" class="glass-toast__icon" :class="'glass-toast__icon--'+kind">
        <!-- #ifdef H5 -->
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path v-if="kind==='warning'" d="M12 4.5l8.5 14.5h-17z" opacity=".35"/>
          <circle v-else cx="12" cy="12" r="9" :opacity="kind==='loading' ? .2 : .35"/>
          <path :d="marks[kind]"/>
        </svg>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <MobileIcon :name="kind==='success'?'check-circle-fill':kind==='warning'||kind==='error'?'warning':kind==='loading'?'refresh':'info'" size="20px" />
        <!-- #endif -->
      </view>
    </slot>
    <view class="glass-toast__copy">
      <text class="glass-toast__label">{{ message }}</text>
      <text v-if="description" class="glass-toast__description">{{ description }}</text>
    </view>
    <MobileAction v-if="actionLabel" class="glass-toast__action" variant="link" @click="act">{{ actionLabel }}</MobileAction>
    <MobileAction :class="{ 'glass-toast__corner':actionLabel || kind }" variant="icon" aria-label="关闭提示" @click="message = ''"><MobileIcon name="close" tone="muted" :size="actionLabel || kind ? '10px' : '18px'" /></MobileAction>
  </view>
</template>
<style scoped>
.glass-toast { position:fixed; z-index:340; top:calc(var(--mobile-safe-top,0px) + 14px); left:16px; right:16px; display:flex; flex-direction:row; align-items:center; border-radius:26px; padding:4px 4px 4px 16px; background-color:var(--mobile-workspace-surface); box-shadow:0 8px 28px rgba(0,0,0,.18); }
.glass-toast--bottom { top:auto; bottom:calc(var(--mobile-safe-bottom,0px) + 16px); }
.glass-toast__icon { margin-right:12px; color:#0088ff; }
.glass-toast__icon--success { color:#16a34a; }
.glass-toast__icon--warning { color:#d97706; }
.glass-toast__icon--error { color:#e11d48; }
.glass-toast__copy { flex:1; display:flex; flex-direction:column; }
.glass-toast__label,.glass-toast__description { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-label,14px); line-height:1.375; }
.glass-toast__label { font-weight:600; }
.glass-toast__description { opacity:.7; margin-top:2px; }
/* #ifdef H5 */
.glass-toast__label,.glass-toast__description { font-size:max(14px,var(--mobile-type-label,14px)); line-height:20px; }
.glass-toast__description { font-weight:400; }
.glass-toast { top:calc(var(--mobile-safe-top,0px) + 16px); min-height:70px; width:min(360px,calc(100% - 32px)); margin:auto; box-sizing:border-box; border-radius:22px; gap:12px; padding:12px 12px 12px 16px; }
.glass-toast.glass-toast--bottom { top:auto; min-height:56px; padding:12px 16px; }
.glass-toast .glass-toast__icon { display:flex; flex:none; margin:0; color:var(--mobile-workspace-ink); }
.glass-toast__copy { text-align:left; }
.glass-toast--end { margin-right:0; }
.glass-toast__copy { min-width:0; overflow-wrap:anywhere; padding-block:2px; }
.glass-toast__action.mobile-action {
  font-size:13px; font-weight:600; border-radius:16px; padding:0 14px; min-height:32px;
  background:color-mix(in srgb,currentColor 10%,transparent); color:var(--mobile-workspace-ink);
}
.glass-toast__corner.mobile-action {
  position:absolute; top:-6px; left:-6px; width:22px; height:22px; min-height:22px; min-width:22px;
  border-radius:50%; padding:0; background:var(--mobile-workspace-surface); box-shadow:0 0 0 .5px #0002;
}
.glass-toast__corner.mobile-action::before { content:""; position:absolute; inset:-11px; }
@media (prefers-reduced-motion:no-preference) {
  .glass-toast--lit { animation:toast-arrive .45s cubic-bezier(.22,1,.36,1); }
  .glass-toast--bottom.glass-toast--lit { animation-name:toast-rise; }
  .glass-toast__icon--loading { animation:toast-spin 1s linear infinite; }
  @keyframes toast-spin { to { rotate:360deg; } }
  @keyframes toast-rise { from { transform:translateY(22px) scale(.86); opacity:0; } }
  @keyframes toast-arrive { from { transform:translateY(-22px) scale(.86); opacity:0; } }
}
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  .glass-toast--lit { background:color-mix(in srgb,var(--mobile-workspace-surface) 80%, transparent); backdrop-filter:blur(10.25px) saturate(140%); }
}
/* #endif */
</style>
