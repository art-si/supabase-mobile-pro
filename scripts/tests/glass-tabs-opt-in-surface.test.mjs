import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const component = source('packages/mobile-core/src/components/navigation/MobileSegmented/index.vue')
const styles = source('packages/mobile-core/src/styles/glass/glass-controls.scss')

test('the hybrid surface is an explicit choice, independent from layout and selection', () => {
  assert.ok(component.includes("surface?: 'hybrid'"))
  assert.ok(component.includes(':data-surface="surface"'))
  assert.ok(!component.includes("surface: 'hybrid'"))
  assert.ok(styles.includes('.mobile-segmented[data-surface="hybrid"]'))
})

test('hybrid uses the upstream translucent pressed chip in both palettes, not the tinted white option', () => {
  for (const [track, chip] of [['255 255 255', '7.5%'], ['38 38 38', '34%']]) {
    assert.ok(styles.includes('--mobile-tabs-hybrid-track:rgb(' + track + ' / 70%)'))
    assert.ok(styles.includes('--mobile-tabs-hybrid-mark:rgb(0 0 0 / ' + chip + ')'))
  }
  assert.ok(styles.includes('--lens-selection:var(--mobile-tabs-hybrid-mark)'))
  assert.ok(styles.includes('--lens-track:var(--mobile-tabs-hybrid-track)'))
  assert.ok(styles.includes(':deep(> [data-glass-highlight])'))
})
