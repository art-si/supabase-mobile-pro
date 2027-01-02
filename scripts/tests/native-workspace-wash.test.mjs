import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { harmonyWashViewport, paintWorkspaceWash, setHarmonyWashReader, workspaceWashPlan } from '../../packages/mobile-core/src/utils/glass/dock/native-workspace-wash.ts'

function canvas(width, height, maxBytes = 128 * 1024) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  return {
    canvas: { width, height },
    alpha(x, y) { return pixels[(y * width + x) * 4 + 3] },
    writes: 0,
    clearRect() { pixels.fill(0) },
    getImageData(x, y, w, h) {
      if (w === 1 && h === 1) return { data: pixels.slice(0, 4) }
      assert.deepEqual([x, w], [0, width])
      assert.ok(y >= 0 && y + h <= height)
      assert.ok(w * h * 4 <= maxBytes)
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
    },
    putImageData({ data }, x, y) {
      this.writes++
      assert.equal(x, 0)
      const offset = y * width * 4
      assert.ok(offset + data.length <= pixels.length)
      pixels.set(data, offset)
    },
    rgb(x, y) {
      const offset = (y * width + x) * 4
      assert.equal(pixels[offset + 3], 255)
      return Array.from(pixels.subarray(offset, offset + 3))
    }
  }
}

const wash = { width:411, height:838, base:'#f2f3f7', accent:'#0f6b5b', dark:false, tabbed:true, auth:false }
test('only an exact match of all four Vapor window metrics selects a fractional Harmony wash', () => {
  const measure = () => harmonyWashViewport(366, 810, 39, 28)
  assert.equal(measure(), undefined)
  setHarmonyWashReader(() => [1280, 2832, 136, 98, 3.5])
  assert.deepEqual(measure(), { width:1280/3.5, height:2598/3.5, top:136/3.5 })
  for (const args of [[320,810,39,28], [366,510,39,28], [366,810,0,28], [366,810,39,0]])
    assert.equal(harmonyWashViewport(...args), undefined)
  setHarmonyWashReader(() => [720, 1440, 48, 0, 2])
  assert.deepEqual(harmonyWashViewport(360,720,24,0), { width:360, height:696, top:24 })
  for (const metrics of [[], [1280,2832,136,98,0], [1280,2832,136,98,NaN], [1280,2832,136,-98,3.5]]) {
    setHarmonyWashReader(() => metrics)
    assert.equal(measure(), undefined)
  }
  setHarmonyWashReader(() => { throw Error('window closed') })
  assert.equal(measure(), undefined)
  setHarmonyWashReader(() => [])
})

test('the Android bridge receives only four logical lights and the resolved page colour', () => {
  const frame = workspaceWashPlan({ ...wash, width:411.43, height:838.48 })
  assert.deepEqual([frame.width, frame.height, frame.base], [411, 838, 0xf2f3f7])
  const values = frame.layers.split(',').map(Number)
  assert.equal(values.length, 32)
  assert.ok(values.every(Number.isFinite))
  assert.deepEqual(values.slice(0, 8), [411, 838, 411 * 1.12, 400, .02, 15, 107, 91])
  assert.deepEqual(values.slice(20, 24), [.78, 255, 255, 255])
  const dark = workspaceWashPlan({ ...wash, auth:true, dark:true }).layers.split(',').map(Number)
  assert.deepEqual(dark.slice(20, 24), [.26, 0, 0, 0])
  assert.equal(dark[28], .16)
  assert.equal(workspaceWashPlan({ ...wash, base:'transparent' }), undefined)
})

test('faint side light preserves the H5 premultiplied colour steps without changing the base', () => {
  const ctx = canvas(wash.width, wash.height)
  paintWorkspaceWash(ctx, wash)
  assert.deepEqual(ctx.rgb(0, 0), [252, 252, 253])
  assert.deepEqual(ctx.rgb(0, 425), [239, 241, 245])
  assert.deepEqual(ctx.rgb(1, 425), [240, 241, 245])
  assert.deepEqual(ctx.rgb(3, 425), [240, 242, 245])
  assert.deepEqual(ctx.rgb(6, 425), [240, 242, 246])
  assert.deepEqual(ctx.rgb(410, 425), [242, 243, 247])
})

