import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(name) {
  const source=readFileSync(new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {badgeInk,badgeMotion}=load('glass-badge-model')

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
