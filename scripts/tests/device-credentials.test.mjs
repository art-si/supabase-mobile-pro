import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

// The platform ships TypeScript sources to the consumer's compiler.
// Load those same modules with TypeScript, supplying only the native bridge as a fixture.
function loadSource(name, imports = {}) {
  const file = new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  const require = (key) => {
    assert.ok(Object.hasOwn(imports, key), 'Unexpected import ' + key)
    return imports[key]
  }
  Function('exports', 'require', outputText)(exports, require)
  return exports
}
const { createDeviceCredentials } = loadSource('device-credentials', {
  './credential-store': loadSource('credential-store')
})

function fixture() {
  const values = new Map()
  const starts = []
  const adapter = {
    async prepareDeviceCredentials(prefix, marker) {
      starts.push([prefix, marker])
      return true
    },
    readDeviceCredential(key) {
      return JSON.stringify({ ok: true, value: values.get(key) ?? null })
    },
    writeDeviceCredential(key, value) {
      values.set(key, value)
      return true
    },
    removeDeviceCredential(key) {
      values.delete(key)
      return true
    }
  }
  const stores = createDeviceCredentials(adapter, 'example.', 'example.install')
  return { values, starts, adapter, ...stores }
}

test('device sessions serialize account switches and logout while the password remains separate', async () => {
  const vault = fixture()
  await Promise.all([vault.session.write('fixture-A'), vault.password.write('remembered')])
  assert.deepEqual(vault.starts, [['example.', 'example.install']])
  const update = vault.session.write('fixture-B')
  const logout = vault.session.remove()
  await Promise.all([update, logout])
  assert.equal(await vault.session.read(), null)
  assert.equal(await vault.password.read(), 'remembered')
  assert.deepEqual([...vault.values.keys()], ['example.password-login'])
})

test('unavailable storage and malformed reads fail closed and preparation can be retried', async () => {
  const vault = fixture()
  vault.adapter.prepareDeviceCredentials = async () => false
  await assert.rejects(vault.session.read(), /unavailable/)
  vault.adapter.prepareDeviceCredentials = async () => true
  await vault.session.write('previous')
  vault.adapter.readDeviceCredential = () => '{"ok":false,"value":null}'
  await assert.rejects(vault.session.read(), /read failed/)
  vault.adapter.writeDeviceCredential = () => false
  await assert.rejects(vault.session.write('next'), /write failed/)
  assert.equal(vault.values.has('example.session'), false)
  vault.adapter.removeDeviceCredential = () => false
  await assert.rejects(vault.session.remove(), /removal failed/)
})

test('asynchronous native storage completes writes and removal in call order', async () => {
  const vault = fixture()
  const write = vault.adapter.writeDeviceCredential
  vault.adapter.writeDeviceCredential = async (key, value) => {
    await new Promise((resolve) => setImmediate(resolve))
    return write(key, value)
  }
  const read = vault.adapter.readDeviceCredential
  vault.adapter.readDeviceCredential = async (key) => read(key)
  const remove = vault.adapter.removeDeviceCredential
  vault.adapter.removeDeviceCredential = async (key) => remove(key)
  const writing = vault.session.write('fixture')
  const reading = vault.session.read()
  const removing = vault.session.remove()
  assert.equal(await reading, 'fixture')
  await Promise.all([writing, removing])
  assert.equal(await vault.session.read(), null)
})
