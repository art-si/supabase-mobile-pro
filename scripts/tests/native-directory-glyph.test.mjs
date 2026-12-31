import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

function load(name) {
  const { outputText } = ts.transpileModule(coreSource(name + '.ts'), {
    compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}
const { applicationGlyphInk, nativeDirectoryGlyph } = load('native-directory-glyph')
const paths = { work:'M0 0h24v24z' }

test('native directory glyphs preserve geometry and use the selected theme ink', () => {
  for (const color of ['#5145bf','#B6ACE8']) {
    const [prefix, data] = nativeDirectoryGlyph(paths, 'work', color).split(',')
    assert.equal(prefix, 'data:image/svg+xml;base64')
    const svg = Buffer.from(data, 'base64').toString('ascii')
    assert.match(svg, /width="96" height="96" viewBox="0 0 24 24"/)
    assert.ok(svg.includes('<path fill="' + color + '" d="' + paths.work + '"/>'))
  }
})

test('unknown names, markup, external images and malformed colors keep the fallback', () => {
  for (const name of ['unknown', 'constructor', '__proto__', 'toString'])
    assert.equal(nativeDirectoryGlyph(paths, name, '#123456'), '')
  for (const color of ['#fff', 'var(--accent)', 'url(https://invalid)', '#123456" stroke="red'])
    assert.equal(nativeDirectoryGlyph(paths, 'work', color), '')
  for (const work of ['M0 0"/><image href="x', 'M0 0&', 'M' + '1'.repeat(4096), 'data:image/png;base64,', null])
    assert.equal(nativeDirectoryGlyph({ work }, 'work', '#123456'), '')
})

test('application switcher uses the H5 brand and accent priority and muted grayscale', () => {
  const palette = { '--mobile-workspace-accent':'#16a167', '--mobile-workspace-muted':'#566174' }
  assert.equal(applicationGlyphInk(true, '#FF3344', palette), '#FF3344')
  assert.equal(applicationGlyphInk(true, '', palette), '#16a167')
  assert.equal(applicationGlyphInk(false, '#FF3344', palette), '#606060')
  assert.equal(applicationGlyphInk(false, '#FF3344'), '')
  assert.equal(applicationGlyphInk(true, ''), '')
})
