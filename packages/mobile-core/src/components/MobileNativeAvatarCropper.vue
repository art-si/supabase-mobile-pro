<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { avatarCropFrame } from '../avatar-crop'
import { uploadImageSize } from '../image-prepare'
import { isLocalMediaFile } from '../native-media-file'
import MobileAction from './MobileAction.vue'
import MobileControlRow from './MobileControlRow.vue'
import MobileIcon from './MobileIcon.vue'
import { useSystemInsets } from '../system-insets'

const props = defineProps<{ src: string; maxBytes: number; notice?: string }>()
const emit = defineEmits<{ confirm: [result: { tempFilePath: string; dispose: () => void }]; cancel: [] }>()
const instance = getCurrentInstance()!
const id = 'avatar-crop-' + instance.uid
const edge = 768
const screenEdge = ref(1), zoom = ref(1), ready = ref(false), saving = ref(false), error = ref('')
const systemInsets = useSystemInsets()
const viewport = ref({ width: 0, height: 0 })
const compact = computed(() => viewport.value.height <= 450 && viewport.value.width >= 560)
const short = computed(() => viewport.value.height <= 450)
const toolsWidth = computed(() => Math.max(220, (viewport.value.width - 32) * .4))
const frameStyle = computed(() => {
  const safe = (side: string) => Math.max(0, Number.parseFloat(systemInsets.value['--mobile-safe-' + side]) || 0)
  return { ...systemInsets.value, width: viewport.value.width + 'px', height: viewport.value.height + 'px',
    paddingTop: 16 + safe('top') + 'px', paddingBottom: 16 + safe('bottom') + 'px',
    paddingLeft: 16 + safe('left') + 'px', paddingRight: 16 + safe('right') + 'px' }
})
const toolsStyle = computed(() => compact.value
  ? { width: toolsWidth.value + 'px', marginLeft: '20px' }
  : { width: '100%', marginTop: '12px' })
const stageStyle = computed(() => ({ width: screenEdge.value + 'px', height: screenEdge.value + 'px' }))
const gridPositions = computed(() => [screenEdge.value / 3, screenEdge.value * 2 / 3])
let measurement = 0
type CanvasSurface = {
  getContext(type: '2d'): CanvasRenderingContext2D | null
  createImage(): HTMLImageElement
  toDataURL(): string
}
const platform = uni as unknown as {
  env: { CACHE_PATH: string }
  createCanvasContextAsync(options: { id: string; component: typeof instance.proxy; success: (surface: CanvasSurface) => void; fail: () => void }): void
}
let surface: CanvasSurface | undefined, context: CanvasRenderingContext2D | null = null
let photo: HTMLImageElement | undefined, width = 0, height = 0, x = 0, y = 0, angle = 0, disposed = false
type Finger = { clientX: number; clientY: number }
type Gesture = { touches: ArrayLike<Finger> }
let previous: Finger | undefined, pinch = 0

