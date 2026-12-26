// Run from the Pro root using Node and the repository's pinned subset-font.
// node scripts/build-native-sc-font.mjs <path-to-pinned-ttf> [--check]
// --check regenerates entirely in memory and compares existing files.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import subsetFont from 'subset-font'

const root = resolve(import.meta.dirname, '..')

const fonts = resolve(root, 'packages/mobile-core/assets/fonts')
const input = process.argv.slice(2).find(arg => arg !== '--check')
assert.ok(input, 'Provide Noto Sans SC 2.04 variable TTF as the first argument')
const source = readFileSync(input)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
assert.equal(digest(source), '763146584cf0710223441356b4395e279021b0806c196614377a7a0174ae074a')
const han = new Set()
function collect(path) {
  for (const char of readFileSync(path, 'utf8').match(/\p{Script=Han}/gu) ?? []) han.add(char)
}
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory() && !['_mobile-core', 'node_modules', 'dist', 'build', '.git'].includes(entry.name)) walk(path)
    else if (entry.isFile() && /\.(?:[cm]?[jt]sx?|u?vue|[ue]ts|s?css|html|json5?|xml|plist|txt|java|kt|md)$/i.test(entry.name)) collect(path)
  }
}

collect(join(fonts, 'common-han.txt'))
walk(join(root, 'packages/mobile-core/src'))
walk(join(root, 'modules/supabase-mobile-fishing/src'))
const marks = '　、。，；：？！“”‘’《》〈〉「」『』【】〔〕（）［］｛｝…—·～－％￥'
const text = [...new Set([...han, ...marks])].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)).join('')

function tables(b) {
  assert.equal(b.readUInt32BE(0), 0x10000)
  const result = {}
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const p = 12 + 16 * i
    result[b.toString('ascii', p, p + 4)] = {
      offset: b.readUInt32BE(p + 8), length: b.readUInt32BE(p + 12), check: p + 4
    }
  }
  return result
}
function checksum(b, start = 0, length = b.length) {
  let sum = 0
  for (let i = start; i < start + length; i += 4) sum = (sum + b.readUInt32BE(i)) >>> 0
  return sum
}

// HarfBuzz pins outlines and usWeightClass, but retains the variable font's
// base PostScript name on each instance. Keep all licensing entries intact.
function nameInstance(bytes, wght, style) {
  const t = tables(bytes)
  const name = t.name.offset, head = t.head.offset, os = t['OS/2'].offset
  const family = 'ProSC' + wght
  const names = { 1: family, 2: style,
    3: '2.04;Pro;' + family, 4: family, 6: family }
  assert.equal(bytes.readUInt16BE(os + 4), wght)
  const strings = new Map()
  const records = new Set()
  for (let i = 0; i < bytes.readUInt16BE(name + 2); i++) {
    const pos = name + 6 + i * 12
    const id = bytes.readUInt16BE(pos + 6)
    const len = bytes.readUInt16BE(pos + 8)
    const start = name + bytes.readUInt16BE(name + 4) + bytes.readUInt16BE(pos + 10)
    const replacement = names[id]
    if (strings.has(start)) assert.equal(strings.get(start), replacement)
    strings.set(start, replacement)
    if (!replacement) continue
    assert.equal(bytes.readUInt16BE(pos), 3)
    const text = Buffer.from(replacement, 'utf16le').swap16()
    assert.ok(text.length <= len)
    bytes.fill(0, start, start + len)
    text.copy(bytes, start)
    bytes.writeUInt16BE(text.length, pos + 8)
    records.add(id)
  }
  assert.equal(records.size, 5)
  // The subset is CJK-only. Harmony vertically centres these glyphs by
  // ascender/descender, whereas the H5 system stack also has a Latin run.
  // Shift the baseline by 0.052 em within the same line advance. Do not
  // shrink the Win clipping limits or touch the glyphs' individual bounds.
  const shift = Math.round(bytes.readUInt16BE(head + 18) * .052)
  for (const start of [t.hhea.offset + 4, os + 68]) {
    for (const pos of [start, start + 2]) bytes.writeInt16BE(bytes.readInt16BE(pos) - shift, pos)
  }
  bytes.writeUInt16BE(wght === 700 ? 1 : 0, head + 44)
  bytes.writeUInt16BE((bytes.readUInt16BE(os + 62) & ~96) | (wght === 700 ? 32 : 64), os + 62)
  bytes.writeUInt32BE(0, head + 8)
  for (const { offset, length, check } of Object.values(t)) bytes.writeUInt32BE(checksum(bytes, offset, length), check)
  bytes.writeUInt32BE((0xb1b0afba - checksum(bytes)) >>> 0, head + 8)
  assert.equal(checksum(bytes), 0xb1b0afba)
}


