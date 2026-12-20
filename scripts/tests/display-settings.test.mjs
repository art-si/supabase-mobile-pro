import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(name) {
  const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  new Function('exports', 'require', compiled.outputText)(exports, id => id === './theme' ? load('theme') : require(id))
  return exports
}

const { defaults, normalizeDisplay, displayTokens, compactTypeTokens } = load('display-settings')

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
test('accent text stays readable on custom canvases including extreme seed colors', () => {
  for (const dark of [false, true]) for (const color of ['#000000', '#FFFFFF', '#fefe00', '#70DACA', '#e54545']) {
    const roles = displayTokens({ ...defaults, color, scale: 140, black: '纯黑' }, 'forest', dark, true)
    const canvas = roles['--mobile-workspace-canvas']
    if (dark) assert.equal(canvas, '#000000')
    const [low, high] = [canvas, roles['--mobile-workspace-accent']].map(hex => luminance(hex.slice(1))).sort((a,b) => a-b)
    assert.ok((high + .05) / (low + .05) >= 4.5)
    assert.equal(roles['--mobile-type-body'], '22px')
    assert.ok(Object.values(roles).every(value => !value.includes('var(')))
  }
})
