import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

const source = coreSource('select-typeahead.ts')
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const api={}
new Function('exports',js.outputText)(api)
const { createSelectTypeahead } = api

test('same-name customers can be distinguished by code in a search or with a keyboard', () => {
  const choices = [
    { id: 'A', name: '同名客户', secondaryLabel: 'KH-010' },
    { id: 'B', name: '同名客户', secondaryLabel: 'KH-020' },
    { id: 'C', name: '独立客户' },
  ]
  const rows = api.glassSelectResults(choices, ' kh-02 ')
  assert.deepEqual(rows.map(item => item.id), ['B'])
  assert.equal(rows[0].match, undefined)
  assert.deepEqual(rows[0].secondaryMatch, { before: '', hit: 'KH-02', after: '0' })
  assert.deepEqual(api.glassSelectResults(choices, '同名').map(item => item.id), ['A', 'B'])
  const keys = createSelectTypeahead()
  let active = -1
  for (const [index, key] of Array.from('kh-02').entries()) {
    active = keys.find(choices, active, key, index * 40)
  }
  assert.equal(active, 1)
})

test('searchable glass selects use the entire phrase in one field and keep source lettering', () => {
  const cities = [
    {id: 'a', name: 'Ankara', group: 'Türkiye'},
    {id: 'b', name: 'İstanbul', group: 'Türkiye'},
    {id: 'c', name: 'İzmir', group: 'Türkiye'},
    {id: 'd', name: 'Berlin', group: 'Germany'},
    {id: 'e', name: 'Tokyo', group: 'Japan'},
  ]
  const search = q => api.glassSelectResults(cities, q)
  assert.equal(search(' '), cities)
  assert.deepEqual(search('an').map(item => item.match), [
    {before:'',hit:'An',after:'kara'}, {before:'İst',hit:'an',after:'bul'},
    undefined, undefined,
  ])
  assert.deepEqual(search('  izmir ').map(r=>r.name), ['İzmir'])
  assert.deepEqual(search('turkiye'), cities.slice(0,3))
  assert.deepEqual(search('Berlin Germany'), [])
  assert.deepEqual(search('japan'), [cities[4]])
  assert.equal(cities.some(c=>'match' in c), false)
})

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
