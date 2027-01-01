// node scripts/audit-mobile-glass-source.mjs ../liquid-glass
// Read-only: no upstream install, build, or execution.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

import { coreSource, mobileCoreFiles } from './mobile-core-source.mjs'

const catalog = mobileCoreFiles()
const shared = file => coreSource(file).replaceAll('\r\n', '\n')
const core = resolve(import.meta.dirname, '../packages/mobile-core/src')
const upstream = resolve(process.argv[2] || resolve(import.meta.dirname, '../../liquid-glass'), 'src/components/liquid-glass')
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const files = (dir, ext) => readdirSync(dir).filter(name => name.endsWith(ext)).sort()
// Consumers inherit the controls. Only Workspace opts into the gallery.
const appearance = shared('components/MobileAppearanceSettings.vue')
assert.doesNotMatch(appearance, /MobileGlassExamples|MobileGlassGallery|体验液态玻璃组件/)
const modules = resolve(import.meta.dirname, '../modules')
const excluded = new Set(process.argv.slice(3).filter(arg=>arg.startsWith('--exclude='))
  .map(arg=>'supabase-mobile-'+arg.slice('--exclude='.length)))
function* appSources(folder, prefix='') {
  for (const item of readdirSync(folder, { withFileTypes:true })) {
    if (item.name==='_mobile-core') continue
    if (item.isDirectory()) yield* appSources(resolve(folder,item.name),prefix+item.name+'/')
    else if (/\.(?:u?vue|[jt]s|uts)$/.test(item.name)) yield prefix+item.name
  }
}
if (existsSync(modules)) for (const app of readdirSync(modules)) {
  if (app === 'supabase-mobile-note' || excluded.has(app)) continue
  const src = resolve(modules, app, 'src')
  if (!app.startsWith('supabase-mobile-') || !existsSync(src)) continue
  if (app === 'supabase-mobile-workspace') {
    const page = read(resolve(src, 'pages/settings/Appearance.vue'))
    assert.match(page, /<MobileGlassExamples\b/)
    assert.match(page, /if \(import\.meta\.env\.DEV\) provide\(reactExampleContentKey, reactExampleContent\)/,
      'The original documentation content is restricted to the development gallery')
    const content = file => read(file).split('export const reactExampleContent: GlassPreview = ')[1]?.trim()
    const displayed = content(resolve(src,'assets/data/glass-react-examples.ts'))
    assert.ok(displayed)
    assert.equal(displayed,content(resolve(import.meta.dirname,'fixtures/glass/react-documentation.ts')),
      'The Workspace React examples must match the documentation comparison')
    const home = read(resolve(src, 'pages/home/index.vue'))
    const startup = home.match(/<MobileStartup\b[^>]*:error="embeddedError"[^>]*>/)?.[0]
    assert.match(startup ?? '', /\ssecondary-action="返回工作台"/)
    assert.match(startup, /\sloading-action="返回工作台"/)
    assert.doesNotMatch(startup, /\s:?action="[^"]*返回工作台/)
    continue
  }
  for (const file of appSources(src)) {
    assert.doesNotMatch(read(resolve(src, file)), /MobileGlassExamples|MobileGlassGallery|体验液态玻璃组件/,
      `Keep glass examples in Workspace only: ${app}/src/${file}`)
  }
}
const adapters = {
  'tab-bar':'WebGlassTabBar', accordion:'MobileGlassAccordion', 'action-button':'MobileGlassActionButton', badge:'MobileGlassBadge',
  button:'MobileAction', 'button-group':'MobileGlassButtonGroup', card:'MobileGlassCard',
  carousel:'MobileGlassCarousel', counter:'MobileGlassCounter', 'date-reel':'MobileGlassDateReel',
  dialog:'MobileConfirmDialog', 'dropdown-menu':'MobileGlassMenu', input:'MobileField',
  menu:'MobileGlassMenu', popover:'MobileGlassMenu', search:'MobileGlassSearch', select:'MobileSelect',
  'slide-to-confirm':'MobileSlideConfirm', tabs:'MobileSegmented', toast:'MobileGlassToast',
}
const primitives = { Switch:'MobileGlassSwitch', Checkbox:'MobileCheckbox', RangeSlider:'MobileGlassSlider' }
const inventory = Object.entries(adapters).map(([name, host]) => ['glass-' + name + '.tsx', host])
for (const [name, host] of Object.entries(primitives)) inventory.push(['controls/' + name + '.tsx',host])
const sharedFiles = ['glass-surface.tsx','glass-popup.tsx','glass-layer.tsx','glass-lens.tsx','controls/Icon.tsx']
const components = files(upstream,'.tsx').concat(files(resolve(upstream,'controls'),'.tsx').map(f => 'controls/' + f))
assert.deepEqual(components.sort(), [...inventory.map(([f]) => f), ...sharedFiles].sort(), 'Review added or removed upstream components')
// Match every documentation example to the inventory, including variants
// (e.g. button-group-* must not silently fall under button-*).
const examples = resolve(upstream, '../../docs/demos')
const docs = files(examples, '.tsx')
const preview = shared('components/WebGlassReactDemo.vue')
const arrow = read(resolve(upstream,'glass-action-button.tsx')).split('const Arrow =')[1].split('const Spinner =')[0]
const arrowPaths = source => [...source.matchAll(/<path d="([^"]+)"/g)].map(match=>match[1])
assert.deepEqual(arrowPaths(shared('components/MobileGlassActionButton.vue').split('<slot v-else name="icon">')[1].split('</slot>')[0]),arrowPaths(arrow))
const registry = shared('web-glass-examples.ts')
const ids = [...registry.matchAll(/id: '([^']+)'/g)].map(match => match[1])
const comparisonPage = read(resolve(import.meta.dirname, 'fixtures/MobileGlass.vue'))
const reactGallery = shared('components/WebGlassReact.vue')
assert.match(comparisonPage, /provide\(reactExampleContentKey, reactExampleContent\)/)
assert.match(reactGallery, /inject\(reactExampleContentKey, undefined\)/)
assert.doesNotMatch(shared('web-glass-react-content.ts'), /react-documentation|\bmessages\s*:/)
for (const entry of [comparisonPage, reactGallery]) {
  assert.match(entry, /WebGlassReactDemo.vue/, 'Gallery and fixtures must share a renderer')
  assert.match(entry, /web-glass-examples/, 'Gallery and fixtures must share the registry')
  assert.match(entry, /web-glass-react-content/, 'Use the same documentation examples in the gallery and comparison')
  assert.match(entry, /<ReactDemo\b[^>]*:content="[^"]*\breactExampleContent"/, 'Pass the documentation content to the renderer')
}
assert.deepEqual(ids.map(id => id + '.tsx').sort(), docs, 'Missing, duplicated or obsolete Pro preview')
const content = read(resolve(examples, '../content.ts'))
const order = [...new Set([...content.matchAll(/(?:hero: |type: 'demo', id: )'([\w-]+)'/g)].map(m => m[1]))]
assert.deepEqual(ids, order, 'Follow the first appearance of each example in the React documentation')
const stems = [...Object.keys(adapters).map(id => 'glass-' + id), 'checkbox', 'switch', 'range-slider', 'glass-sweep']
  .sort((a,b) => b.length - a.length)