function draw() {
  if (!context || !photo || !ready.value) return
  const frame = avatarCropFrame(width, height, edge, screenEdge.value, angle, zoom.value, x, y)
  x = frame.x
  y = frame.y
  context.save()
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, edge, edge)
  context.translate(frame.centerX, frame.centerY)
  context.rotate(angle * Math.PI / 180)
  context.drawImage(photo, -frame.width / 2, -frame.height / 2, frame.width, frame.height)
  context.restore()
}
function resize() {
  const { windowWidth, windowHeight } = uni.getWindowInfo()
  viewport.value = { width: windowWidth, height: windowHeight }
  const maximum = compact.value ? 320 : 480
  screenEdge.value = Math.max(1, Math.min(maximum,
    windowWidth - 32 - (compact.value ? toolsWidth.value + 20 : 0),
    windowHeight - (compact.value ? 32 : 240)))
  const revision = ++measurement
  draw()
  void nextTick().then(() => {
    if (disposed || revision !== measurement || typeof uni.createSelectorQuery !== 'function') return
    const query = uni.createSelectorQuery().in(instance.proxy!)
    query.select('.avatar-crop__workspace').boundingClientRect()
    query.select('.avatar-crop__feedback').boundingClientRect()
    query.exec((results) => {
      if (disposed || revision !== measurement) return
      const [workspace, feedback] = results as Array<{ width: number; height: number } | null>
      if (!workspace || workspace.width <= 0 || workspace.height <= 0) return
      const room = workspace.height - (feedback ? feedback.height + 8 : 0)
      screenEdge.value = Math.max(1, Math.floor(Math.min(maximum, workspace.width, room)))
      draw()
    })
  })
}
function magnify(value: number) {
  zoom.value = Math.min(4, Math.max(1, value))
  draw()
}
function rotate() { angle = (angle + 90) % 360; x = 0; y = 0; draw() }
function distance(a: Finger, b: Finger) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
function start(event: Gesture) {
  const [a, b] = Array.from(event.touches)
  previous = a
  pinch = a && b ? distance(a, b) : 0
}
function move(event: Gesture) {
  const [a, b] = Array.from(event.touches)
  if (!a || !previous || !ready.value || saving.value) return
  if (b && pinch > 0) {
    const next = distance(a, b)
    magnify(zoom.value * next / pinch)
    pinch = next
  } else if (!b) {
    x += a.clientX - previous.clientX
    y += a.clientY - previous.clientY
    draw()
  }
  previous = a
}
function cannotRead() {
  if (disposed) return
  ready.value = false
  error.value = '这张图片暂时无法读取，请返回重新选择。'
}
async function initialize() {
  resize()
  await nextTick()
  if (disposed || !isLocalMediaFile(props.src)) return cannotRead()
  try {
    const info = await uni.getImageInfo({ src: props.src })
    uploadImageSize(info.width, info.height, { maxBytes: props.maxBytes, maxPixels: 24000000, maxEdge: 2048 })
    if (disposed) return
    width = info.width
    height = info.height
    platform.createCanvasContextAsync({ id, component: instance.proxy, fail: cannotRead, success(value) {
      if (disposed) return
      surface = value
      context = value.getContext('2d')
      if (!context) return cannotRead()
      context.canvas.width = edge
      context.canvas.height = edge
      photo = value.createImage()
      photo.onload = () => { if (!disposed) { ready.value = true; draw() } }
      photo.onerror = cannotRead
      photo.src = props.src
    } })
  } catch { cannotRead() }
}
function confirm() {
  if (!surface || !ready.value || saving.value) return
  saving.value = true
  error.value = ''
  let remove: (() => void) | undefined
  try {
    const prefix = 'data:image/png;base64,'
    const encoded = surface.toDataURL()
    if (!encoded.startsWith(prefix) || encoded.length <= prefix.length || encoded.length - prefix.length > Math.ceil(props.maxBytes / 3) * 4)
      throw new Error('Invalid crop export')
    const path = platform.env.CACHE_PATH + '/avatar-' + id + '-' + Date.now() + '.png'
    const files = uni.getFileSystemManager()
    remove = () => files.unlink({ filePath: path, fail: () => {} })
    const dispose = remove
    files.writeFile({ filePath: path, data: encoded.slice(prefix.length), encoding: 'base64',
      success() { if (disposed) dispose(); else emit('confirm', { tempFilePath: path, dispose }) },
      fail() { dispose(); if (!disposed) { saving.value = false; error.value = '头像暂时无法保存，请重试。' } }
    })
  } catch {
    remove?.()
    saving.value = false
    error.value = '头像暂时无法保存，请重试。'
  }
}
watch([systemInsets, ready, error], resize, { flush: 'post' })
onMounted(() => { void initialize() })
onBeforeUnmount(() => {
  disposed = true
  measurement++
  if (photo) { photo.onload = null; photo.onerror = null }
})
</script>

