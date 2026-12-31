import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(name) {
  const source = coreSource(name + '.ts')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  new Function('exports', 'require', compiled.outputText)(exports, id => id.startsWith('./') ? load(id.slice(2)) : require(id))
  return exports
}

const { defaults, normalizeDisplay, displayTokens, compactTypeTokens, swatchInk } = load('display-settings')
const { normalizeHex, hexToHsv, hsvToHex, colorGrid } = load('theme-color')

test('hex editing accepts six digits with or without a hash and rejects partial drafts', () => {
  assert.equal(normalizeHex('c3ff22'), '#C3FF22')
  assert.equal(normalizeHex(' #c3FF22 '), '#C3FF22')
  for (const value of ['', '#abc', '#00ff0g', '1234567', '##ABCDEF']) assert.equal(normalizeHex(value), '')
})

test('color tracks and samples preserve exact hex values through HSV, including achromatic colors', () => {
  const { h, s, v } = hexToHsv('#C3FF22')
  assert.deepEqual([h, s, v].map(Math.round), [76, 87, 100])
  assert.equal(hexToHsv('#FFFFFF', 80).h, 80)
  assert.equal(hsvToHex(360, 100, 100), '#FF0000')
  assert.equal(new Set(colorGrid.flat()).size, 120)
  for (const hex of ['#000000', '#FFFFFF', '#C3FF22', '#5145BF', ...colorGrid.flat()]) {
    const color = hexToHsv(hex)
    assert.equal(hsvToHex(color.h, color.s, color.v), hex)
  }
})

test('filled account icons use a square soft surface in both monochrome schemes', () => {
  for (const dark of [false, true]) {
    const icon = displayTokens({ ...defaults, icons: '填充', style: '单色' }, 'forest', dark, true)
    assert.equal(icon['--mobile-list-icon-size'], '32px')
    assert.equal(icon['--mobile-row-icon-fill'], icon['--mobile-workspace-accent-surface'])
    assert.notEqual(icon['--mobile-row-icon-fill'], icon['--mobile-workspace-accent'])
    assert.equal(icon['--mobile-glass-reflection'], dark ? '8%' : '6%')
    assert.equal(displayTokens(defaults, 'forest', dark, true)['--mobile-row-icon-fill'], 'transparent')
  }
})

test('all tabs default to sliding and respect stored or inherited fade until reset', () => {
  const { displayForStorage } = load('display-settings')
  const old = globalThis.uni
  globalThis.uni = { getStorageSync: key => key === 'saved' ? { motion: '淡入' } : { glass: '无' } }
  try {
    assert.equal(defaults.motion, '滑动')
    assert.equal(normalizeDisplay({ motion: 'invalid' }).motion, '滑动')
    const app = displayForStorage('new')
    assert.equal(app.settings.motion, '滑动')
    assert.equal(app.settings.glass, '无')
    assert.equal(displayForStorage('saved').settings.motion, '淡入')
    app.inherit({ motion: '淡入' })
    assert.equal(app.settings.motion, '淡入')
    app.inherit({ glass: '无' })
    assert.equal(app.settings.motion, '滑动')
    app.update({ motion: '淡入' })
    app.update(defaults)
    assert.equal(app.settings.motion, '滑动')
  } finally {
    if (old === undefined) delete globalThis.uni
    else globalThis.uni = old
  }
})

test('the workspace overlay does not overwrite standalone preferences, even after edits', () => {
  const { displayForStorage } = load('display-settings')
  const writes = []
  const old = globalThis.uni
  globalThis.uni = { getStorageSync: () => ({ icons: '线框' }), setStorageSync: (...args) => writes.push(args) }
  try {
    const embedded = displayForStorage('embedded')
    embedded.inherit({ icons: '填充', font: 'invalid', color: 'url(invalid)', scale: 105 })
    assert.equal(embedded.settings.icons, '填充')
    assert.equal(embedded.settings.scale, 105)
    assert.equal(embedded.settings.font, defaults.font)
    assert.equal(embedded.settings.color, '')
    embedded.update({ glass: '极致' })
    assert.equal(writes.length, 0)
    const standalone = displayForStorage('standalone')
    assert.equal(standalone.settings.icons, '线框')
    standalone.update({ motion: '滑动' })
    assert.equal(writes.length, 1)
    assert.equal(writes[0][0], 'standalone')
  } finally {
    if (old === undefined) delete globalThis.uni
    else globalThis.uni = old
  }
})

