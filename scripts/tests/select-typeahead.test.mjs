import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/select-typeahead.ts',import.meta.url),'utf8')
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const api={}
new Function('exports',js.outputText)(api)
const { createSelectTypeahead } = api

test('single characters cycle and longer prefixes refine the current choice', () => {
  const lookup = createSelectTypeahead()
  const choices = ['Standard','Express','Same day']
  assert.equal(lookup.find(choices,-1,'s',0),0)
  assert.equal(lookup.find(choices,0,'S',90),2)
  assert.equal(lookup.find(choices,2,'s',140),0)
  assert.equal(lookup.find(choices,0,'s',640),2)
  assert.equal(lookup.find(choices,2,'t',660),0)
  lookup.reset()
  assert.equal(lookup.find(choices,0,'e',700),1)
  assert.equal(lookup.find(choices,1,'x',720),1)
})

test('an actual doubled prefix takes priority, and reset isolates open lists', () => {
  const a = createSelectTypeahead(), b = createSelectTypeahead()
  const choices = ['East','Eel','École']
  assert.equal(a.find(choices,-1,'e',10),0)
  assert.equal(a.find(choices,0,'e',50),1)
  assert.equal(a.find(choices,1,'l',70),1)
  assert.equal(b.find(choices,1,'e',80),2)
  assert.equal(b.find(choices,2,'c',90),2)
  a.reset()
  assert.equal(a.find(choices,0,'l',100),-1)
})

test('match Chinese prefixes and spaces within a label without consuming standalone Space', () => {
  const lookup = createSelectTypeahead()
  const labels = ['武汉','武昌','A B','Ab']
  assert.equal(lookup.find(labels,-1,' ',1),-1)
  assert.equal(lookup.find(labels,-1,'武',10),0)
  assert.equal(lookup.find(labels,0,'昌',20),1)
  assert.equal(lookup.find(labels,1,'a',530),2)
  assert.equal(lookup.find(labels,2,' ',550),2)
  assert.equal(lookup.find(labels,2,'b',555),2)
  assert.equal(lookup.find([], -1, 'x', 650), -1)
})