<template>
  <view class="avatar-crop" :class="{ 'avatar-crop--compact': compact }" :style="frameStyle">
    <view v-if="!short" class="avatar-crop__heading">
      <text class="avatar-crop__title" role="heading" aria-level="2">调整头像</text>
      <text class="avatar-crop__hint avatar-crop__hint--heading">拖动照片或双指缩放，调整头像位置</text>
      <text v-if="notice" class="avatar-crop__hint avatar-crop__hint--heading" role="status">{{ notice }}</text>
    </view>
    <view class="avatar-crop__workspace">
      <view class="avatar-crop__stage" :style="stageStyle" @touchstart="start" @touchmove.stop.prevent="move" @touchend="start" @touchcancel="start">
        <canvas :id="id" type="2d" :style="stageStyle" aria-label="头像裁剪区域" />
        <view class="avatar-crop__border" :style="stageStyle" aria-hidden="true" />
        <template v-for="position in gridPositions" :key="position">
          <view class="avatar-crop__grid-v" :style="{ left: position + 'px', height: screenEdge + 'px' }" aria-hidden="true" />
          <view class="avatar-crop__grid-h" :style="{ top: position + 'px', width: screenEdge + 'px' }" aria-hidden="true" />
        </template>
      </view>
      <text v-if="error" class="avatar-crop__feedback" role="alert">{{ error }}</text>
      <text v-else-if="!ready" class="avatar-crop__feedback" role="status">正在读取照片…</text>
    </view>
    <view class="avatar-crop__tools" :style="toolsStyle">
      <view class="avatar-crop__zoom">
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" variant="icon" aria-label="缩小照片" :disabled="!ready || saving || zoom <= 1" @click="magnify(zoom - .25)"><text class="avatar-crop__minus" aria-hidden="true">−</text></MobileAction></view>
        <view class="avatar-crop__zoom-cell avatar-crop__zoom-value"><text class="avatar-crop__zoom-label" role="status">{{ Math.round(zoom * 100) }}%</text></view>
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" variant="icon" aria-label="放大照片" :disabled="!ready || saving || zoom >= 4" @click="magnify(zoom + .25)"><MobileIcon name="add" :size="20" color="#ffffff" /></MobileAction></view>
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" variant="icon" aria-label="旋转头像" :disabled="!ready || saving" @click="rotate"><MobileIcon name="refresh" :size="22" color="#ffffff" /></MobileAction></view>
      </view>
      <view class="avatar-crop__actions"><MobileControlRow :field-basis="104" :action-basis="104" :field-grow="1" :action-grow="1" :gap="12" stretch>
        <MobileAction class="avatar-crop__button avatar-crop__cancel" @click="emit('cancel')"><text class="avatar-crop__label">取消</text></MobileAction>
        <template #action><MobileAction class="primary avatar-crop__button" :disabled="!ready || saving" @click="confirm"><text class="avatar-crop__label avatar-crop__label--confirm">{{ saving ? '正在保存…' : '使用头像' }}</text></MobileAction></template>
      </MobileControlRow></view>
    </view>
  </view>
</template>

<style scoped>
.avatar-crop { position: fixed; top: 0; left: 0; z-index: 501; box-sizing: border-box; display: flex; flex-direction: column; align-items: stretch; background-color: #080a0c; }
.avatar-crop.avatar-crop--compact { flex-direction: row; }
.avatar-crop__heading { display: flex; flex-direction: column; align-items: stretch; margin-bottom: 12px; }
.avatar-crop__title { width: 100%; color: #ffffff; font-size: var(--mobile-type-subtitle, 18px); font-weight: 650; line-height: 1.4; text-align: center; }
.avatar-crop__hint { color: #ffffff; font-size: var(--mobile-type-label, 14px); font-weight: 400; line-height: 1.4; text-align: center; }
.avatar-crop__hint--heading { width: 100%; margin-top: 6px; }
.avatar-crop__workspace { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; align-items: center; justify-content: center; }
.avatar-crop__stage { position: relative; flex-shrink: 0; }
.avatar-crop__border { position: absolute; top: 0; left: 0; box-sizing: border-box; border: 1px solid #ffffff99; }
.avatar-crop__grid-v { position: absolute; top: 0; width: 1px; background-color: #ffffff55; }
.avatar-crop__grid-h { position: absolute; left: 0; height: 1px; background-color: #ffffff55; }
.avatar-crop__feedback { color: #ffffff; font-size: var(--mobile-type-body, 16px); line-height: 1.5; text-align: center; margin-top: 8px; }
.avatar-crop__tools { display: flex; flex-direction: column; justify-content: center; }
.avatar-crop__zoom { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: center; margin: -6px; }
.avatar-crop__zoom-cell { padding: 6px; flex-shrink: 0; }
.avatar-crop__zoom-value { min-height: 48px; justify-content: center; }
.avatar-crop__zoom-label { color: #ffffff; font-size: var(--mobile-type-body, 16px); line-height: 1.5; text-align: center; }
.avatar-crop__minus { color: #ffffff; font-size: var(--mobile-type-body, 16px); font-weight: 400; line-height: 1.5; }
.avatar-crop__zoom-button.mobile-action { width: 48px; height: 48px; min-width: 48px; padding: 0; border-radius: 24px; background-color: #ffffff20; }
.avatar-crop__actions { width: 100%; max-width: 480px; align-self: center; margin-top: 12px; }
.avatar-crop__button.mobile-action { width: 100%; min-height: 48px; padding: 10px 12px; border-radius: 12px; }
.avatar-crop__cancel.mobile-action { background-color: #ffffff20; }
.avatar-crop__label { color: #ffffff; font-size: var(--mobile-type-action, 15px); line-height: 1.45; font-weight: 650; text-align: center; }
.avatar-crop__label.avatar-crop__label--confirm { color: var(--mobile-workspace-on-accent, #ffffff); }
</style>