const covered = new Set()
for (const file of docs) {
  const stem = stems.find(id => file === id + '.tsx' || file.startsWith(id + '-'))
  assert.ok(stem, 'Review unrecognized official demo ' + file)
  covered.add(stem)
}
assert.ok(read(resolve(examples, 'glass-tabs-basic.tsx')).includes('GlassCounter'))
covered.add('glass-counter')
assert.deepEqual([...covered].sort(), stems.sort(), 'An official component lost its documentation example')
const gallery = shared('components/MobileGlassGallery.vue')
const nativeFile = name => shared('components/' + name + '.vue')
const selector = nativeFile('MobileHarmonyExamples')
assert.match(gallery, /#ifdef APP-ANDROID \|\| APP-HARMONY\s+import MobileHarmonyExamples/)
assert.match(selector, /import \{ glassExamples \} from '\.\.\/web-glass-examples'/)
assert.match(selector, /const options = glassExamples\.map\(/)
assert.match(selector, /<ReactDemo :key="current" :example="current"/)
const native = nativeFile('MobileNativeGlassDemo')
assert.match(read(resolve(import.meta.dirname, 'fixtures/MobileNativeGlass.vue')), /provide\(reactExampleContentKey, reactExampleContent\)/)
assert.match(native, /inject\(reactExampleContentKey, undefined\) \?\? createGlassPreview\(\)/)
for (const view of [preview, native]) assert.match(view, /useGlassExampleState\(example, content\.messages\)/)
// Count the actual rendering branches. A name in the shared picker doesn't
// prove the native view can render it. Buttons and artwork use child views.
const views = [native, nativeFile('MobileNativeGlassButtons'), nativeFile('MobileNativeGlassArtwork')]
const branches = views.map(view => [...view.matchAll(/v-(?:else-)?if="(example[^"]+)"/g)]
  .flatMap(([, condition]) => [...condition.matchAll(/example\s*===\s*'([\w-]+)'/g)].map(m => m[1])))
for (const id of ids) {
  const group = /^glass-button-(?!group-)/.test(id) ? 1 : /^glass-(?:badge|card)-/.test(id) ? 2 : 0
  assert.ok(branches[group].includes(id), 'Missing native scene for ' + id)
}
assert.deepEqual([...new Set(branches.flat())].sort(), [...ids].sort(), 'Stale native demo')
console.log('React / H5 / Android + HarmonyOS registry and native branches:', ids.length)
for (const [source, host] of inventory) {
  assert.ok(read(resolve(upstream,source)).trim().length)
  if (host === 'WebGlassTabBar') {
    assert.ok(preview.includes('./WebGlassTabBar.vue') && catalog.has('components/' + host + '.vue'))
    continue
  }
  assert.ok(catalog.has('components/' + host + '.vue'),host)
  assert.ok(gallery.includes(host),host + ' missing in gallery')
}
assert.ok(gallery.includes('changeWithSweep'))
for (const [id, path] of catalog) {
  if (!id.startsWith('components/') || path.startsWith('components/glass/web/')) continue
  const f = id.slice('components/'.length)
  const code = shared(id)
  assert.doesNotMatch(code, /(?:from\s*|import\(\s*)['"](?:[^'"]*vendor\/liquid-glass|react(?:\/|['"])|@ui-sdk\/|\.\.\/web-glass(?:-track|-popup|-carousel)?['"])/, f + ' must use the renderer provider')
}
const pinned = [
  'glass-tab-bar-motion.ts','glass-adapt.ts','engine.ts','dom-snapshot.ts','glass-gather.ts','glass-sweep.ts','glass-wave-model.ts','glass-wave-renderer.ts',
  'controls/glass/draw.ts','controls/glass/physics.ts','controls/glass/runtime.ts','controls/glass/tokens.ts',
]
// The two H5 ports add opt-in deferred linking and actual CJK line breaks.
// Pin the complete LF-normalized files on both sides. Revisit the port when
// either side changes, including when updating to a new upstream checkout.
const ports = new Map([
  ['engine.ts', {
    upstream: 'be9cc882649371717ba430a4cc2f82d81e7bfd633382be2483e9f7180d541ea5',
    local: '7d353a3beb9cb3b2d21e8a11345c06f62059e7695890d9b5f83393f0d5f30173',
  }],
  ['dom-snapshot.ts', {
    upstream: 'a9d00276d5080f2565e9c35f3ebd2b1f457df642fc4b8c120b45f7953476807a',
    local: 'fec85539e00f2266845f608c0a6b3b59d88c94ac829eb5003253e56b0958b4cb',
  }],
])
const digest = source => createHash('sha256').update(source).digest('hex')
for (const file of pinned) {
  const local = read(resolve(core,'vendor/liquid-glass',file))
  const reference = read(resolve(upstream,file))
  if (file === 'engine.ts') assert.match(local, /beside\.COMPLETION_STATUS_KHR/)
  const port = ports.get(file)
  if (port) {
    assert.equal(digest(reference), port.upstream, 'Review upstream changes to ' + file)
    assert.equal(digest(local), port.local, 'Review the H5 adaptation of ' + file)
  } else {
    assert.equal(local === reference, true, file + ' diverged from the local checkout')
  }
}
// Keep both the animation and the optics in sync. A change in demo geometry
// can look like a material defect. Verify every grid against the actual checkout.
const accordion = read(resolve(upstream,'glass-accordion.tsx'))
for (const view of [preview,native]) assert.ok(view.includes('exampleGrid(example)'))
for (const demo of ids) {
  const code = read(resolve(examples,demo+'.tsx'))
  const cols = code.match(/const COLS = (\d+)/)?.[1]
  const rows = code.match(/const ROWS = (\d+)/)?.[1]
  const entry = registry.split("\n").find(line => line.includes("id: '" + demo + "'"))
  const grid = entry.match(/grid: (\[[\d, ]+\])/)
  assert.deepEqual(grid ? JSON.parse(grid[1]) : null, cols && rows ? [Number(cols),Number(rows)] : null, demo+' backdrop')
}
const surfaceKit = shared('web-glass.ts')
assert.ok(surfaceKit.includes("host.addEventListener('glass-measure'") && surfaceKit.includes('corners = [corner,corner,bottom,bottom]'))
// Vue owns the DOM and selection. Keep the motion, optics and text painter in sync with GlassLens.
const lensSource = read(resolve(upstream,'glass-lens.tsx'))
const lensPort = shared('vendor/liquid-glass/glass-lens.ts')
// Only the text-node paint loop differs here. Both lens layers must follow
// the line breaks used by the DOM snapshot. Check both bodies before comparing
// the remaining optics and gestures to the original source.
const paint = [lensSource, lensPort].map(source => {
  const from = source.indexOf('range.selectNodeContents(n)')
  const to = source.indexOf('  walk(root)', from)
  assert.ok(from >= 0 && to > from, 'Missing lens text paint loop')
  return source.slice(from, to)
})
assert.match(paint[1], /wrappedTextLines\(n, n\.textContent, range\)/)
assert.equal(digest(paint.join('\0')), '5b9af97cd23cac573618f0feafb1f8bc77bfcd9a6a21f5a90562b37a22734643',
  'Review the lens text adaptation')
assert.ok(surfaceKit.includes('bindGlassLens(host, engine)'))
assert.ok(lensPort.includes('drawAround(around, root,') && !lensPort.includes('document.body'))
// The options painter uses the browser's actual CJK line breaks. Compare all
// paint code on both sides including that adaptation, then check each motion block.
const painters = [
  lensSource.slice(lensSource.indexOf('const OPTION_UNITS ='), lensSource.indexOf('export type GlassLensProps')),
  lensPort.slice(lensPort.indexOf('const OPTION_UNITS ='), lensPort.indexOf('export function bindGlassLens')),
]
assert.match(painters[1], /wrappedTextLines\(n, n.textContent, range\)/)
assert.equal(digest(painters.join('\0')),
  '827dcc1aba9d0043b6f3dbc772117dd360951fa9ab76088b3d05742d5c028446', 'Review tab lens text painting')
for (const [start,end] of [
  ['const luminance =','const options ='],
  ['const clampGoal =','const stop ='],
  ['let wasTraveling =','const view: GlassView'],
  ['step: (dt, still) =>','// What the lens'],
  ['const sync = (slide:', 'syncRef.current = sync'],
  ['const leave = () =>', 'const onUp ='],
]) {
  const from = lensSource.indexOf(start), to = lensSource.indexOf(end,from)
  const normalize = s=>s.trim().replace(/^\s+/gm,'')
  assert.ok(from >= 0 && to > from && normalize(lensPort).includes(normalize(lensSource.slice(from,to).replace('document.body','root'))), 'lens mismatch '+start)
}
const badgeOptics = read(resolve(upstream,'glass-badge.tsx'))
for (const line of ['const HOVER_SPEED = 3.5','const HOVER_ACCEL = 1.6','Math.round(W / 4)',"back.textAlign = 'center'",'back.fillText(children, w / 2, mid)']) {
  assert.ok(badgeOptics.includes(line),'Recheck badge motion and static placement against '+line)
}
const mirror = surfaceKit.match(/function mirrorPigment\([\s\S]*?\n\}/)?.[0] ?? ''
assert.ok(mirror.includes('style.backgroundColor') && mirror.includes('ctx.roundRect'))
assert.doesNotMatch(mirror,/drawDom|drawImage|drawAround|textContent|innerText|innerHTML/)
for (const component of ['glass-input', 'glass-search']) {
  const field = read(resolve(upstream, component + '.tsx'))
  assert.match(field, /const tint = ownTint \?\? 0\.74/)
  assert.match(field, /mirror: 0\.25/)
}
assert.ok(surfaceKit.includes('face.kitLight = .74'))
assert.ok(surfaceKit.includes("input && host.closest('.paired[data-glass-scene]:is(.glass-input-basic,.glass-search-basic)')"))
assert.ok(surfaceKit.includes("input ? ':scope > .subscribe.mobile-action--primary'"))
const fieldReflection = surfaceKit.match(/reflection: peers\.length \? \{([\s\S]*?)\n +\} : undefined/)?.[1] ?? ''
assert.match(fieldReflection, /mirrorPigment\(around, peers, box, reach\)/)
assert.doesNotMatch(fieldReflection, /drawDom|drawImage|textContent|innerText|innerHTML|\.value\b/)
const examplesOnly = surfaceKit.match(/function exampleMirrors\([\s\S]*?\n\}/)?.[0] ?? ''
assert.match(surfaceKit,/frame: overlay \? frameOf\(darkCard\) : undefined/)
assert.match(surfaceKit,/border: overlay \? undefined/)
assert.match(examplesOnly,/:scope > \.kit-types > \.sample-btn/)
assert.match(examplesOnly,/:scope > \.kit-open/)
assert.doesNotMatch(examplesOnly,/\.kit-custom|\.glass-toast__body/)
assert.match(examplesOnly, /host\.closest\('\.paired\[data-glass-scene\]'\)/)
assert.doesNotMatch(examplesOnly, /document\.|innerHTML|textContent|\.value\b/)
const mirrors = surfaceKit.match(/function mirrorExamples\([\s\S]*?\n\}/)?.[0] ?? ''
assert.match(mirrors,/\.kit-types > \.sample-btn\[data-material="clear"\]/)
assert.match(mirrors,/:scope > canvas\[data-glass-lens\]/)
assert.match(mirrors,/el instanceof HTMLCanvasElement && el !== lens/)
assert.doesNotMatch(mirrors,/document\.|innerHTML|textContent|\.value\b/)
for(const id of ['glass-sweep-options','glass-toast-types','glass-select-basic','glass-select-search']){
  assert.ok(examplesOnly.includes('.'+id),'Missing reflected caption for '+id)
}
const cardOptics = read(resolve(upstream,'glass-card.tsx'))
for (const [source, params] of [[cardOptics,['const TINT = 0.85','tint: 0.62','borderWidth: 0.95','const BLUR = 3']],
  [accordion,['const TINT = 0.6','borderWidth: 0.3','frostMix: 0.89','const BLUR = 10.25']]]) {
  for (const param of params) assert.ok(source.includes(param),'Recheck card and accordion optics against '+param)
}
const folding = accordion.slice(accordion.indexOf('function onFrames('), accordion.indexOf('// ── The parts'))
  .replace("tiles.set(host, tile)", "tiles.set(host, tile)\n        write(host, tile) // Vue retains collapsed panels for measurement.")
  .replace("querySelector('button')", "querySelector<HTMLElement>('button,[role=button]')").trim()
const accordionPort = shared('vendor/liquid-glass/glass-accordion.ts')
const localFolding = accordionPort.slice(accordionPort.indexOf('function onFrames('), accordionPort.indexOf('function lightGlass(')).trim()
// Rich slots can resize while expanding. Pin each upstream/local pair for their
// state, spring cutoff, 700 ms deadline and ResizeObserver lifecycle. Compare
// the complete folding loop after applying just those reviewed replacements.
let expectedFold = folding
for (const [start, end, pin] of [
  ['  const tiles = new WeakMap<HTMLElement, Tile>()', '  const reduced = window.matchMedia(', '7280d4ac16afdb75bdba887d0881fbabaa02be65eed302b3a1bc11d94ca72a94'],
  ['      const was = springs.map((s) => s.x)', '      // Open and at rest:', 'c0eaaecb1fb3687c1a9fdf222e345fdc0aa5c5a2e3f86a4c8f4b12bdb3ae8654'],
  ['      if (open[i] && !tile.open', '      tile.open = open[i]', 'bf0dfeb4d6625318e81c557bbd63c61723d4dd2a948081b56780338056d146b1'],
  ['      moving ||= turned', '    frames.stop()', '40375099d42f74b777da8f533bf0631702b4e7174d3d544705b58284ee0c5dbc'],
]) {
  const pair = [folding, localFolding].map(source => {
    const tiles = source.indexOf('function bindTiles(')
    const from = source.indexOf(start, tiles), to = source.indexOf(end, from)
    assert.ok(tiles >= 0 && from > tiles && to > from, 'Missing accordion block ' + start)
    return source.slice(from,to)
  })
  assert.equal(digest(pair.join('\0')), pin, 'Review accordion adaptation ' + start)
  expectedFold = expectedFold.replace(pair[0], () => pair[1])
}
assert.equal(expectedFold === localFolding, true, 'Accordion frame, pill or tile logic differs from upstream')
const nativeFold = shared('glass-accordion-model.ts')
for (const [from,to] of [['function bezier(', 'type Pill ='], ['const tween =', '/**\n * Drives the pills'],
  ['const spring =', '/**\n * Drives the tiles']]) {
  const part = folding.slice(folding.indexOf(from),folding.indexOf(to)).trim()
  assert.ok(part.startsWith(from) && nativeFold.includes(part),'Recheck native Accordion '+from)
}
for (const key of ['MORPH','STIFFNESS','DAMPING','GAP','CORNER']) {
  const line = accordion.split('\n').find(l => l.startsWith('const '+key+' = '))
  assert.ok(line && nativeFold.includes(line),'Recheck native Accordion '+key)
}
const switchPhysics = read(resolve(upstream,'controls/glass/physics.ts'))
const springs = switchPhysics.slice(switchPhysics.indexOf('export type Spring'),switchPhysics.indexOf('/**\n * Hover')).trim()
assert.ok(springs.length && shared('glass-switch-model.ts').includes(springs))
for (const adapter of ['web-glass-track.ts','native-glass-tracks.ts']) {
  for (const method of ['switchLens','rangeLens','drawCheck']) {
    assert.ok(shared(adapter).includes(method+'('),adapter+' must share '+method)
  }
}
const nativeTracks = shared('native-glass-tracks.ts')
assert.doesNotMatch(nativeTracks,/\b(?:document|window|WebGL2RenderingContext)\b|from ['"][^'"]*(?:web-glass|react|\/engine|\/runtime)['"]/)
for (const source of ['physics.ts','tokens.ts']) {
  const local = read(resolve(core,'vendor/liquid-glass/controls/glass',source))
  assert.equal(local,read(resolve(upstream,'controls/glass',source)),source)
}
const range = read(resolve(upstream,'controls/RangeSlider.tsx'))
for (const source of ['const TRACK = 32','w: 245, h: 120','w: 132, h: 68','PRESS_LEAD = 22','md: 12','1 - 0.44 * pc','motionStretch = 3','motionSmoothing = 30'])
  assert.ok(range.includes(source),'Review RangeSlider motion and geometry '+source)
for (const path of ['web-glass-track.ts','components/MobileGlassSlider.vue']) {
  const adapter = shared(path)
  assert.ok(adapter.includes('stepRange('),path+' must use RangeSlider springs')
}
const optics = shared('glass-track-optics.ts')
assert.ok(optics.includes('rangeGeometry(') && optics.includes('pressedLens('))
const check = read(resolve(upstream,'controls/Checkbox.tsx'))
for (const fragment of ['const CAP = 1.2','const REST_BEND = 0.55','swell = 1.18','b * 0.13','[-0.27, 0.02]','[-0.08, 0.2]','[0.29, -0.2]']) {
  assert.ok(check.includes(fragment),'Review checkbox optics and stroke '+fragment)
}
const toggle = read(resolve(upstream,'controls/Switch.tsx'))
for (const fragment of ['w: 137, h: 60','w: 81, h: 51','sm: 22, md: 28, lg: 36','speed: 0.11, window: 80','lensScale = 1.55','refraction = 26','knobBounce = 0.3']) assert.ok(toggle.includes(fragment),fragment)
const counter = read(resolve(upstream,'glass-counter.tsx'))
const drums = counter.slice(counter.indexOf('export const REEL'), counter.indexOf('export type GlassCounterProps')).trim()
assert.ok(drums.length && shared('vendor/liquid-glass/glass-counter.ts').includes(drums))
const dateReel = read(resolve(upstream,'glass-date-reel.tsx'))
const engine = shared('vendor/liquid-glass/glass-date-reel.ts')
const drawing = dateReel.slice(dateReel.indexOf('class Reels {'),dateReel.indexOf('/** The names of a type')).trim()
const geometry = dateReel.slice(dateReel.indexOf('export const DATE_REEL'),dateReel.indexOf('const NODES = SIDE * 2 + 1')).trim()
assert.ok(drawing && geometry && engine.includes(drawing) && engine.includes(geometry), 'Date reel drawing or physics differ from the pinned source')
// Bind the same geometry, timing and motion as the React component. Keep
// framework state, business release gates and page sampling outside this test.
const slider = read(resolve(upstream,'glass-slide-to-confirm.tsx'))
const port = shared('vendor/liquid-glass/glass-slide.ts')
for(const [from,to] of [['const OPTION_UNITS =','const MARK_GLOW ='],['const FILL_BULGE =','const bandOf ='],['const SPIN_AT =','// Track height'],['const CHEVRON =','const Spinner ='],['    const measure = () =>','          reflection: live.current.mirror']]) {
  const start=slider.indexOf(from), end=slider.indexOf(to,start)
  assert.ok(start>=0 && end>start && port.includes(slider.slice(start,end).trimEnd().replace("root.setAttribute('data-glass-value', (valueNow = now))", "{ root.setAttribute('data-glass-value', (valueNow = now)); root.setAttribute('aria-valuenow',now) }")),'slide mismatch '+from)
}
const carousel = read(resolve(upstream,'glass-carousel.tsx'))
const bend = carousel.slice(carousel.indexOf('const BENT ='), carousel.indexOf('export function GlassCarouselSlides'))
  .replace('function createBend(', 'export function createBend(').trim()
assert.ok(bend.length && shared('vendor/liquid-glass/glass-carousel.ts').includes(bend))
console.log(`PASS ${inventory.length} Vue mappings + Sweep, ${docs.length} paired demos indexed, ${pinned.length} runtime files, accordion pills and tiles, counter drums, slide springs and optics, carousel edges and renderer import boundary`)

// The Vue catalog is optional for installations with just the React checkout.
const vuePath = process.argv.slice(3).find(arg => !arg.startsWith('--'))
const vueRoot = resolve(vuePath || resolve(import.meta.dirname, '../../LiquidGlass-Vue'))
if (vuePath) assert.ok(existsSync(resolve(vueRoot, 'src/site/ComponentDemo.vue')), 'Missing Vue demo source')
if (existsSync(resolve(vueRoot, 'src/site/ComponentDemo.vue'))) {
  const entry = read(resolve(vueRoot, 'src/components/index.ts'))
  const docs = read(resolve(vueRoot, 'src/site/ComponentDemo.vue'))
  const sample = shared('web-glass-catalog.ts')
  const names = [...docs.matchAll(/slug === '([\w-]+)'/g)].map(([, slug]) =>
    slug === 'sweep' ? 'sweepPage' : slug === 'toast' ? 'GlassToaster' : slug === 'radio' ? 'GlassRadioGroup' :
      'Glass' + slug.replace(/(^|-)([a-z])/g, (_, _dash, c) => c.toUpperCase()))
  const stages = new Set([...sample.matchAll(/section\('([\w]+)'/g)].map(([, name]) => name))
  assert.deepEqual([...stages].sort(), names.sort(), 'Review every Vue demo, including additions')
  for (const name of names) assert.ok(entry.includes(name), 'Missing Vue export ' + name)
  const kit = JSON.parse(read(resolve(vueRoot, 'package.json')))
  const pro = JSON.parse(read(resolve(import.meta.dirname, '../package.json')))
  assert.equal(pro.dependencies[kit.name], kit.version, 'Align the installed renderer and reference source')
  assert.match(sample, /shape: 'circle'/)
  assert.match(sample, /snapPoints: \[\.32, \.6, \.9\]/)
  const styles = shared('styles/vue-glass.css')
  const upstreamStage = read(resolve(vueRoot, 'src/site/site.css'))
  for (const line of upstreamStage.split('\n').filter(line => line.includes('linear-gradient(115deg,') && line.includes('25px no-repeat'))) {
    assert.ok(styles.includes(line.trim()), 'Weather backdrop changed')
  }
  console.log('PASS Vue ' + kit.version + ', ' + names.length + ' catalog entries and compact weather stage')
}
