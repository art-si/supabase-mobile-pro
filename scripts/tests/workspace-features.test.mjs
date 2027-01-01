import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { lookupStatus } from '../../packages/mobile-core/src/utils/data/lookup-status.ts'
import { batchSize, featureLookup, lookupPath, lookupTerm } from '../../packages/mobile-core/src/api/directory/lookup-query.ts'

const root = new URL('../../', import.meta.url)
const host = new URL('modules/supabase-mobile-workspace/src/assets/directory/workspace-directory-queries.json', root)
const installed = existsSync(host)

test('workspace query definitions match their owning applications', { skip: !installed }, () => {
  const specs = JSON.parse(readFileSync(host, 'utf8'))
  for (const spec of specs.filter(item => item.features)) {
    const owner = new URL('modules/supabase-mobile-' + spec.code + '/src/config/module.json', root)
    if (existsSync(owner)) assert.deepEqual(spec, JSON.parse(readFileSync(owner, 'utf8')))
    assert.equal(featureLookup(spec, '../unexpected'), undefined)
    for (const feature of spec.features) {
      assert.ok(feature.lookup)
      const query = featureLookup(spec, feature.name)
      assert.ok(query?.permission && query.fields.length >= 2)
      assert.notEqual(Boolean(query.listRpc), Boolean(query.table))
      if (!query.table) continue
      const path = new URL(lookupPath(query, '', batchSize), 'https://example.invalid')
      assert.equal(path.pathname, '/rest/v1/' + query.table)
      assert.equal(path.searchParams.get('offset'), String(batchSize))
      assert.equal(path.searchParams.get('limit'), String(batchSize + 1))
    }
  }
})

test('search trims terms and requires a valid page offset', () => {
  assert.equal(lookupTerm('  A  ', batchSize), 'A')
  for (const offset of [-1, 1, Infinity]) assert.throws(() => lookupTerm('', offset))
})

test('query labels, per-app tags and live dictionary values have independent precedence', () => {
  const spec = {
    list: 'A',
    statusTags: { current: { label: '第一项', tone: 'blue' } },
    features: [{ name: 'B', lookup: true, query: { statusLabels: { current: '第二项' } } }],
  }
  const other = { statusTags: { current: { label: '第三项', tone: 'green' } } }
  const query = featureLookup(spec, 'B')
  const row = { status: 'current' }
  assert.deepEqual(lookupStatus(spec, row), { label: '第一项', tone: 'blue' })
  assert.deepEqual(lookupStatus(query, row), { label: '第二项', tone: 'blue' })
  assert.deepEqual(lookupStatus(other, row), { label: '第三项', tone: 'green' })
  assert.deepEqual(lookupStatus({}, row), { label: 'current', tone: 'gray' })
  for (const [tag, tone] of Object.entries({ success: 'green', warning: 'orange', danger: 'red', primary: 'blue', other: 'gray' })) {
    assert.deepEqual(lookupStatus(query, { ...row, statusLabel: '当前值', statusTagType: tag }), { label: '当前值', tone })
  }
})

test('unknown values stay readable without taking labels from the object prototype', () => {
  for (const status of ['constructor', 'toString', '__proto__', 'unknown']) {
    assert.deepEqual(lookupStatus({ statusTags: {}, statusLabels: {} }, { status }), { label: status, tone: 'gray' })
  }
  assert.deepEqual(lookupStatus({}, {}), { label: '—', tone: 'gray' })
  assert.deepEqual(lookupStatus({ statusTags: { x: { label: 'X', tone: 'unsupported' } } }, { status: 'x' }),
    { label: 'X', tone: 'gray' })
  assert.deepEqual(lookupStatus({}, { status: 'completed' }), { label: '已完成', tone: 'green' })
})

test('directory snapshots keep domain-specific tags in their owner and its subqueries', { skip: !installed }, () => {
  const definitions = JSON.parse(readFileSync(host, 'utf8'))
  const inherited = new Set()
  for (const spec of definitions) {
    for (const [status, tag] of Object.entries(spec.statusTags || {})) {
      assert.equal(tag.label.trim(), tag.label)
      assert.ok(tag.label.length)
      assert.ok(['blue', 'green', 'red', 'orange', 'gray'].includes(tag.tone))
      assert.deepEqual(lookupStatus({}, { status }), { label: status, tone: 'gray' })
      for (const { name } of spec.features || []) {
        const query = featureLookup(spec, name)
        if (!query) continue
        assert.deepEqual(lookupStatus(query, { status }), { label: query.statusLabels?.[status] || tag.label, tone: tag.tone })
        inherited.add(spec.code)
      }
    }
  }
  assert.ok(inherited.size > 1)
})