test('a fractional backing scale keeps logical texels intact across upload boundaries', () => {
  const logical = canvas(wash.width, wash.height)
  const physical = canvas(1080, 2201)
  paintWorkspaceWash(logical, wash)
  paintWorkspaceWash(physical, { ...wash, width:411.43, height:838.48 })
  assert.ok(physical.writes > 1)
  for (let y = 0; y < wash.height; y++) {
    for (const x of [0, 49, 230, 410]) {
      const px = Math.floor((x + .5) * 1080 / wash.width)
      const py = Math.floor((y + .5) * 2201 / wash.height)
      assert.deepEqual(physical.rgb(px, py), logical.rgb(x, y))
    }
  }
})

test('native upload origins survive conversion to whole logical pixels, including the final partial strip', () => {
  for (const ratio of [1, 2, 2.625, 3, 3.5]) {
    const width = Math.floor(366 * ratio), height = Math.floor(743 * ratio)
    const ctx = canvas(width, height)
    const put = ctx.putImageData
    let next = 0
    ctx.putImageData = function (frame, x, y) {
      assert.equal(y, next)
      assert.equal(Math.trunc(y / ratio) * ratio, y)
      next += frame.data.length / (width * 4)
      put.call(this, frame, x, y)
    }
    paintWorkspaceWash(ctx, { ...wash, width:366, height:743 })
    assert.equal(next, height)
  }
})

// Exercise the actual 1 MiB upload path and omit the non-Harmony alpha probe.
function harmonyApi() {
  const source = coreSource('native-workspace-wash.ts')
    .replace(/\/\/ #ifndef APP-HARMONY[\s\S]*?\/\/ #endif/g, '')
  const output = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  Function('exports', output.outputText)(api)
  return api
}

const harmonyPainter = () => harmonyApi().paintWorkspaceWash

test('Harmony worker samples the clipped physical grid once, preserves strip alignment and skips a hidden page', async () => {
  const { paintWorkspaceWash: paint, setHarmonyWashPainter: install } = harmonyApi()
  const options = { ...wash, width: 1280 / 3.5, height: 2598 / 3.5 }
  const { promise, resolve } = Promise.withResolvers()
  const requests = []
  install(args => { requests.push(args); return promise })
  const open = () => {
    const page = canvas(1281, 2600, 1024 * 1024)
    page.canvas.height = 2600.5
    return page
  }
  const hidden = open(), page = open()
  const starts = [], put = page.putImageData
  page.putImageData = function(frame, x, y) { starts.push(y); put.call(this, frame, x, y) }
  let active = true
  const stale = paint(hidden, options, true, 3.5, () => active)
  active = false
  const visible = paint(page, options, true, 3.5, () => true)
  const plan = workspaceWashPlan({ ...options, width: 366, height: 743 })
  assert.deepEqual(requests, [[1280, 2598, 3.5, plan.base, ...plan.layers.split(',').map(Number)]])
  const rgba = new Uint8Array(1280 * 2598 * 4)
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = (i / 4) % 1280 & 255
    rgba[i + 1] = Math.floor(i / 5120) & 255
    rgba[i + 3] = 255
  }
  resolve(rgba.buffer)
  await Promise.all([stale, visible])
  assert.equal(hidden.writes, 0)
  assert.equal(starts.length, 13)
  assert.ok(starts.every(y => y % 7 === 0))
  for (const y of [0, 202, 203, 2597]) {
    for (const x of [0, 1, 1279]) assert.deepEqual(page.rgb(x, y), [x & 255, y & 255, 0])
    assert.equal(page.alpha(1280, y), 0)
  }
  assert.equal(page.alpha(1279, 2598), 0)
})

