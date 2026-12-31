<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { swipeOptions as messages } from '../../../../utils/glass/models/glass-swipe-examples'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileGlassCard from '../../surfaces/MobileGlassCard/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'

const props = defineProps<{ preview?: boolean }>()
const emit = defineEmits<{ action: [label:string] }>()
const removed = defineModel<string[]>({ required:true })
const glass = useControlGlass()
const motion = computed(() => glass.value && bindGlass('', '', false) !== 0)
const actions = props.preview ? ['已读','移除'] : ['归档','清除']
const opened = ref('')
const exiting = ref('')
const dragging = ref('')
const offset = ref(0)
const extent = 136
let timer: ReturnType<typeof setTimeout> | undefined
type Touch = { touches:ArrayLike<{ clientX:number; clientY:number }> }
let origin: { id:string; x:number; y:number; start:number } | undefined
let ignoreTapUntil = 0
function cancel() {
  origin = undefined
  dragging.value = ''
}
function start(id:string, event:Touch) {
  cancel()
  if (event.touches.length !== 1 || exiting.value) return
  if (opened.value !== id) opened.value = ''
  const p = event.touches[0]
  origin = { id, x:p.clientX, y:p.clientY, start:opened.value ? extent : 0 }
}
function move(event:Touch) {
  if (!origin || event.touches.length !== 1) return cancel()
  const p = event.touches[0]
  const x = origin.x - p.clientX, y = Math.abs(p.clientY - origin.y)
  if (!dragging.value) {
    if (Math.max(Math.abs(x), y) < 6) return
    if (y >= Math.abs(x)) return cancel()
    dragging.value = origin.id
  }
  offset.value = Math.max(0, Math.min(extent, origin.start + x))
}
function end() {
  if (dragging.value) {
    opened.value = offset.value > extent / 2 ? dragging.value : ''
    ignoreTapUntil = Date.now() + 300
  }
  cancel()
}
function toggle(id:string) {
  if (Date.now() >= ignoreTapUntil && !exiting.value) opened.value = opened.value === id ? '' : id
}
function position(id:string) {
  const drag = dragging.value === id
  const shift = drag ? offset.value : opened.value === id ? extent : 0
  return { transform:'translateX(-' + shift + 'px)', transitionDuration:drag || !motion.value ? '0ms' : '260ms' }
}
function choose(id:string, label:string) {
  if (opened.value !== id || exiting.value || Date.now() < ignoreTapUntil) return
  opened.value = ''
  if (props.preview) emit('action', label)
  if (label === '已读') return
  removed.value = [...removed.value, id]
  if (!motion.value) return
  exiting.value = id
  timer = setTimeout(() => { exiting.value = '' }, 310)
}
function restore() {
  opened.value = ''
  removed.value = []
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <view class="inbox">
    <view v-for="item in messages" :key="item.id">
      <view v-if="!removed.includes(item.id) || exiting === item.id" class="window" :class="{ 'window--exiting':exiting === item.id }">
        <view class="track" :style="position(item.id)" @touchstart="start(item.id,$event)" @touchmove="move" @touchend="end" @touchcancel="cancel">
          <MobileGlassCard class="mail">
            <view class="line">
              <view class="copy">
                <text class="title">{{ item.title }}</text>
                <text class="description">{{ item.description }}</text>
              </view>
              <MobileAction variant="icon" :aria-expanded="opened === item.id"
                :aria-label="(opened === item.id ? '隐藏操作: ' : '显示操作: ') + item.title" @click="toggle(item.id)">
                <MobileIcon name="menu" size="20px" />
              </MobileAction>
            </view>
          </MobileGlassCard>
          <view v-if="opened === item.id || dragging === item.id" class="actions">
            <MobileAction v-for="(label,i) in actions" :key="label" class="button" :class="{ 'button--remove':i === 1 }"
              :aria-label="label" @click="choose(item.id,label)">
              <text class="word" :class="{ 'word--remove':i === 1 }">{{ label }}</text>
            </MobileAction>
          </view>
        </view>
      </view>
    </view>
    <MobileAction v-if="removed.length && !exiting" class="restore" @click="restore">
      <text class="word">{{ preview ? '恢复列表' : '还原演示' }}</text>
    </MobileAction>
  </view>
</template>

<style scoped>
.inbox { width:100%; }
.window { overflow:hidden; width:100%; border-radius:22px; margin-bottom:12px; transition-property:opacity,transform; transition-duration:300ms; transition-timing-function:ease-in; }
.window--exiting { opacity:0; transform:translateX(48px) scale(.15); }
.track,.line,.actions { flex-direction:row; align-items:center; }
.track { width:100%; transition-property:transform; transition-timing-function:ease-out; }
.mail { width:100%; flex-shrink:0; border-radius:22px; padding:12px; }
.copy { flex:1; min-width:0; }
.title { color:var(--mobile-workspace-ink); font-size:15px; font-weight:600; line-height:22px; }
.description { color:var(--mobile-workspace-muted); font-size:13px; line-height:20px; margin-top:3px; }
.actions { width:136px; flex-shrink:0; }
.button.mobile-action { width:60px; margin-left:8px; min-height:56px; padding:0; border-radius:22px; background-color:var(--mobile-workspace-surface); }
.button--remove.mobile-action { background-color:#ee9aa8; border-radius:14px; }
.word { color:var(--mobile-workspace-ink); font-size:14px; font-weight:600; }
.word--remove { color:#4a0d20; }
.restore.mobile-action { align-self:center; min-height:44px; padding:0 14px; border-radius:24px; background-color:var(--mobile-workspace-surface); }
</style>