// This pinned character set uses only BMP code points. Reject an unexpected
// cmap format rather than silently dropping supplementary Han characters.
function codepoints(b) {
  const c = tables(b).cmap.offset
  const points = new Map()
  for (let i = 0; i < b.readUInt16BE(c + 2); i++) {
    const p = c + b.readUInt32BE(c + 8 + i * 8)
    assert.equal(b.readUInt16BE(p), 4)
    const count = b.readUInt16BE(p + 6) / 2
    for (let j = 0; j < count; j++) {
      const last = p + 14 + j * 2
      const first = last + count * 2 + 2
      const delta = b.readInt16BE(first + count * 2)
      const base = first + count * 4
      const off = b.readUInt16BE(base)
      const from = b.readUInt16BE(first), to = b.readUInt16BE(last)
      for (let cp = from; cp <= to && cp !== 65535; cp++) {
        const raw = off ? b.readUInt16BE(base + off + (cp - from) * 2) : cp
        const gid = (raw + delta) & 65535
        if ((!off || raw) && gid) points.set(String.fromCodePoint(cp), gid)
      }
    }
  }
  return points
}

function inspectNames(b) {
  const n = tables(b).name.offset
  const entries = {}
  for (let i = 0; i < b.readUInt16BE(n + 2); i++) {
    const p = n + 6 + 12 * i
    if (b.readUInt16BE(p) !== 3 || b.readUInt16BE(p + 4) !== 1033) continue
    const start = n + b.readUInt16BE(n + 4) + b.readUInt16BE(p + 10)
    const bytes = Buffer.from(b.subarray(start, start + b.readUInt16BE(p + 8)))
    entries[b.readUInt16BE(p + 6)] = bytes.swap16().toString('utf16le')
  }
  return entries
}

function glyphRecords(b) {
  const t = tables(b)
  const cmap = codepoints(b)
  assert.deepEqual(new Set(cmap.keys()), new Set(text), 'Coverage must match the input exactly')
  const long = b.readInt16BE(t.head.offset + 50) === 1
  const offset = i => t.glyf.offset + (long
    ? b.readUInt32BE(t.loca.offset + i * 4)
    : b.readUInt16BE(t.loca.offset + i * 2) * 2)
  const shapes = new Map()
  for (const char of han) {
    const gid = cmap.get(char)
    const shape = b.subarray(offset(gid), offset(gid + 1))
    assert.ok(shape.length > 0, 'Empty Han glyph ' + char)
    shapes.set(char, shape)
  }
  return shapes
}
const oflName = 'NotoSansSC-OFL.txt'
const ofl = readFileSync(join(fonts, oflName))
const sourceNames = inspectNames(source)
const axis = tables(source).fvar.offset
const first = axis + source.readUInt16BE(axis + 4)
assert.equal(source.readUInt16BE(axis + 8), 1)
assert.equal(source.toString('ascii', first, first + 4), 'wght')
const range = [4, 8, 12].map(delta => source.readInt32BE(first + delta) / 65536)
assert.deepEqual(range, [100, 100, 900])
assert.match(sourceNames[13], /SIL Open Font License, Version 1\.1/)
assert.match(ofl.toString(), /SIL OPEN FONT LICENSE Version 1\.1/)
const report = {
  source: { family: sourceNames[1], version: sourceNames[5], sha256: digest(source),
    weightAxisMinDefaultMax: range, copyright: sourceNames[0], license: sourceNames[13] },
  licenseFile: { file: oflName, sha256: digest(ofl) },
  coverage: { han: han.size, marks, characters: [...text].length, utf8Sha256: digest(text) },
  files: []
}
const generated = new Map()
let previous
for (const [wght, style] of [[400, 'Regular'], [500, 'Medium'], [700, 'Bold']]) {
  const bytes = await subsetFont(source, text, {
    targetFormat: 'truetype',
    variationAxes: { wght },
    dropTables: ['STAT'],
    preserveNameIds: [0, 7, 8, 9, 10, 11, 12, 13, 14]
  })
  nameInstance(bytes, wght, style)
  const name = 'pro-sc-' + wght + '.ttf'
  const t = tables(bytes)
  const names = inspectNames(bytes)
  assert.equal(names[1], 'ProSC' + wght)
  assert.equal(names[6], names[1])
  assert.equal(names[2], style)
  for (const id of [0, 7, 8, 9, 10, 11, 13, 14]) assert.equal(names[id], sourceNames[id])
  const variationTables = ['fvar', 'gvar', 'avar', 'cvar', 'HVAR', 'VVAR', 'MVAR', 'STAT'].filter(tag => t[tag])
  assert.deepEqual(variationTables, [])
  const shapes = glyphRecords(bytes)
  if (previous) {
    const different = [...han].filter(c => !previous.get(c).equals(shapes.get(c)))
    assert.ok(different.includes('荐') && different.includes('钓'))
    report.files.at(-1).hanDifferentFromNextWeight = different.length
  }
  previous = shapes
  report.files.push({ name, family: names[1], style: names[2], bytes: bytes.length,
    sha256: digest(bytes), usWeightClass: bytes.readUInt16BE(t['OS/2'].offset + 4),
    glyphs: bytes.readUInt16BE(t.maxp.offset + 4), variationTables,
    glyfSha256: digest(bytes.subarray(t.glyf.offset, t.glyf.offset + t.glyf.length)),
    checksum: checksum(bytes).toString(16) })
  generated.set(name, bytes)
}
const check = process.argv.includes('--check')

for (const [name, bytes] of generated) {
  const file = join(fonts, name)
  if (check) assert.equal(digest(readFileSync(file)), digest(bytes), name + ' differs from the regenerated file')
  else writeFileSync(file, bytes)
}
const json = JSON.stringify(report, null, 2) + '\n'

process.stdout.write(json)