test('Harmony discards failed worker caches and paints the existing logical fallback', async () => {
  const { paintWorkspaceWash: paint, setHarmonyWashPainter: install } = harmonyApi()
  const options = { ...wash, width: 32, height: 48 }
  const baseline = canvas(64, 96)
  paint(baseline, options, true, 2)
  let calls = 0
  install(async () => {
    if (++calls === 1) return new ArrayBuffer(0)
    throw Error('worker suspended')
  })
  for (let i = 0; i < 2; ++i) {
    const page = canvas(64, 96)
    await paint(page, options, true, 2, () => true)
    assert.deepEqual(page.rgb(63, 95), baseline.rgb(63, 95))
  }
  assert.equal(calls, 2)
})

test('Harmony uploads a fractional vp2px surface through the last complete physical row', () => {
  const paint = harmonyPainter()
  for (const w of [366, 365]) {
    const h = 743, width = Math.floor(w * 3.5), height = Math.floor(h * 3.5)
    const options = { ...wash, width: w, height: h }
    const logical = canvas(w, h)
    paintWorkspaceWash(logical, options)
    const ctx = canvas(width, height, 1024 * 1024)
    ctx.canvas = { width: w * 3.5, height: h * 3.5 }
    const strips = [], put = ctx.putImageData
    ctx.putImageData = function (frame, x, y) {
      strips.push([y, frame.height])
      put.call(this, frame, x, y)
    }
    paint(ctx, options)
    assert.equal(strips.length, 13)
    assert.deepEqual(strips.at(-1), [2436, 164])
    for (const y of [0, 202, 203, 2435, 2436, height - 1]) {
      for (const x of [0, Math.floor(width / 2), width - 1]) {
        assert.deepEqual(ctx.rgb(x, y), logical.rgb(Math.floor((x + .5) * w / width), Math.floor((y + .5) * h / height)))
      }
    }
  }
})

test('an integer Harmony canvas covers every physical pixel and clears the padded last column and rows', () => {
  const paint = harmonyPainter()
  const options = { ...wash, width:1280 / 3.5, height:2598 / 3.5 }
  const logical = canvas(366, 742)
  paintWorkspaceWash(logical, options)
  const ctx = canvas(1281, 2600, 1024 * 1024)
  ctx.canvas.height = 2600.5
  paint(ctx, options, true, 3.5)
  for (const y of [0, 202, 203, 1243, 2435, 2597]) {
    for (const x of [0, 303, 1013, 1277, 1278, 1279]) {
      assert.deepEqual(ctx.rgb(x, y), logical.rgb(Math.floor((x + .5) * 366 / 1280), Math.floor((y + .5) * 742 / 2598)))
    }
    assert.equal(ctx.alpha(1280, y), 0)
  }
  assert.equal(ctx.alpha(1279, 2598), 0)
  assert.equal(ctx.alpha(0, 2599), 0)
})

test('Harmony rejects a short or mis-sized final ImageData before composing partial strips', () => {
  const paint = harmonyPainter()
  for (const field of ['width', 'height', 'data']) {
    const ctx = canvas(1281, 204, 1024 * 1024)
    const read = ctx.getImageData
    let clears = 0, fills = 0
    Object.assign(ctx, {
      getImageData(x, y, w, h) {
        const image = read(x, y, w, h)
        if (h === 1) {
          if (field === 'data') image.data = image.data.subarray(0, image.data.length - 4)
          else image[field]++
        }
        return image
      },
      clearRect() { clears++ },
      save() {}, restore() {}, scale() {}, translate() {},
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() { fills++ }
    })
    paint(ctx, { ...wash, width: 366, height: 58 })
    assert.deepEqual([ctx.writes, clears, fills], [1, 2, 4])
  }
})

