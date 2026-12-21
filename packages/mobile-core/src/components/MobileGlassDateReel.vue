<script setup lang="ts">
import { computed } from 'vue'
// #ifdef H5
import { ref, shallowRef, watch, onMounted } from 'vue'
import { glassRenderer } from '../web-glass-provider'
import { elementOf, type ElementTarget } from '../form-focus'
import { useControlGlass } from '../display-settings'
import MobileWebWheelColumn from './MobileWebWheelColumn.vue'
// #endif
const props = withDefaults(defineProps<{ mode?:'date'|'time'|'datetime'; startYear?:number; endYear?:number; minuteStep?:1|5|10|15|30 }>(),
  { mode:'datetime', startYear:2000, endYear:2100, minuteStep:1 })
const date = defineModel<string>('date', { default:'' })
const time = defineModel<string>('time', { default:'' })
const now = new Date()
const pad = (n:number) => String(n).padStart(2,'0')
const days = (year:number, month:number) => new Date(year,month,0).getDate()
const bound = (x:number,max:number) => Math.max(0,Math.min(max,x))
const years = computed(() => Array.from({ length:Math.max(1,props.endYear-props.startYear+1) },(_,i)=>String(props.startYear+i)))
const months = Array.from({length:12},(_,i)=>(i+1)+'月')
const indices = computed(() => {
  const [y,m,d] = date.value.split('-').map(Number)
  const year = bound((y || now.getFullYear()) - props.startYear, years.value.length-1)
  const month = bound((m || now.getMonth()+1)-1,11)
  return [year,month,bound((d || now.getDate())-1,days(year + props.startYear, month+1)-1)]
})
const columns = computed(() => [years.value,months,Array.from({length:days(indices.value[0]+props.startYear,indices.value[1]+1)},(_,i)=>pad(i+1))])
const labels = ['年','月','日']
function update(values:number[]) {
  const y = props.startYear + values[0], m = values[1]+1
  date.value = y+'-'+pad(m)+'-'+pad(Math.min(days(y,m),values[2]+1))
}
function change(i:number,n:number) { const v = [...indices.value]; v[i] = n; update(v) }
const clock = computed({
  get:() => { const [h,m] = time.value.split(':').map(Number); return [bound(h || 0,23),Math.floor(bound(m || 0,59) / props.minuteStep)] },
  set:(v:number[]) => { time.value = pad(v[0])+':'+pad(v[1] * props.minuteStep) }
})
const hours = Array.from({ length:24 }, (_, i) => pad(i))
const minutes = computed(() => Array.from({length:60 / props.minuteStep},(_,i) => pad(i * props.minuteStep)))
// #ifdef H5
const reels = computed(() => [
  ...(props.mode === 'time' ? [] : columns.value.map((options, i) =>
    ({ options:i===2 ? options.map(n=>String(Number(n))) : options, kind:['year','month','day'][i], label:labels[i], value:indices.value[i], choose:(index:number) => change(i,index) }))),
  ...(props.mode === 'date' ? [] : [hours, minutes.value].map((options, i) =>
    ({ options, kind:i===0?'hour':'minute', label:i === 0 ? '时' : '分', value:clock.value[i], choose:(index:number) => {
      const next = [...clock.value]
      next[i] = index
      clock.value = next
    } })))
])
const body = ref<ElementTarget>()
const glass = useControlGlass()
const adapter = shallowRef<Awaited<ReturnType<typeof glassRenderer.dateReel>>>()
onMounted(() => {
  void glassRenderer.dateReel().then(mount=>{ adapter.value = mount }).catch(()=>{ /* Keep scroll wheels offline. */ })
})
watch([body, adapter, glass, () => props.mode], (_, previous, cleanup)=>{
  const host = elementOf(body.value)
  if (!host || !glass.value || !adapter.value) return
  const controls = adapter.value(host, reels.value)
  const stop = watch(reels, next=>controls.sync(next), {flush:'post'})
  cleanup(()=>{ stop(); controls.remove() })
}, {flush:'post'})
// #endif
// #ifndef H5
const nativeColumns = computed(() => [
  ...(props.mode === 'time' ? [] : columns.value),
  ...(props.mode === 'date' ? [] : [hours,minutes.value])
])
const nativeLabels = computed(() => [
  ...(props.mode === 'time' ? [] : labels),
  ...(props.mode === 'date' ? [] : ['时','分'])
])
const nativeIndices = computed(() => [
  ...(props.mode === 'time' ? [] : indices.value),
  ...(props.mode === 'date' ? [] : clock.value)
])
function pick(values:number[]) {
  if (props.mode !== 'time') update(values)
  if (props.mode !== 'date') clock.value = values.slice(-2)
}
// #endif
</script>
<template>
  <view class="glass-reel">
    <!-- #ifdef H5 -->
    <view v-if="glass && adapter" ref="body" :key="mode" class="glass-reel__drums">
      <view v-for="reel in reels" :key="reel.kind" :data-reel="reel.kind" class="glass-reel__segment"
        role="spinbutton" tabindex="0" :aria-label="reel.label" :aria-valuetext="reel.options[reel.value]"
        :aria-valuemin="parseInt(reel.options[0],10)" :aria-valuemax="parseInt(reel.options[reel.options.length-1],10)"
        :aria-valuenow="parseInt(reel.options[reel.value],10)">
        <view class="glass-reel__sizer" aria-hidden="true">{{ reel.kind==='year'?'0000':reel.kind==='month'?'12月':'00' }}</view>
        <view data-drum="" class="glass-reel__rows" aria-hidden="true">
          <view v-for="n in 11" :key="n" class="glass-reel__row" />
        </view>
        <view data-window="" class="glass-reel__rows glass-reel__window" aria-hidden="true">
          <view v-for="n in 11" :key="n" class="glass-reel__row" />
        </view>
      </view>
    </view>
    <view v-else class="glass-reel__body">
      <MobileWebWheelColumn v-for="reel in reels" :key="reel.label" :label="reel.label" :value="reel.value"
        :options="reel.options" :row-height="40" :height="280" @change="reel.choose" />
    </view>
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <view>
      <view class="glass-reel__head"><text v-for="label in nativeLabels" :key="label" class="glass-reel__caption">{{ label }}</text></view>
      <picker-view class="glass-reel__body" :value="nativeIndices" indicator-style="height:44px" @change="pick($event.detail.value)">
        <picker-view-column v-for="(choices,i) in nativeColumns" :key="i" :aria-label="nativeLabels[i]">
          <view v-for="choice in choices" :key="choice" class="glass-reel__cell"><text class="glass-reel__digit">{{ choice }}</text></view>
        </picker-view-column>
      </picker-view>
    </view>
    <!-- #endif -->
  </view>
