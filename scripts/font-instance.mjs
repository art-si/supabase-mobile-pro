import assert from 'node:assert/strict'

export function tables(b) {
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
export function checksum(b, start = 0, length = b.length) {
  let sum = 0
  for (let i = start; i < start + length; i += 4) sum = (sum + b.readUInt32BE(i)) >>> 0
  return sum
}

// HarfBuzz pins outlines and usWeightClass, but retains the variable font's
// base PostScript name on each instance. Keep all licensing entries intact.
export function nameInstance(bytes, wght, style, { family = 'ProSC' + wght, shiftEm = .052 } = {}) {
  const t = tables(bytes)
  const name = t.name.offset, head = t.head.offset, os = t['OS/2'].offset
  const names = { 1: family, 2: style,
    3: (shiftEm ? '2.04;Pro;' : 'Pro;') + family, 4: family, 6: family }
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
  // Only the ProSC subset is CJK-only. Harmony vertically centres these glyphs by
  // ascender/descender, whereas the H5 system stack also has a Latin run.
  // Shift the baseline by 0.052 em within the same line advance. Do not
  // shrink the Win clipping limits or touch the glyphs' individual bounds.
  const shift = Math.round(bytes.readUInt16BE(head + 18) * shiftEm)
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
