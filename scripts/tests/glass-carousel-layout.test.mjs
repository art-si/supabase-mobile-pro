import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

const source = coreSource('glass-carousel-layout.ts')
const { outputText } = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const api = {}
Function('exports',outputText)(api)
const layout = api.carouselLayout

test('both documentation carousels use the same 210 by 48 indicator at 353px',()=>{
  const row = layout(353,299,false,7,true)
  const column = layout(353,512,true,7,true)
  for (const c of [row,column]) {
    assert.equal(c.mode,'normal')
    assert.deepEqual([c.pill,c.button,c.dot,c.bar,c.step,c.activeStep],[210,48,8,24,24,40])
    assert.equal(c.pill+c.button+c.gap,266)
  }
  assert.ok(Math.abs(row.slide-254.16)<1e-6)
  assert.equal(column.slide,301)
  assert.equal(353-2*(column.button+16),225)
  assert.equal(column.gutter,97.5)
})

test('a vertical rail compacts at the inclusive height and width boundaries',()=>{
  assert.equal(layout(341,421,true,7,true).mode,'normal')
  for(const [width,height] of [[340,512],[353,420],[353,341]]){
    const c=layout(width,height,true,7,true)
    assert.equal(c.mode,'column')
    assert.deepEqual([c.button,c.icon,c.gap,c.pill,c.step,c.activeStep],[32,14,8,156,18,30])
  }
  const short=layout(353,340,true,7,true)
  assert.equal(short.mode,'column-short')
  assert.deepEqual([short.button,short.icon,short.gap,short.pill,short.step,short.activeStep],[32,14,4,124,14,26])
})

test('the horizontal row considers the optional play control before shrinking the dots',()=>{
  assert.equal(layout(340,299,false,7,true).mode,'normal')
  assert.equal(layout(339,299,false,7,true).mode,'compact')
  const exact=layout(194,299,false,7,true)
  assert.equal(exact.pill+exact.gap+exact.button,194)
  assert.equal(exact.mode,'compact')
  assert.equal(layout(193,299,false,7,true).mode,'tight')
  assert.equal(layout(193,299,false,7,false).mode,'compact')
  assert.equal(layout(353,299,false,11,true).mode,'tight')
  assert.equal(layout(353,299,false,11,false).mode,'normal')
  assert.equal(layout(353,299,false,11,true).bar,18)
  assert.equal(layout(24,120,true,0,false).slide,0)
})