test('compact tabs keep the same title at system and custom font sizes', () => {
  for (const account of [false, true]) {
    const normal = compactTypeTokens(100, account)
    assert.equal(normal['--mobile-header-title-size'], '18px')
    assert.equal(normal['--mobile-type-body'], account ? '16px' : '14px')
    const large = compactTypeTokens(140, account)
    assert.equal(large['--mobile-header-title-size'], '25px')
    assert.equal(large['--mobile-list-label-size'], account ? '22px' : '20px')
    const custom = displayTokens({ ...defaults, scale: 140 }, 'forest', false, account)
    for (const [key, value] of Object.entries(large)) assert.equal(custom[key], value)
  }
})
test('section links follow the compact label size without shrinking the tap target', () => {
  const source = coreSource('components/MobileSectionHeading.vue')
  const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
  const { initScopedPreContext } = require('@dcloudio/uni-cli-shared/dist/preprocess/context')
  const { preUVueContext } = initScopedPreContext('app-harmony', undefined, undefined, true)
  const css = preprocess(source.split('<style scoped lang="scss">')[1].split('</style>')[0], {
    ...preUVueContext, VUE3_VAPOR: true
  }, { type: 'css' })
  assert.match(css, /\.mobile-section-heading__link,\s*\.mobile-section-heading__arrow\s*\{[^}]*font-size:\s*var\(--mobile-type-label, 13px\)/)
  assert.match(css, /\.mobile-section-heading__link\s*\{[^}]*font-weight:\s*700/)
  assert.match(css, /\.mobile-section-heading__action\s*\{[^}]*min-height:\s*44px/)
  assert.match(css, /\.mobile-section-heading__action\s*\{[^}]*min-width:\s*44px/)
  for (const [scale, label, heading, title] of [[80, 12, 12, 14], [100, 13, 15, 18], [140, 18, 21, 25]]) {
    const tokens = compactTypeTokens(scale, false)
    assert.equal(tokens['--mobile-type-label'], label + 'px')
    assert.equal(tokens['--mobile-type-heading'], heading + 'px')
    assert.equal(tokens['--mobile-header-title-size'], title + 'px')
  }
})

test('invalid local settings cannot become CSS or unsupported controls', () => {
  assert.deepEqual(normalizeDisplay(null), defaults)
  assert.deepEqual(normalizeDisplay({ scale: 500, color: 'url(data:)', motion: false, dock: 'unknown' }), defaults)
  assert.equal(normalizeDisplay({ scale: 81 }).scale, 0)
  const saved = { ...defaults, scale: 140, color: '#ffAAb0', dock: '固定', glass: '极致' }
  assert.deepEqual(normalizeDisplay(saved), saved)
})

function luminance(hex) {
  const values = hex.match(/../g)
  return values.reduce((sum, value, index) => {
    const channel = Number.parseInt(value, 16) / 255
    return sum + [0.2126, 0.7152, 0.0722][index] * (channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  }, 0)
}
test('the palette check stays visible on light, dark and custom swatches', () => {
  for (const color of ['#000000', '#ffffff', '#5145bf', '#777777', '#e54545', '#fefe00', '#70DACA']) {
    const fill = luminance(color.slice(1))
    const mark = luminance(swatchInk(color).slice(1))
    assert.ok((Math.max(fill, mark) + .05) / (Math.min(fill, mark) + .05) >= 4.5, color)
  }
})

test('accent text stays readable on pages, groups and selections with custom colors', () => {
  const seeds = ['', '#000000', '#FFFFFF', '#fefe00', '#70DACA', '#e54545']
  for (const color of seeds) for (const style of ['鲜明', '柔和', '染色', '单色']) {
    for (const mode of ['light', 'dark', 'black']) {
      const black = mode === 'black' ? '纯黑' : '标准'
      const roles = displayTokens({ ...defaults, color, style, scale: 140, black }, 'forest', mode !== 'light', true)
      if (mode === 'black') {
        assert.equal(roles['--mobile-workspace-canvas'], '#000000')
        assert.equal(roles['--mobile-canvas-wash'], 'none')
      }
      const ink = roles['--mobile-workspace-accent'].slice(1)
      const accent = luminance(ink)
      if (mode !== 'black') {
        // Composite the strongest sign-in glow over the actual page base.
        const base = roles['--mobile-workspace-canvas'].slice(1)
        const amount = mode === 'dark' ? .16 : .12
        const wash = base.replace(/../g, (pair, i) => {
          const channel = parseInt(pair, 16) * (1 - amount) + parseInt(ink.slice(i, i + 2), 16) * amount
          return Math.round(channel).toString(16).padStart(2, '0')
        })
        const bg = luminance(wash)
        assert.ok((Math.max(accent, bg) + .05) / (Math.min(accent, bg) + .05) >= 4.5,
          [color, style, mode, 'sign-in'].join(' '))
      }
      for (const role of ['canvas', 'surface', 'accent-surface', 'on-accent']) {
        const bg = luminance(roles['--mobile-workspace-' + role].slice(1))
        const ratio = (Math.max(accent, bg) + .05) / (Math.min(accent, bg) + .05)
        assert.ok(ratio >= 4.5, [color, style, mode, role, ratio].join(' '))
      }
      assert.equal(roles['--mobile-type-body'], '22px')
      assert.ok(Object.values(roles).every(value => !value.includes('var(')))
    }
  }
})

test('the login and body share the selected tint, including pure black and neutral styles', () => {
  for (const dark of [false, true]) {
    const tokens = (style, preset, color = '') =>
      displayTokens({ ...defaults, style, color }, preset, dark, false)
    for (const preset of ['indigo', 'ocean', 'forest']) {
      const palette = tokens('鲜明', preset)
      assert.equal(palette['--mobile-auth-canvas'], palette['--mobile-workspace-canvas'])
      assert.equal(palette['--mobile-canvas-wash'], undefined)
    }
    const background = (style, preset, color) => tokens(style, preset, color)['--mobile-workspace-canvas']
    assert.notEqual(background('鲜明', 'indigo'), background('鲜明', 'forest'))
    assert.equal(background('单色', 'indigo'), background('单色', 'forest'))
    assert.equal(background('鲜明', 'indigo', '#9d3512'), background('鲜明', 'ocean', '#9d3512'))
    const black = displayTokens({ ...defaults, black: '纯黑' }, 'forest', dark, false)
    assert.equal(black['--mobile-auth-canvas'] === '#000000', dark)
    assert.equal(black['--mobile-canvas-wash'] === 'none', dark)
  }
})