test('reused surfaces follow changes to the page colour, mode and lighting strength', () => {
  const ctx = canvas(380, 801)
  const page = { ...wash, width:380, height:801, base:'#202530' }
  paintWorkspaceWash(ctx, page)
  assert.deepEqual(ctx.rgb(379, 410), [32, 37, 48])
  const highlight = ctx.rgb(0, 0)
  paintWorkspaceWash(ctx, { ...page, dark:true })
  assert.ok(ctx.rgb(0, 0)[0] < highlight[0])
  const key = ctx.rgb(379, 0)
  paintWorkspaceWash(ctx, { ...page, dark:true, auth:true })
  assert.ok(ctx.rgb(379, 0)[1] > key[1])
  paintWorkspaceWash(ctx, { ...page, base:'#fedcba', dark:true, auth:true })
  assert.deepEqual(ctx.rgb(379, 410), [254, 220, 186])
})

for (const mode of ['ignored', 'rejected']) test(mode + ' pixel uploads fall back to four transparent gradients on a cleared surface', () => {
  let clears = 0, fills = 0, depth = 0
  const ctx = {
    ...canvas(320, 568),
    clearRect() { clears++ },
    putImageData() {
      if (mode === 'rejected') throw Error('unsupported')
    },
    save() { depth++ }, restore() { depth-- }, scale() {}, translate() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    fillRect() { fills++ }
  }
  paintWorkspaceWash(ctx, { ...wash, width:320, height:568 })
  assert.deepEqual([clears, fills, depth], [2, 4, 0])
})