</template>
<style scoped>
.glass-reel { background-color:var(--mobile-workspace-surface); border-radius:22px; padding:10px; }
.glass-reel__head,.glass-reel__body { display:flex; flex-direction:row; }
.glass-reel__body { height:132px; }
.glass-reel__caption { flex:1; text-align:center; color:var(--mobile-workspace-muted); font-size:13px; }
.glass-reel__cell { height:44px; display:flex; align-items:center; justify-content:center; }
.glass-reel__digit { color:var(--mobile-workspace-ink); font-size:18px; }
/* #ifdef H5 */
.glass-reel { background:transparent; padding:0; }
.glass-reel__drums {
  display:flex; position:relative; width:max-content; max-width:100%; margin:auto;
  color:var(--mobile-workspace-ink); font-size:18px; font-variant-numeric:tabular-nums;
}
.glass-reel__drums::before {
  content:""; position:absolute; inset:calc(50% - 18px) 0; border-radius:12px;
  pointer-events:none; background:rgb(0 0 0 / 5%); z-index:1;
}
.mobile-appearance-dark .glass-reel__drums::before { background:rgb(255 255 255 / 10%); }
.glass-reel__segment {
  box-sizing:border-box; position:relative; min-width:0; height:241.92px; padding:0 8px;
  touch-action:none; cursor:grab; user-select:none; outline:none; border-radius:12px;
}
.glass-reel__segment[data-dragging] { cursor:grabbing; }
.glass-reel__segment:focus-visible { box-shadow:0 0 0 2px #3291ff; }
.glass-reel__sizer { font-weight:500; white-space:nowrap; visibility:hidden; }
.glass-reel__rows { position:absolute; inset:0 8px; pointer-events:none; color:#737373; }
.mobile-appearance-dark .glass-reel__rows { color:#a3a3a3; }
.glass-reel__drums .glass-reel__window {
  top:calc(50% - 18px); height:36px; z-index:2; overflow:hidden;
  font-weight:500; color:var(--mobile-workspace-ink);
}
.glass-reel__row {
  position:absolute; inset-inline:0; top:50%; height:36px; margin-top:-18px; line-height:36px;
  white-space:nowrap; text-align:center; opacity:0; will-change:transform;
}
@media (prefers-reduced-motion:no-preference) {
  [data-reel-intro] .glass-reel__segment { opacity:0; }
}
.glass-reel__body {
  height:280px; position:relative; margin:auto; max-width:350px;
  mask-image:linear-gradient(transparent,#0006 23%,#000 42%,#000 58%,#0006 77%,transparent);
}
.glass-reel__body::before {
  content:''; position:absolute; inset:120px 0; pointer-events:none; border-radius:12px;
  background:color-mix(in srgb,var(--mobile-workspace-ink) 7%,transparent);
}
.glass-reel :deep(.mobile-web-wheel:first-child) { flex:1.35; }
.glass-reel :deep(.mobile-web-wheel__indicator) { box-shadow:none; }
.glass-reel :deep(.mobile-time-wheel__digits) { font-size:clamp(15px,4.5vw,18px); color:var(--mobile-workspace-ink); font-variant-numeric:tabular-nums; }
.glass-reel :deep(.mobile-time-wheel__digits--selected) { font-weight:650; }
.glass-reel :deep(.mobile-web-wheel__option) { opacity:.72; }
.glass-reel :deep(.mobile-web-wheel__option.mobile-time__option--selected) { opacity:1; }
@media (prefers-reduced-motion:no-preference) {
  .glass-reel :deep(.mobile-web-wheel__option) { transition:opacity .14s,scale .18s; }
  .glass-reel :deep(.mobile-web-wheel__option:not(.mobile-time__option--selected)) { scale:.93; }
}
/* #endif */
</style>
