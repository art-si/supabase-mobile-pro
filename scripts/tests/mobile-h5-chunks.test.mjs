import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mobileH5ChunkNames } from '../mobile-runtime.mjs'

test('H5 lazy dependency filenames cannot be mistaken for relative paths', () => {
  const name = mobileH5ChunkNames(chunk => chunk.file)
  for (const dir of ['', 'assets/', 'custom/assets/']) {
    const dependency = '..-node_modules-@capacitor-browser-dist-esm-[name].[hash].js'
    assert.equal(name({ file: dir + dependency }), dir + 'external-' + dependency)
    for (const file of ['pages-home-[name].[hash].js', 'workers/[name].js', 'chunk-[hash].js'])
      assert.equal(name({ file: dir + file }), dir + file)
  }
})
