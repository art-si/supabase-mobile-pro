import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/weixin-capsule.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext }
})
const { weixinCapsuleLayout } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))

test('aligns 44px targets to the menu and leaves an 8px gap on the right', () => {
  const menu = { left: 285, right: 370, top: 54, bottom: 86, height: 32 }
  const row = weixinCapsuleLayout(44, 375, menu)
  assert.equal(row.rowTop + 22, (menu.top + menu.bottom) / 2)
  assert.equal(375 - row.endInset, menu.left - 8)
  assert.equal(row.clearance, 96)
})

test('keeps controls inside the status bar safe area on an iPhone with a shallow gap', () => {
  const menu = { left: 296, right: 383, top: 51, bottom: 82, height: 31 }
  const row = weixinCapsuleLayout(47, 390, menu)
  assert.equal(row.rowTop, 47)
  assert.equal(row.endInset, 102)
  assert.equal(row.clearance, 86)
})

test('recomputes on resize and falls back below the menu if the usable row is too short', () => {
  const menu = { left: 735, right: 820, top: 9, bottom: 41, height: 32 }
  assert.equal(weixinCapsuleLayout(0, 844, menu).endInset, 117)
  assert.deepEqual(weixinCapsuleLayout(0, 375, menu), { clearance: 50 })
  assert.deepEqual(weixinCapsuleLayout(0, 290, { ...menu, left: 195, right: 282 }), { clearance: 50 })
})

test('missing or invalid launch dimensions keep full fallback clearance', () => {
  for (const menu of [undefined, { height: 0, top: 0, bottom: 0 }, { height: 32, top: 0, bottom: 32 }]) {
    assert.deepEqual(weixinCapsuleLayout(47, 390, menu), { clearance: 95 })
  }
})
