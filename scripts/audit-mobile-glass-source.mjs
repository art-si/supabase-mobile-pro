// node scripts/audit-mobile-glass-source.mjs ../liquid-glass
// Read-only: no upstream install, build, or execution.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const core = resolve(import.meta.dirname, '../packages/mobile-core/src')
const upstream = resolve(process.argv[2] || resolve(import.meta.dirname, '../../liquid-glass'), 'src/components/liquid-glass')
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const files = (dir, ext) => readdirSync(dir).filter(name => name.endsWith(ext)).sort()
// Consumers inherit the controls. Only Workspace opts into the gallery.
const appearance = read(resolve(core, 'components/MobileAppearanceSettings.vue'))
assert.doesNotMatch(appearance, /MobileGlassExamples|MobileGlassGallery|体验液态玻璃组件/)
const modules = resolve(import.meta.dirname, '../modules')
if (existsSync(modules)) for (const app of readdirSync(modules)) {
  const src = resolve(modules, app, 'src')
  if (!app.startsWith('supabase-mobile-') || !existsSync(src)) continue
  if (app === 'supabase-mobile-workspace') {
    assert.match(read(resolve(src, 'pages/settings/appearance.vue')), /<MobileGlassExamples\b/)
    continue
  }
  for (const file of readdirSync(src, { recursive: true })) {
    if (/^_mobile-core[\\/]/.test(file) || !/\.(?:u?vue|[jt]s|uts)$/.test(file)) continue
    assert.doesNotMatch(read(resolve(src, file)), /MobileGlassExamples|MobileGlassGallery|体验液态玻璃组件/,
      `Keep glass examples in Workspace only: ${app}/src/${file}`)
  }
}
const adapters = {
  'tab-bar':'web-glass-tab-bar', accordion:'MobileGlassAccordion', 'action-button':'MobileGlassActionButton', badge:'MobileGlassBadge',
  button:'MobileAction', 'button-group':'MobileGlassButtonGroup', card:'MobileGlassCard',
  carousel:'MobileGlassCarousel', counter:'MobileGlassCounter', 'date-reel':'MobileGlassDateReel',
  dialog:'MobileConfirmDialog', 'dropdown-menu':'MobileGlassMenu', input:'MobileField',
  menu:'MobileGlassMenu', popover:'MobileGlassMenu', search:'MobileGlassSearch', select:'MobileSelect',
  'slide-to-confirm':'MobileSlideConfirm', tabs:'MobileSegmented', toast:'MobileGlassToast',
}
const primitives = { Switch:'MobileGlassSwitch', Checkbox:'MobileCheckbox', RangeSlider:'MobileGlassSlider' }
const inventory = Object.entries(adapters).map(([name, host]) => ['glass-' + name + '.tsx', host])
for (const [name, host] of Object.entries(primitives)) inventory.push(['controls/' + name + '.tsx',host])
const shared = ['glass-surface.tsx','glass-popup.tsx','glass-layer.tsx','glass-lens.tsx','controls/Icon.tsx']
const components = files(upstream,'.tsx').concat(files(resolve(upstream,'controls'),'.tsx').map(f => 'controls/' + f))
assert.deepEqual(components.sort(), [...inventory.map(([f]) => f), ...shared].sort(), 'Review added or removed upstream components')
// Match every documentation example to the inventory, including variants
// (e.g. button-group-* must not silently fall under button-*).
const examples = resolve(upstream, '../../docs/demos')
const docs = files(examples, '.tsx')
const preview = read(resolve(core, 'web-glass-react-demo.vue'))
const registry = read(resolve(core, 'web-glass-examples.ts'))
const ids = [...registry.matchAll(/id: '([^']+)'/g)].map(match => match[1])
for (const entry of [resolve(import.meta.dirname, 'fixtures/mobile-glass.vue'), resolve(core,'web-glass-react.vue')]) {
  assert.match(read(entry), /web-glass-react-demo.vue/, 'Gallery and fixtures must share a renderer')
  assert.match(read(entry), /web-glass-examples/, 'Gallery and fixtures must share the registry')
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
const gallery = read(resolve(core,'components/MobileGlassGallery.vue'))
for (const [source, host] of inventory) {
  assert.ok(read(resolve(upstream,source)).trim().length)
  if (host === 'web-glass-tab-bar') {
    assert.ok(preview.includes('./web-glass-tab-bar.vue') && existsSync(resolve(core,host+'.vue')))
    continue
  }
  assert.ok(existsSync(resolve(core,'components',host + '.vue')),host)
  assert.ok(gallery.includes(host),host + ' missing in gallery')
}
assert.ok(gallery.includes('changeWithSweep'))
for (const f of files(resolve(core,'components'),'.vue')) {
  const code = read(resolve(core,'components',f))
  assert.doesNotMatch(code, /(?:from\s*|import\(\s*)['"](?:[^'"]*vendor\/liquid-glass|react(?:\/|['"])|@ui-sdk\/|\.\.\/web-glass(?:-track|-popup|-carousel)?['"])/, f + ' must use the renderer provider')
}
const pinned = [
  'glass-tab-bar-motion.ts','glass-adapt.ts','engine.ts','dom-snapshot.ts','glass-gather.ts','glass-sweep.ts','glass-wave-model.ts','glass-wave-renderer.ts',
  'controls/glass/draw.ts','controls/glass/physics.ts','controls/glass/runtime.ts','controls/glass/tokens.ts',
]
// Pin both sides of the reviewed tab-program extraction and async linker.
// Do not strip an arbitrary function or skip checking the shared shader sources.
function checkProgramAdapter(source, expected) {
  const spans = [
   /  prepare: .*? => void\n/,
   /(?:\/\/ The frosted tab returns before[^]*?)?function createEngine\(\): GlassEngine \| null \{/,
   /  let drawing = plain\n[^]*?(?=  const u = \(name: string\))/,
   /    const wanted = face \|\| r\?\.tab \|\| m\.frame \? facedOf[^]*?(?=    if \(drawing !== wanted\))/,
  ]
  const blocks = spans.map(pattern => {
    const match = source.match(pattern)
    assert.ok(match, 'Missing reviewed engine block ' + pattern)
    return match[0]
  })
  assert.equal(createHash('sha256').update(blocks.join('\0')).digest('hex'), expected,
    'Review the tab program and asynchronous shader linking before updating the pins')
  return spans.reduce((rest, pattern) => rest.replace(pattern, ''), source)
}
for (const file of pinned) {
  const local = read(resolve(core,'vendor/liquid-glass',file))
  const reference = read(resolve(upstream,file))
  if (file === 'engine.ts') {
    assert.match(local, /parallel\.COMPLETION_STATUS_KHR/)
    const adapted = checkProgramAdapter(local, '60514c0946125f130cd69bb06e4128232e83a6541f18d90bd8f87e627907e72d')
    const original = checkProgramAdapter(reference, '57e8a30d8d7674b74ed26626262a43875982c3554062288ab307f268b32e5e0b')
    assert.equal(adapted === original, true, 'Shared engine code or GLSL differs from upstream')
    continue
  }
  assert.equal(local === reference, true, file + ' diverged from the local checkout')
}
// Keep both the animation and the optics in sync. A change in demo geometry
// can look like a material defect. Verify every grid against the actual checkout.
const accordion = read(resolve(upstream,'glass-accordion.tsx'))
const scene = preview.match(/const gridOverrides: [^=]+ = (\{[^}]+\})/)?.[1]
assert.ok(scene, 'Missing paired demo grid geometry')
const gridOverrides = JSON.parse(scene)
for (const demo of ids) {
  const code = read(resolve(examples,demo+'.tsx'))
  const cols = code.match(/const COLS = (\d+)/)?.[1]
  const rows = code.match(/const ROWS = (\d+)/)?.[1]
  if (!cols || !rows) continue
  const dimensions = gridOverrides[demo] ?? [13,7]
  assert.deepEqual(dimensions,[Number(cols),Number(rows)],demo+' backdrop')
}
const surfaceKit = read(resolve(core,'web-glass.ts'))
assert.ok(surfaceKit.includes("host.addEventListener('glass-measure'") && surfaceKit.includes('corners = [corner,corner,bottom,bottom]'))
// Vue owns the DOM and selection. Keep the motion, optics and text painter in sync with GlassLens.
const lensSource = read(resolve(upstream,'glass-lens.tsx'))
const lensPort = read(resolve(core,'vendor/liquid-glass/glass-lens.ts'))
assert.ok(surfaceKit.includes('bindGlassLens(host, engine)'))
assert.ok(lensPort.includes('drawAround(around, root,') && !lensPort.includes('document.body'))
for (const [start,end] of [
  ['const OPTION_UNITS =','export type GlassLensProps'],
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
const cardOptics = read(resolve(upstream,'glass-card.tsx'))
for (const [source, params] of [[cardOptics,['const TINT = 0.85','tint: 0.62','borderWidth: 0.95','const BLUR = 3']],
  [accordion,['const TINT = 0.6','borderWidth: 0.3','frostMix: 0.89','const BLUR = 10.25']]]) {
  for (const param of params) assert.ok(source.includes(param),'Recheck card and accordion optics against '+param)
}
const folding = accordion.slice(accordion.indexOf('function onFrames('), accordion.indexOf('// ── The parts'))
  .replace("tiles.set(host, tile)", "tiles.set(host, tile)\n        write(host, tile) // Vue retains collapsed panels for measurement.")
  .replace("querySelector('button')", "querySelector<HTMLElement>('button,[role=button]')").trim()
const accordionPort = read(resolve(core,'vendor/liquid-glass/glass-accordion.ts'))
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
  assert.equal(createHash('sha256').update(pair.join('\0')).digest('hex'), pin, 'Review accordion adaptation ' + start)
  expectedFold = expectedFold.replace(pair[0], () => pair[1])
}
assert.equal(expectedFold === localFolding, true, 'Accordion frame, pill or tile logic differs from upstream')
const nativeFold = read(resolve(core,'glass-accordion-model.ts'))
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
assert.ok(springs.length && read(resolve(core,'glass-switch-model.ts')).includes(springs))
for (const adapter of ['web-glass-track.ts','native-glass-tracks.ts']) {
  for (const method of ['switchLens','rangeLens','drawCheck']) {
    assert.ok(read(resolve(core,adapter)).includes(method+'('),adapter+' must share '+method)
  }
}
const nativeTracks = read(resolve(core,'native-glass-tracks.ts'))
assert.doesNotMatch(nativeTracks,/\b(?:document|window|WebGL2RenderingContext)\b|from ['"][^'"]*(?:web-glass|react|\/engine|\/runtime)['"]/)
for (const source of ['physics.ts','tokens.ts']) {
  const local = read(resolve(core,'vendor/liquid-glass/controls/glass',source))
  assert.equal(local,read(resolve(upstream,'controls/glass',source)),source)
}
const range = read(resolve(upstream,'controls/RangeSlider.tsx'))
for (const source of ['const TRACK = 32','w: 245, h: 120','w: 132, h: 68','PRESS_LEAD = 22','md: 12','1 - 0.44 * pc','motionStretch = 3','motionSmoothing = 30'])
  assert.ok(range.includes(source),'Review RangeSlider motion and geometry '+source)
for (const path of ['web-glass-track.ts','components/MobileGlassSlider.vue']) {
  const adapter = read(resolve(core,path))
  assert.ok(adapter.includes('stepRange('),path+' must use RangeSlider springs')
}
const optics = read(resolve(core,'glass-track-optics.ts'))
assert.ok(optics.includes('rangeGeometry(') && optics.includes('pressedLens('))
const check = read(resolve(upstream,'controls/Checkbox.tsx'))
for (const fragment of ['const CAP = 1.2','const REST_BEND = 0.55','swell = 1.18','b * 0.13','[-0.27, 0.02]','[-0.08, 0.2]','[0.29, -0.2]']) {
  assert.ok(check.includes(fragment),'Review checkbox optics and stroke '+fragment)
}
const toggle = read(resolve(upstream,'controls/Switch.tsx'))
for (const fragment of ['w: 137, h: 60','w: 81, h: 51','sm: 22, md: 28, lg: 36','speed: 0.11, window: 80','lensScale = 1.55','refraction = 26','knobBounce = 0.3']) assert.ok(toggle.includes(fragment),fragment)
const counter = read(resolve(upstream,'glass-counter.tsx'))
const drums = counter.slice(counter.indexOf('export const REEL'), counter.indexOf('export type GlassCounterProps')).trim()
assert.ok(drums.length && read(resolve(core,'vendor/liquid-glass/glass-counter.ts')).includes(drums))
const dateReel = read(resolve(upstream,'glass-date-reel.tsx'))
const engine = read(resolve(core,'vendor/liquid-glass/glass-date-reel.ts'))
const drawing = dateReel.slice(dateReel.indexOf('class Reels {'),dateReel.indexOf('/** The names of a type')).trim()
const geometry = dateReel.slice(dateReel.indexOf('export const DATE_REEL'),dateReel.indexOf('const NODES = SIDE * 2 + 1')).trim()
assert.ok(drawing && geometry && engine.includes(drawing) && engine.includes(geometry), 'Date reel drawing or physics differ from the pinned source')
// Bind the same geometry, timing and motion as the React component. Keep
// framework state, business release gates and page sampling outside this test.
const slider = read(resolve(upstream,'glass-slide-to-confirm.tsx'))
const port = read(resolve(core,'vendor/liquid-glass/glass-slide.ts'))
for(const [from,to] of [['const OPTION_UNITS =','const MARK_GLOW ='],['const FILL_BULGE =','const bandOf ='],['const SPIN_AT =','// Track height'],['const CHEVRON =','const Spinner ='],['    const measure = () =>','          reflection: live.current.mirror']]) {
  const start=slider.indexOf(from), end=slider.indexOf(to,start)
  assert.ok(start>=0 && end>start && port.includes(slider.slice(start,end).trimEnd().replace("root.setAttribute('data-glass-value', (valueNow = now))", "{ root.setAttribute('data-glass-value', (valueNow = now)); root.setAttribute('aria-valuenow',now) }")),'slide mismatch '+from)
}
const carousel = read(resolve(upstream,'glass-carousel.tsx'))
const bend = carousel.slice(carousel.indexOf('const BENT ='), carousel.indexOf('export function GlassCarouselSlides'))
  .replace('function createBend(', 'export function createBend(').trim()
assert.ok(bend.length && read(resolve(core,'vendor/liquid-glass/glass-carousel.ts')).includes(bend))
console.log(`PASS ${inventory.length} Vue mappings + Sweep, ${docs.length} paired demos indexed, ${pinned.length} runtime files, accordion pills and tiles, counter drums, slide springs and optics, carousel edges and renderer import boundary`)

// The Vue catalog is optional for installations with just the React checkout.
const vueRoot = resolve(process.argv[3] || resolve(import.meta.dirname, '../../LiquidGlass-Vue'))
if (existsSync(resolve(vueRoot, 'src/site/ComponentDemo.vue'))) {
  const entry = read(resolve(vueRoot, 'src/components/index.ts'))
  const docs = read(resolve(vueRoot, 'src/site/ComponentDemo.vue'))
  const sample = read(resolve(core, 'web-glass-catalog.ts'))
  const names = [...docs.matchAll(/slug === '([\w-]+)'/g)].map(([, slug]) =>
    slug === 'sweep' ? 'sweepPage' : slug === 'toast' ? 'GlassToaster' :
      'Glass' + slug.replace(/(^|-)([a-z])/g, (_, _dash, c) => c.toUpperCase()))
  const stages = new Set([...sample.matchAll(/section\('([\w]+)'/g)].map(([, name]) => name))
  assert.deepEqual([...stages].sort(), names.sort(), 'Review every Vue demo, including additions')
  for (const name of names) assert.ok(entry.includes(name), 'Missing Vue export ' + name)
  const kit = JSON.parse(read(resolve(vueRoot, 'package.json')))
  const pro = JSON.parse(read(resolve(import.meta.dirname, '../package.json')))
  assert.equal(pro.dependencies[kit.name], kit.version, 'Align the installed renderer and reference source')
  assert.match(sample, /shape: 'circle'/)
  assert.match(sample, /snapPoints: \[\.32, \.6, \.9\]/)
  const styles = read(resolve(core, 'styles/vue-glass.css'))
  const upstreamStage = read(resolve(vueRoot, 'src/site/site.css'))
  for (const line of upstreamStage.split('\n').filter(line => line.includes('linear-gradient(115deg,') && line.includes('25px no-repeat'))) {
    assert.ok(styles.includes(line.trim()), 'Weather backdrop changed')
  }
  console.log('PASS Vue ' + kit.version + ', ' + names.length + ' catalog entries and compact weather stage')
}
