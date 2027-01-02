<script setup lang="ts">
import { computed, getCurrentInstance, inject, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { avatarCropFrame } from '../../../../utils/media/images/avatar-crop'
import { uploadImageSize } from '../../../../utils/media/images/image-prepare'
import { isLocalMediaFile, nativeMediaCachePath, readLocalMediaSize } from '../../../../utils/media/native-media-file'
// #ifndef MP-WEIXIN
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileControlRow from '../../../forms/MobileControlRow/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #endif
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { systemInsetsKey, useSystemInsets } from '../../../../composables/layout/system-insets'
// #ifdef MP-WEIXIN
import { systemIsDark } from '../../../../utils/appearance/system-appearance'
// #endif

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const inlineActions = inject('mobile-inline-actions', false)
// #ifndef MP-WEIXIN
const toolMaterial = inlineActions ? undefined : 'clear'
const glass = useControlGlass()
const buttonShape = computed(() => glass.value && !inlineActions ? { borderRadius: '999px' } : undefined)
// #endif

const props = defineProps<{ src: string; maxBytes: number; notice?: string }>()
const emit = defineEmits<{ confirm: [result: { tempFilePath: string; dispose: () => void }]; cancel: [] }>()
const instance = getCurrentInstance()!
const id = 'avatar-crop-' + instance.uid
const edge = 768
const screenEdge = ref(1), zoom = ref(1), ready = ref(false), saving = ref(false), error = ref('')
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
// #ifdef APP && VUE3-VAPOR
// As on the web, the full-screen photo editor stays dark in light mode.
// Scope the glass lighting to its own controls without changing the page.
provide(systemInsetsKey, computed(() => ({
  ...systemInsets.value,
  '--mobile-glass-track': '#34353b',
  '--mobile-workspace-surface': '#333333'
})))
// #endif
// #ifdef MP-WEIXIN
const cropPage = getCurrentPages().at(-1)
function updateNavigationBar(cropping: boolean) {
  if (getCurrentPages().at(-1) !== cropPage) return
  const dark = cropping || systemIsDark()
  uni.setNavigationBarColor({
    frontColor: dark ? '#ffffff' : '#000000',
    backgroundColor: dark ? '#080a0c' : '#ffffff',
    fail: () => {} // Older hosts can keep their default chrome without blocking crop.
  })
}
// #endif
const viewport = ref({ width: 0, height: 0 })
const compact = computed(() => viewport.value.height <= 450 && viewport.value.width >= 560)
const short = computed(() => viewport.value.height <= 450)
const toolsWidth = computed(() => Math.max(220, (viewport.value.width - 32) * .4))
const frameStyle = computed(() => {
  const dimensions = { ...systemInsets.value, width: viewport.value.width + 'px', height: viewport.value.height + 'px' }
  // #ifdef MP-WEIXIN
  return {
    ...dimensions,
    paddingTop: 'calc(var(--mobile-capsule-top, 48px) + 8px)',
    paddingRight: 'max(16px, var(--mobile-safe-right, 0px))',
    paddingBottom: 'calc(16px + var(--mobile-safe-bottom, 0px))',
    paddingLeft: 'max(16px, var(--mobile-safe-left, 0px))'
  }
  // #endif
  // #ifndef MP-WEIXIN
  const safe = (side: string) => Math.max(0, Number.parseFloat(systemInsets.value['--mobile-safe-' + side]) || 0)
  return { ...dimensions, backgroundColor: '#080a0c',
    paddingTop: 16 + safe('top') + 'px', paddingBottom: 16 + safe('bottom') + 'px',
    paddingLeft: 16 + safe('left') + 'px', paddingRight: 16 + safe('right') + 'px' }
  // #endif
})
const toolsStyle = computed(() => compact.value
  ? { width: toolsWidth.value + 'px', marginLeft: '20px' }
  : { width: '100%', marginTop: short.value ? '6px' : '12px' })
const stageStyle = computed(() => ({ width: screenEdge.value + 'px', height: screenEdge.value + 'px' }))
// #ifdef APP-ANDROID
const pixelRatio = ref(uni.getWindowInfo().pixelRatio || 1)
// Android Vapor can crash when a canvas attaches to a newly presented
// overlay. Keep a native photograph in a clipped layer instead. Only that
// layer is exported – the grid and the controls are siblings.
type ImageFile = { tempFilePath: string }
type PhotoLayer = { takeSnapshot(options: { success: (file: ImageFile) => void; fail: (error: unknown) => void }): void }
const cropLayer = ref<PhotoLayer>()
const photoSrc = ref('')
const layerEdge = computed(() => Math.max(screenEdge.value, Math.ceil(edge / pixelRatio.value)))
const layerStyle = computed(() => {
  const size = layerEdge.value
  const offset = (screenEdge.value - size) / 2 + 'px'
  return { position: 'absolute' as const, width: size + 'px', height: size + 'px', left: offset, top: offset,
    backgroundColor: '#ffffff', overflow: 'hidden' as const, transform: 'scale(' + screenEdge.value / size + ')' }
})
const photoStyle = ref({ width: '1px', height: '1px', left: '0px', top: '0px', transform: 'rotate(0deg)' })
// #endif
// #ifndef MP-WEIXIN
const gridPositions = computed(() => [screenEdge.value / 3, screenEdge.value * 2 / 3])
// #endif
let measurement = 0
// #ifdef APP-HARMONY
let canvasPixelRatio = 1
// #endif
// #ifndef APP-ANDROID
type CanvasSurface = {
  getContext(type: '2d'): CanvasRenderingContext2D | null
  createImage(): HTMLImageElement
  toDataURL(type?: string, quality?: number): string
}
// #ifdef MP-WEIXIN
type WeixinCanvas = CanvasSurface & { width: number; height: number }
declare const wx: {
  canvasToTempFilePath(options: {
    canvas: CanvasSurface
    destWidth: number
    destHeight: number
    fileType: 'jpg'
    quality: number
    success: (result: { tempFilePath: string }) => void
    fail: () => void
  }): void
}
// #endif
// #ifndef MP-WEIXIN
const platform = uni as unknown as {
  env: { CACHE_PATH: string }
  createCanvasContextAsync(options: { id: string; component: typeof instance.proxy; success: (surface: CanvasSurface) => void; fail: () => void }): void
}
// #endif
let surface: CanvasSurface | undefined, context: CanvasRenderingContext2D | null = null
let photo: HTMLImageElement | undefined
// #endif
let width = 0, height = 0, x = 0, y = 0, angle = 0, disposed = false
type Finger = { clientX: number; clientY: number }
type Gesture = { touches: ArrayLike<Finger>; changedTouches?: ArrayLike<Finger> }
type CropBox = { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } }
const stage = ref<CropBox>()
// #ifdef APP-ANDROID
const workspace = ref<CropBox>(), feedback = ref<CropBox>()
let layoutTask: ReturnType<typeof setTimeout> | undefined
// #endif
let tapOrigin: Finger | undefined
let previous: Finger | undefined, pinch = 0

