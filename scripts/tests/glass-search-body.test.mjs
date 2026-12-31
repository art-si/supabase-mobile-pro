import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

function compile(name) {
  const source = coreSource(name + '.ts')
  const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  return new Function('exports','require',compiled)
}
const api = {}, timing = {}
compile('search-reveal-motion')(timing)
compile('web-glass-search')(api,key=>key === './search-reveal-motion' ? timing : {})
const measure = (rowHeight, outerHeight, body) => {
  const css = new Map()
  if (body) css.set('--mobile-search-body-height',body)
  const panel={offsetHeight:outerHeight,style:{getPropertyValue:(k)=>css.get(k)??'',setProperty:(k,v)=>css.set(k,v),removeProperty:(k)=>css.delete(k)}}
  return {css,host:{parentElement:panel,offsetHeight:rowHeight,querySelectorAll:()=>[]}}
}

test('business Search uses full measured absolute list and real row height; explicitly returns to one closed body',()=>{
  const {css,host}=measure(50,50,'135px')
  const glass=api.searchDroplets(host,true)
  glass.measure()
  glass.step(0,true)
  assert.equal(glass.height,135)
  assert.equal(css.get('--search-reveal'),'85px')
  assert.deepEqual(glass.paint(361),[])
  assert.equal(glass.pull,0)
  css.delete('--mobile-search-body-height')
  glass.measure()
  glass.step(0,true)
  assert.equal(glass.height,50)
  assert.equal(css.get('--search-reveal'),'0px')
  glass.dispose()
  assert.equal(css.has('--search-reveal'),false)
})

test('layered sample continues to use its normal-flow height, not the business measure',()=>{
  const {css,host}=measure(48,176,'415px')
  const glass=api.searchDroplets(host)
  glass.measure()
  glass.step(0,true)
  assert.equal(glass.height,176)
  assert.equal(css.get('--search-reveal'),'128px')
})
