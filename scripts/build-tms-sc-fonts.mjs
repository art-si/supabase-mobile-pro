// Rebuild native faces from the exact H5 subset. No downloads or external font source.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import subsetFont from 'subset-font'
import { nameInstance, tables } from './font-instance.mjs'
import { tmsWeights } from './mobile-text.mjs'

const fonts = resolve(import.meta.dirname, '../packages/mobile-core/assets/fonts')

export async function buildTmsFonts(check = false) {
  const source = readFileSync(join(fonts, 'tms-sans-sc.woff2'))
  const sass = readFileSync(join(fonts, '../../src/styles/base/font.scss'), 'utf8')
  assert(sass.includes(source.toString('base64')), 'Refresh H5 font.scss before generating native text faces')
  let expectedMap
  for (const weight of tmsWeights) {
    const bytes = await subsetFont(source, '', {
      keepAllGlyphs: true, targetFormat: 'truetype', variationAxes: { wght: weight },
      dropTables: ['STAT'], preserveNameIds: [0, 7, 8, 9, 10, 11, 12, 13, 14]
    })
    const style = weight === 400 ? 'Regular' : weight === 700 ? 'Bold' : 'W' + weight
    nameInstance(bytes, weight, style, { family: 'TmsSC' + weight, shiftEm: 0 })
    const { cmap, fvar, gvar } = tables(bytes)
    assert(!fvar && !gvar, 'Expect a pinned font')
    const mapping = bytes.subarray(cmap.offset, cmap.offset + cmap.length)
    expectedMap ??= mapping
    assert(mapping.equals(expectedMap), 'Cmap differs across TMS weights')
    const target = join(fonts, 'tms-sc-' + weight + '.ttf')
    if (check) assert(readFileSync(target).equals(bytes), 'Stale native face ' + weight)
    else writeFileSync(target, bytes)
  }
}

if (typeof process !== 'undefined' && process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await buildTmsFonts(process.argv.includes('--check'))
}
