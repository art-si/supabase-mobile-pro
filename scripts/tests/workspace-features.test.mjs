import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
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