test('the Android bitmap has an ordinary host and cannot replace a TextureView drawable', () => {
  const root = new URL('../../packages/mobile-core/', import.meta.url)
  const template = readFileSync(new URL('src/components/layouts/MobileWorkspace/modules/MobileWorkspaceWash.vue', root), 'utf8').split('<template>')[1]
  assert.match(template, /<view :id="materialId" :flatten="false"[^>]*>\s*<canvas v-if="canvasFallback" :id="id"[^>]*\/>\s*<\/view>/)
  assert.doesNotMatch(template, /<canvas[^>]*:id="materialId"/)
  const java = readFileSync(new URL('uni_modules/mobile-pro-glass/utssdk/app-android/GlassWash.java', root), 'utf8')
  assert.doesNotMatch(java, /\.set(?:Foreground|Background)\(/)
  assert.match(java, /host instanceof TextureView \|\| host instanceof SurfaceView[^\n]+return -1/)
  assert.match(java, /onViewDetachedFromWindow\(View view\)[^]*?requests\.remove\(view\)[^]*?remove\(view\)/)
  assert.match(java, /host\.getOverlay\(\)\.add\(next\.material\)/)
  assert.match(java, /host\.getOverlay\(\)\.remove\(prior\.material\)/)
  assert.match(java, /removeOnLayoutChangeListener\(prior\.layout\)/)
  assert.match(java, /removeOnAttachStateChangeListener\(prior\.attachment\)/)
})

test('Android projects only full-window rounding errors onto the physical safe area', t => {
  const plugin = readFileSync(new URL('../../packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/GlassWash.java', import.meta.url), 'utf8')
  // Run the actual geometry class without an Android emulator or framework stubs.
  const grid = plugin.slice(plugin.indexOf('static final class Grid'), plugin.indexOf('private static Grid measure'))
  const limit = plugin.match(/private static final int MAX_PIXELS = [^;]+;/)[0]
  const dir = mkdtempSync(join(tmpdir(), 'wash-grid-'))
  t.after(() => rmSync(dir, { recursive:true, force:true }))
  const file = join(dir, 'Check.java')
  writeFileSync(file, `class Check {
    ${limit}
    ${grid}
    public static void main(String[] args) {
      Grid viewport = Grid.align(412,839,1082,2202,0,-1,1080,2201,2.625f);
      if (viewport.width != 411 || viewport.height != 838 || viewport.dx != -2 ||
          viewport.dy != -1 || viewport.top != -1) throw new AssertionError("fractional density");
      Grid exact = Grid.align(360,746,1080,2238,0,0,1080,2238,3f);
      if (exact.width != 360 || exact.height != 746 || exact.dx != 0 || exact.dy != 0)
        throw new AssertionError("whole density");
      Grid embedded = Grid.align(320,500,960,1500,0,220,1080,2201,3f);
      if (embedded.width != 320 || embedded.height != 500 || embedded.dx != 0 || embedded.top != 0)
        throw new AssertionError("embedded");
      Grid ime = Grid.align(360,400,1080,1200,0,0,1080,2201,3f);
      if (ime.height != 400 || ime.dy != 0) throw new AssertionError("keyboard");
    }
  }`)
  const result = spawnSync('java', [file], { encoding:'utf8', windowsHide:true })
  if (result.error?.code === 'ENOENT') return t.skip('The Android JDK is unavailable')
  assert.equal(result.status, 0, result.error?.message || result.stderr)
})

test('a wash mounted while covered rebinds on show, repaints after layout and ignores stale surfaces',()=>{
  const source=coreSource('components/MobileWorkspaceWash.vue')
    .split('<script setup lang="ts">')[1].split('</script>')[0]
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const callbacks=[],timers=new Map(),ticks=[],updates=[],canvases=[]
  let mounted,show,hide,unmount,change,lights=0,id=0,bridge
  const fallback={value:false}
  const apis={
    vue:{getCurrentInstance:()=>({uid:32}),nextTick:fn=>ticks.push(fn),ref:()=>fallback,
      onMounted:fn=>{mounted=fn},onBeforeUnmount:fn=>{unmount=fn},watch:(_,fn)=>{change=fn}},
    '@dcloudio/uni-app':{onPageShow:fn=>{show=fn},onPageHide:fn=>{hide=fn}},
    '../native-workspace-wash':{ paintWorkspaceWash, workspaceWashPlan },
    '../glass-bridge':{ updateGlassWash(...args) { updates.push(args); if(bridge==null)throw Error('older host');return bridge } },
    '../native-glass-tracks':{openTrackCanvas:(id,_owner,fn)=>{canvases.push(id);callbacks.push(fn)}}
  }
  const props={width:360,height:801,base:'#f2f3f7',accent:'#0f6b5b',dark:false,tabbed:true}
  const ctx={canvas:{width:1080,height:2403},save(){},restore(){},clearRect(){},scale(){},translate(){},
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){lights++}}
  Function('exports','require','defineProps','setTimeout','clearTimeout',outputText)(
    {},name=>apis[name],()=>props,fn=>{timers.set(++id,fn);return id},n=>timers.delete(n))
  mounted()
  ticks.shift()()
  assert.equal(fallback.value,true)
  ticks.shift()()
  show()
  ticks.shift()()
  assert.equal(callbacks.length,2)
  assert.deepEqual(updates[0].slice(0,3), ['workspace-wash-32-material',360,801])
  assert.equal(canvases[0], 'workspace-wash-32')
  callbacks[0](ctx)
  assert.equal(lights,0)
  callbacks[1](ctx)
  assert.equal(lights,4)
  assert.equal(timers.size,1)
  for(const fn of timers.values())fn()
  callbacks[2](ctx)
  assert.equal(lights,8)
  props.dark=true
  change()
  hide()
  const release=['workspace-wash-32-material',0,0,0,'']
  assert.deepEqual(updates.at(-1), release)
  ticks.shift()()
  assert.equal(timers.size,0)
  assert.equal(callbacks.length,3)
  show()
  ticks.shift()()
  assert.equal(updates.at(-1)[1],360)
  bridge=1
  change()
  ticks.shift()()
  assert.equal(fallback.value,false)
  // Native mount and retry own a single view, with no hidden GL surface.
  for(const fn of timers.values())fn()
  assert.equal(callbacks.length,4)
  bridge=0
  change()
  ticks.shift()()
  assert.equal(fallback.value,false)
  bridge=1
  for(const fn of timers.values())fn()
  assert.equal(fallback.value,false)
  assert.equal(callbacks.length,4)
  unmount()
  assert.deepEqual(updates.at(-1), release)
  callbacks[3](ctx)
  assert.equal(timers.size,0)
  assert.equal(lights,8)
})
