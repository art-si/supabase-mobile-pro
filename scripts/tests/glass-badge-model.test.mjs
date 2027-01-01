import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

function load(name) {
  const source=coreSource(name+'.ts')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {badgeInk,badgeMotion}=load('glass-badge-model')

test('compact Vapor glass badges match the H5 shadow and keep the rim out of layout',()=>{
  const source=coreSource('components/MobileGlassBadge.vue')
  const script=source.split('<script setup lang="ts">')[1].split('</script>')[0]
  assert.match(source,/var\(--lens-rim\),0 3px 8px var\(--glass-shade,#14142a12\)/)
  assert.match(source,/\.glass-badge__rim\s*\{[^}]*position:absolute;[^}]*pointer-events:none;/)
  assert.doesNotMatch(glassScript(script,'H5'),/const compactGlass/)
  for(const target of ['APP_ANDROID','APP_HARMONY']){
    const native=glassScript(script,target)
    const body=native.slice(native.indexOf('const compactGlass ='),native.indexOf('const widthPx ='))
    const read=Function('props','glass','flowing','palette','computed',body+'\nreturn compactGlass')
    const style=(props,enabled=true,flow=false,colors={})=>
      read(props,{value:enabled},{value:flow},{value:colors},f=>f())
    const compact={compact:true}
    const light=style(compact)
    assert.equal(light.shadow,'0 3px 8px rgba(20,20,42,.071)')
    const dark=style({...compact,warm:true},true,false,{'--mobile-glass-track':'#34353b','--glass-shade':'rgba(0,0,0,.36)'})
    assert.equal(dark.shadow,'0 3px 8px rgba(0,0,0,.36)')
    assert.notDeepEqual(dark.rim,light.rim)
    assert.equal(style({}),undefined)
    assert.equal(style(compact,false),undefined)
    assert.equal(style(compact,true,true),undefined)
    assert.equal(style({...compact,counter:true}),undefined)
  }
})

test('a badge loops by measured word width with the official gap, midpoint and square',()=>{
  const text=[], dots=[]
  const ctx={
    measureText:()=>({width:24}),
    fillText(...args){text.push([this.fillStyle,...args])},
    fillRect(...args){dots.push([this.fillStyle,...args])},
  }
  badgeInk(ctx,'推荐','#171717','#78350f',64,22,.5,false)
  assert.equal(ctx.textAlign,'left')
  assert.deepEqual(text[2],['#171717','推荐',24,11.5])
  assert.deepEqual(dots[2],['#78350f',16,9.5,4,4])
  assert.equal(text[2][2]-text[1][2],36)
  text.length=dots.length=0
  badgeInk(ctx,'推荐','#171717','#78350f',96,22,.8,true)
  assert.deepEqual(text,[['#171717','推荐',48,11.5]])
  assert.equal(ctx.textAlign,'center')
  assert.equal(dots.length,0)
})

test('speed, hover acceleration and independent phases agree with upstream',()=>{
  const first=badgeMotion(), second=badgeMotion()
  for(let n=0;n<75;n++) first.advance(1/60,.4,false)
  assert.ok(Math.abs(first.phase-.5)<1e-10)
  assert.equal(second.phase,0)
  second.advance(.25,.25,true)
  assert.equal(second.phase,.125)
  second.advance(.25,.25,false)
  assert.equal(second.phase,.225)
  first.advance(.5,0,true)
  assert.ok(Math.abs(first.phase-.5)<1e-10)
})