function draw() {
  // #ifdef APP-ANDROID
  if (!width || !height) return
  // #endif
  // #ifndef APP-ANDROID
  if (!ready.value) return
  // #endif
  let renderEdge = edge
  // #ifdef APP-ANDROID
  renderEdge = layerEdge.value
  // #endif
  // #ifdef APP-HARMONY
  // The backing store follows the layout size in device pixels on Harmony.
  renderEdge = Math.max(1, Math.round(screenEdge.value * canvasPixelRatio))
  // #endif
  const frame = avatarCropFrame(width, height, renderEdge, screenEdge.value, angle, zoom.value, x, y)
  x = frame.x
  y = frame.y
  // #ifdef APP-ANDROID
  // Keep the decoder size stable while zooming and dragging. The shared
  // frame has already clamped the centre against the rotated photo edges.
  const w = frame.width / zoom.value, h = frame.height / zoom.value
  photoStyle.value = {
    width: w + 'px', height: h + 'px', left: frame.centerX - w / 2 + 'px', top: frame.centerY - h / 2 + 'px',
    transform: 'rotate(' + angle + 'deg) scale(' + zoom.value + ')'
  }
  // #endif
  // #ifndef APP-ANDROID
  if (!context || !photo) return
  context.save()
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, renderEdge, renderEdge)
  context.translate(frame.centerX, frame.centerY)
  context.rotate(angle * Math.PI / 180)
  context.drawImage(photo, -frame.width / 2, -frame.height / 2, frame.width, frame.height)
  context.restore()
  // #ifdef MP-WEIXIN
  if (!saving.value) drawGuides(context)
  // #endif
  // #endif
}
// #ifdef MP-WEIXIN
function drawGuides(canvas: CanvasRenderingContext2D) {
  // The native canvas can cover sibling views in the WeChat renderer.
  if (screenEdge.value < 3) return
  const pixel = edge / screenEdge.value
  canvas.save()
  canvas.beginPath()
  canvas.rect(pixel, pixel, edge - 2 * pixel, edge - 2 * pixel)
  for (const position of [edge / 3, edge * 2 / 3]) {
    canvas.moveTo(position, 0)
    canvas.lineTo(position, edge)
    canvas.moveTo(0, position)
    canvas.lineTo(edge, position)
  }
  canvas.lineWidth = 2 * pixel
  canvas.strokeStyle = 'rgba(0, 0, 0, .32)'
  canvas.stroke()
  canvas.lineWidth = pixel
  canvas.strokeStyle = 'rgba(255, 255, 255, .72)'
  canvas.stroke()
  canvas.restore()
}
// #endif
function resize() {
  const windowInfo = uni.getWindowInfo()
  const { windowWidth, windowHeight } = windowInfo
  // #ifdef APP-ANDROID
  pixelRatio.value = windowInfo.pixelRatio || 1
  // #endif
  // #ifdef APP-HARMONY
  canvasPixelRatio = windowInfo.pixelRatio || 1
  // #endif
  viewport.value = { width: windowWidth, height: windowHeight }
  const maximum = compact.value ? 320 : 480
  screenEdge.value = Math.max(1, Math.min(maximum,
    windowWidth - 32 - (compact.value ? toolsWidth.value + 20 : 0),
    windowHeight - (compact.value ? 32 : 240)))
  const revision = ++measurement
  draw()
  // #ifdef APP-ANDROID
  // Avoid registering multiple page render listeners while the cropper
  // is mounting. Coalesce resize requests and read only this overlay.
  clearTimeout(layoutTask)
  layoutTask = setTimeout(() => {
    if (disposed || revision !== measurement) return
    const box = workspace.value?.getBoundingClientRect?.()
    if (!box || box.width <= 0 || box.height <= 0) return
    const message = feedback.value?.getBoundingClientRect?.()
    const room = box.height - (message ? message.height + 8 : 0)
    screenEdge.value = Math.max(1, Math.floor(Math.min(maximum, box.width, room)))
  }, 16)
  // #endif
  // #ifndef APP-ANDROID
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
  // #endif
}
function magnify(value: number) {
  zoom.value = Math.min(4, Math.max(1, value))
  draw()
}
function rotate() { angle = (angle + 90) % 360; x = 0; y = 0; draw() }
function distance(a: Finger, b: Finger) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
function start(event: Gesture) {
  const [a, b] = Array.from(event.touches)
  tapOrigin = a && !previous && !b && ready.value ? a : undefined
  previous = a
  pinch = a && b ? distance(a, b) : 0
}
function end(event: Gesture) {
  const origin = tapOrigin, point = event.changedTouches?.[0] ?? previous
  start(event)
  if (!origin || !point || saving.value || distance(origin, point) > 3) return
  const box = stage.value?.getBoundingClientRect?.()
  if (!box || box.width <= 0 || box.height <= 0) return
  x += box.left + box.width / 2 - point.clientX
  y += box.top + box.height / 2 - point.clientY
  draw()
}
function move(event: Gesture) {
  const [a, b] = Array.from(event.touches)
  if (!a || !previous || !ready.value || saving.value) return
  if (b || (tapOrigin && distance(tapOrigin, a) > 3)) tapOrigin = undefined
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
// #ifdef APP-ANDROID
function imageLoaded() {
  if (disposed) return
  ready.value = true
  draw()
}
// #endif
// #ifndef APP-ANDROID
function loadPhoto(value: CanvasSurface) {
  if (disposed) return
  surface = value
  context = value.getContext('2d')
  if (!context) return cannotRead()
  // #ifdef MP-WEIXIN
  const canvas = value as WeixinCanvas
  canvas.width = edge
  canvas.height = edge
  // #endif
  // #ifndef MP-WEIXIN
  // #ifndef APP-HARMONY
  context.canvas.width = edge
  context.canvas.height = edge
  // #endif
  // #endif
  photo = value.createImage()
  photo.onload = () => {
    if (disposed) return
    // #ifdef MP-WEIXIN
    // Draw with the decoded dimensions, including any orientation applied by the host.
    width = photo?.width || width
    height = photo?.height || height
    // #endif
    ready.value = true
    draw()
  }
  photo.onerror = cannotRead
  photo.src = props.src
}
// #endif
async function initialize() {
  resize()
  // #ifndef APP-ANDROID
  await nextTick()
  // #endif
  if (disposed || !isLocalMediaFile(props.src)) return cannotRead()
  try {
    // Vapor returns void for the callback-based media API.
    const info = await new Promise<UniApp.GetImageInfoSuccessData>((resolve, reject) => {
      uni.getImageInfo({ src: props.src, success: resolve, fail: reject })
    })
    if (disposed) return
    uploadImageSize(info.width, info.height, { maxBytes: props.maxBytes, maxPixels: 24000000, maxEdge: 2048 })
    width = info.width
    height = info.height
    // #ifdef APP-ANDROID
    draw()
    photoSrc.value = props.src
    // #endif
    // #ifdef MP-WEIXIN
    uni.createSelectorQuery().in(instance.proxy!).select('#' + id).fields({ node: true }, (result) => {
      const canvas = (result as { node?: WeixinCanvas } | null)?.node
      if (!canvas) return cannotRead()
      try { loadPhoto(canvas) } catch { cannotRead() }
    }).exec()
    // #endif
    // #ifndef APP-ANDROID
    // #ifndef MP-WEIXIN
    platform.createCanvasContextAsync({ id, component: instance.proxy, fail: cannotRead, success: loadPhoto })
    // #endif
    // #endif
  } catch { cannotRead() }
}
function cannotSave() {
  if (disposed) return
  saving.value = false
  error.value = '保存失败，请重试。'
  // #ifdef MP-WEIXIN
  draw()
  // #endif
}
// #ifdef APP-ANDROID
async function exportPhoto(layer: PhotoLayer) {
  const files = uni.getFileSystemManager()
  const remove = (path: string) => { if (path) files.unlink({ filePath: path, fail() {} }) }
  let snapshot = '', output = ''
  try {
    const raw = await new Promise<ImageFile>((success, fail) => layer.takeSnapshot({ success, fail }))
    snapshot = raw.tempFilePath
    if (disposed) return
    if (!snapshot) throw new Error('Missing crop layer')
    const encoded = await new Promise<ImageFile>((success, fail) => uni.compressImage({
      src: snapshot, compressedWidth: edge, compressedHeight: edge, quality: 88, success, fail
    }))
    output = encoded.tempFilePath
    if (snapshot === output) snapshot = ''
    if (disposed) return
    if (!output) throw new Error('Missing crop export')
    const size = await new Promise<number>((success, fail) => readLocalMediaSize(uni, output, success, fail))
    if (disposed) return
    if (!(size > 0 && size <= props.maxBytes)) throw new Error('Invalid crop export')
    const tempFilePath = output
    output = ''
    emit('confirm', { tempFilePath, dispose: () => remove(tempFilePath) })
  } catch {
    cannotSave()
  } finally {
    remove(snapshot)
    remove(output)
  }
}
// #endif
function confirm() {
  if (!ready.value || saving.value) return
  // #ifndef APP-ANDROID
  if (!surface) return
  // #endif
  saving.value = true
  error.value = ''
  // #ifdef APP-ANDROID
  if (cropLayer.value) void exportPhoto(cropLayer.value)
  else cannotSave()
  // #endif
  // #ifdef MP-WEIXIN
  try {
    draw()
    wx.canvasToTempFilePath({
      canvas: surface, destWidth: edge, destHeight: edge, fileType: 'jpg', quality: .88,
      success({ tempFilePath }) {
        if (!tempFilePath) return cannotSave()
        const dispose = () => uni.getFileSystemManager().unlink({ filePath: tempFilePath, fail: () => {} })
        if (disposed) dispose()
        else emit('confirm', { tempFilePath, dispose })
      },
      fail: cannotSave
    })
  } catch { cannotSave() }
  // #endif
  // #ifndef APP-ANDROID
  // #ifndef MP-WEIXIN
  let remove: (() => void) | undefined
  try {
    const encoded = surface.toDataURL()
    const jpeg = encoded.startsWith('data:image/jpeg;base64,')
    const prefix = jpeg ? 'data:image/jpeg;base64,' : 'data:image/png;base64,'
    if (!encoded.startsWith(prefix) || encoded.length <= prefix.length || encoded.length - prefix.length > Math.ceil(props.maxBytes / 3) * 4)
      throw new Error('Invalid crop export')
    const path = nativeMediaCachePath(platform.env.CACHE_PATH, `avatar-${id}-${Date.now()}.${jpeg ? 'jpg' : 'png'}`)
    const files = uni.getFileSystemManager()
    remove = () => files.unlink({ filePath: path, fail: () => {} })
    const dispose = remove
    files.writeFile({ filePath: path, data: encoded.slice(prefix.length), encoding: 'base64',
      success() { if (disposed) dispose(); else emit('confirm', { tempFilePath: path, dispose }) },
      fail() { dispose(); cannotSave() }
    })
  } catch {
    remove?.()
    cannotSave()
  }
  // #endif
  // #endif
}
watch([systemInsets, ready, error], resize, { flush: 'post' })
// #ifdef APP-HARMONY || APP-ANDROID
watch(screenEdge, draw, { flush: 'post' })
// #endif
onMounted(() => {
  // #ifdef MP-WEIXIN
  updateNavigationBar(true)
  // #endif
  void initialize()
})
onBeforeUnmount(() => {
  // #ifdef MP-WEIXIN
  updateNavigationBar(false)
  // #endif
  disposed = true
  measurement++
  // #ifdef APP-ANDROID
  clearTimeout(layoutTask)
  // #endif
  // #ifndef APP-ANDROID
  if (photo) { photo.onload = null; photo.onerror = null }
  // #endif
})
</script>

<template>
  <view class="avatar-crop" :class="{ 'avatar-crop--compact': compact, 'avatar-crop--short': short && !compact }" :style="frameStyle">
    <view v-if="!short" class="avatar-crop__heading">
      <text class="avatar-crop__title" role="heading" aria-level="2">调整头像</text>
      <text class="avatar-crop__hint avatar-crop__hint--heading">拖动照片或双指缩放，调整头像位置</text>
      <text v-if="notice" class="avatar-crop__hint avatar-crop__hint--heading" role="status">{{ notice }}</text>
    </view>
    <view ref="workspace" class="avatar-crop__workspace">
      <view ref="stage" class="avatar-crop__stage" :style="stageStyle" @touchstart="start" @touchmove.stop.prevent="move" @touchend="end" @touchcancel="start">
        <!-- #ifdef APP-ANDROID -->
        <view ref="cropLayer" :style="layerStyle" :flatten="false" aria-label="头像裁剪区域">
          <image v-if="photoSrc" :src="photoSrc" mode="scaleToFill" style="position: absolute" :style="photoStyle" @load="imageLoaded" @error="cannotRead" />
        </view>
        <!-- #endif -->
        <!-- #ifndef APP-ANDROID -->
        <canvas :id="id" type="2d" :style="stageStyle" aria-label="头像裁剪区域" />
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <view class="avatar-crop__border" :style="stageStyle" aria-hidden="true" />
        <template v-for="position in gridPositions" :key="position">
          <view class="avatar-crop__grid-v" :style="{ left: position + 'px', height: screenEdge + 'px' }" aria-hidden="true" />
          <view class="avatar-crop__grid-h" :style="{ top: position + 'px', width: screenEdge + 'px' }" aria-hidden="true" />
        </template>
        <!-- #endif -->
      </view>
      <text v-if="error" ref="feedback" class="avatar-crop__feedback" role="alert">{{ error }}</text>
      <text v-else-if="!ready" ref="feedback" class="avatar-crop__feedback" role="status">正在读取照片…</text>
    </view>
    <view class="avatar-crop__tools" :style="toolsStyle">
      <!-- #ifdef MP-WEIXIN -->
      <view class="avatar-crop__zoom">
        <button class="mobile-action avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" aria-label="缩小照片" :disabled="!ready || saving || zoom <= 1"
          hover-class="mobile-action--pressed" @click="magnify(zoom - .25)"><text class="avatar-crop__minus" aria-hidden="true">−</text></button>
        <text class="avatar-crop__zoom-label" role="status">{{ Math.round(zoom * 100) }}%</text>
        <button class="mobile-action avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" aria-label="放大照片" :disabled="!ready || saving || zoom >= 4"
          hover-class="mobile-action--pressed" @click="magnify(zoom + .25)"><MobileIcon name="add" :size="20" color="#ffffff" /></button>
        <button class="mobile-action avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" aria-label="旋转头像" :disabled="!ready || saving"
          hover-class="mobile-action--pressed" @click="rotate"><MobileIcon name="refresh" :size="22" color="#ffffff" /></button>
      </view>
      <view class="avatar-crop__actions">
        <button class="mobile-action avatar-crop__button avatar-crop__cancel" :class="{ 'avatar-crop__surface': !inlineActions }" hover-class="mobile-action--pressed" @click="emit('cancel')">
          <text class="avatar-crop__label">取消</text>
        </button>
        <button class="mobile-action primary avatar-crop__button" :disabled="!ready || saving" hover-class="mobile-action--pressed" @click="confirm">
          <text class="avatar-crop__label avatar-crop__label--confirm">{{ saving ? '正在保存…' : '使用头像' }}</text>
        </button>
      </view>
      <!-- #endif -->
      <!-- #ifndef MP-WEIXIN -->
      <view class="avatar-crop__zoom">
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" :variant="inlineActions ? 'link' : 'icon'" :glass-material="toolMaterial" aria-label="缩小照片" :disabled="!ready || saving || zoom <= 1" @click="magnify(zoom - .25)"><text class="avatar-crop__minus" aria-hidden="true">−</text></MobileAction></view>
        <view class="avatar-crop__zoom-cell avatar-crop__zoom-value"><text class="avatar-crop__zoom-label" role="status">{{ Math.round(zoom * 100) }}%</text></view>
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" :variant="inlineActions ? 'link' : 'icon'" :glass-material="toolMaterial" aria-label="放大照片" :disabled="!ready || saving || zoom >= 4" @click="magnify(zoom + .25)"><MobileIcon name="add" :size="20" color="#ffffff" /></MobileAction></view>
        <view class="avatar-crop__zoom-cell"><MobileAction class="avatar-crop__zoom-button" :class="{ 'avatar-crop__surface': !inlineActions }" :variant="inlineActions ? 'link' : 'icon'" :glass-material="toolMaterial" aria-label="旋转头像" :disabled="!ready || saving" @click="rotate"><MobileIcon name="refresh" :size="22" color="#ffffff" /></MobileAction></view>
      </view>
      <view class="avatar-crop__actions"><MobileControlRow :field-basis="104" :action-basis="104" :field-grow="1" :action-grow="1" :gap="12" stretch>
        <MobileAction class="avatar-crop__button avatar-crop__cancel" :class="{ 'avatar-crop__surface': !inlineActions }" :variant="inlineActions ? 'link' : 'plain'" :glass-material="toolMaterial" :glass-tint="0x333333" :style="buttonShape" @click="emit('cancel')"><text class="avatar-crop__label">取消</text></MobileAction>
        <template #action><MobileAction class="avatar-crop__button" tone="primary" :style="buttonShape" :disabled="!ready || saving" @click="confirm"><text class="avatar-crop__label avatar-crop__label--confirm">{{ saving ? '正在保存…' : '使用头像' }}</text></MobileAction></template>
      </MobileControlRow></view>
      <!-- #endif -->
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
/* #ifndef MP-WEIXIN */
.avatar-crop__border { position: absolute; top: 0; left: 0; box-sizing: border-box; border: 1px solid #ffffff99; }
.avatar-crop__grid-v { position: absolute; top: 0; width: 1px; background-color: #ffffff55; }
.avatar-crop__grid-h { position: absolute; left: 0; height: 1px; background-color: #ffffff55; }
/* #endif */
.avatar-crop__feedback { color: #ffffff; font-size: var(--mobile-type-label, 14px); line-height: 1.4; text-align: center; margin-top: 8px; }
.avatar-crop__tools { display: flex; flex-direction: column; justify-content: center; }
.avatar-crop__zoom { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: center; margin: -6px; }
.avatar-crop__zoom-cell { padding: 6px; flex-shrink: 0; }
.avatar-crop__zoom-value { min-height: 48px; justify-content: center; }
.avatar-crop__zoom-label { color: #ffffff; font-size: var(--mobile-type-body, 16px); line-height: 1.5; text-align: center; }
.avatar-crop__minus { color: #ffffff; font-size: var(--mobile-type-body, 16px); font-weight: 400; line-height: 1.5; }
.avatar-crop__zoom-button.mobile-action { width: 48px; height: 48px; min-width: 48px; padding: 0; border-radius: 24px; }
.avatar-crop__actions { width: 100%; max-width: 480px; align-self: center; margin-top: 12px; }
.avatar-crop__button.mobile-action { width: 100%; min-height: 48px; padding: 10px 12px; border-radius: 12px; }
/* #ifdef APP && VUE3-VAPOR */
/* Vapor adds vertical padding to the content minimum. The shared action
   centres the label inside its 48px touch target. */
.avatar-crop__button.mobile-action { padding: 0 12px; }
/* #endif */
.avatar-crop__surface.mobile-action { background-color: #ffffff20; }
.avatar-crop__label { color: #ffffff; font-size: var(--mobile-type-action, 15px); line-height: 1.45; font-weight: 650; text-align: center; }
.avatar-crop__label.avatar-crop__label--confirm { color: var(--mobile-workspace-on-accent, #ffffff); }
/* #ifdef MP-WEIXIN */
.avatar-crop__zoom { gap: 12px; margin: 0; }
.avatar-crop__zoom-button.mobile-action,
.avatar-crop__button.mobile-action { display: flex; align-items: center; justify-content: center; box-sizing: border-box; margin: 0; }
.avatar-crop__actions { display: flex; flex-wrap: wrap; gap: 12px; }
.avatar-crop--short .avatar-crop__actions { margin-top: 6px; row-gap: 6px; }
.avatar-crop__button.mobile-action { flex: 1 1 max(104px, calc(104px * var(--mobile-text-scale, 1))); min-width: 0; width: auto; padding-inline: 8px; white-space: normal; }
.avatar-crop__button.primary { background-color: var(--mobile-workspace-accent, var(--tms-primary, #126a5b)); }
.avatar-crop__stage { touch-action: none; }
/* #endif */
</style>
