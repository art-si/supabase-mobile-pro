<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { avatarCropFrame } from '../avatar-crop'
import { uploadImageSize } from '../image-prepare'
import { isLocalMediaFile } from '../native-media-file'
import MobileAction from './MobileAction.vue'

const props = defineProps<{ src: string; maxBytes: number; notice?: string }>()
const emit = defineEmits<{ confirm: [result: { tempFilePath: string; dispose: () => void }]; cancel: [] }>()
const instance = getCurrentInstance()!
const id = 'avatar-crop-' + instance.uid
const edge = 768
const screenEdge = ref(1), zoom = ref(1), ready = ref(false), saving = ref(false), error = ref('')
const stageStyle = computed(() => ({ width: screenEdge.value + 'px', height: screenEdge.value + 'px' }))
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
  screenEdge.value = Math.max(1, Math.min(480, windowWidth - 32, windowHeight - 230))
  draw()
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
onMounted(() => { uni.onWindowResize(resize); void initialize() })
onBeforeUnmount(() => {
  disposed = true
  uni.offWindowResize(resize)
  if (photo) { photo.onload = null; photo.onerror = null }
})
</script>

<template>
  <view class="avatar-crop">
    <text class="avatar-crop__title" role="heading" aria-level="2">调整头像</text>
    <text class="avatar-crop__hint">拖动照片或双指缩放，调整头像位置</text>
    <text v-if="notice" class="avatar-crop__hint" role="status">{{ notice }}</text>
    <view class="avatar-crop__stage">
      <canvas :id="id" type="2d" :style="stageStyle" aria-label="头像裁剪区域" @touchstart="start" @touchmove.stop.prevent="move" @touchend="start" @touchcancel="start" />
    </view>
    <text v-if="error" class="avatar-crop__hint" role="alert">{{ error }}</text>
    <view class="avatar-crop__tools">
      <MobileAction class="avatar-crop__control" :disabled="!ready || saving || zoom <= 1" @click="magnify(zoom - .25)">缩小</MobileAction>
      <text class="avatar-crop__hint">{{ Math.round(zoom * 100) }}%</text>
      <MobileAction class="avatar-crop__control" :disabled="!ready || saving || zoom >= 4" @click="magnify(zoom + .25)">放大</MobileAction>
      <MobileAction class="avatar-crop__control" :disabled="!ready || saving" @click="rotate">旋转</MobileAction>
    </view>
    <view class="avatar-crop__actions">
      <MobileAction class="avatar-crop__button avatar-crop__control" @click="emit('cancel')">取消</MobileAction>
      <MobileAction class="primary avatar-crop__button" :disabled="!ready || saving" @click="confirm">{{ saving ? '正在保存…' : '使用头像' }}</MobileAction>
    </view>
  </view>
</template>

<style scoped>
.avatar-crop { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 501; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px; padding-top: var(--mobile-safe-top, 16px); padding-bottom: var(--mobile-safe-bottom, 16px); background-color: #101217; }
.avatar-crop__title { color: #ffffff; font-size: var(--mobile-type-subtitle, 20px); font-weight: 600; text-align: center; }
.avatar-crop__hint { color: #e1e6ee; font-size: var(--mobile-type-label, 14px); text-align: center; }
.avatar-crop__stage { flex: 1; min-height: 0; align-items: center; justify-content: center; }
.avatar-crop__tools, .avatar-crop__actions { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 8px; }
.avatar-crop__actions { width: 100%; }
.avatar-crop__control { background-color: #292f39; color: #ffffff; border-radius: 12px; min-height: 48px; padding: 8px 12px; }
.avatar-crop__button { flex: 1; min-height: 48px; }
</style>
