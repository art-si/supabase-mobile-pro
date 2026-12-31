import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const file = new URL('../../packages/mobile-core/uni_modules/mobile-pro-credentials/utssdk/app-harmony/SecureItems.ets', import.meta.url)
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
})
const load = Function('exports', 'require', 'console', outputText)
const v1 = 'mobile-pro-credentials.db'
const v2 = 'mobile-pro-credentials-v2.db'
const oldAlias = 'mobile-pro-credentials-key-v1'
const newAlias = 'mobile-pro-credentials-key-v2'
const context = { databaseDir: '/fixture' }
const error = code => Object.assign(new Error('simulated system error'), { code })
const aliasOf = fields => new TextDecoder().decode(fields.get('alias'))

// Only these in-memory system services survive restart(). No filesystem, device or network access.
function fixture(t) {
  const keys = new Map([[oldAlias, new Uint8Array(32).fill(1)]])
  const original = new Map([['session', 'A'], ['password-login', 'saved-A']])
  const files = new Map([[v1, original]])
  const failures = new Map()
  const opens = [], temporary = [], destructive = [], warnings = []
  function check(operation) {
    if (failures.has(operation)) throw error(failures.get(operation))
  }
  function track(bytes) {
    temporary.push(bytes)
    return bytes
  }
  const asset = {
    Tag: {
      ALIAS: 'alias', SECRET: 'secret', RETURN_TYPE: 'return', ACCESSIBILITY: 'access',
      SYNC_TYPE: 'sync', CONFLICT_RESOLUTION: 'conflict'
    },
    ReturnType: { ALL: 0 }, ErrorCode: { NOT_FOUND: 24000002 },
    Accessibility: { DEVICE_FIRST_UNLOCKED: 1 }, SyncType: { NEVER: 0 }, ConflictResolution: { THROW_ERROR: 1 },
    async query(fields) {
      const alias = aliasOf(fields)
      check(alias)
      if (!keys.has(alias)) throw error(24000002)
      return [new Map([['secret', track(keys.get(alias).slice())]])]
    },
    async add(fields) {
      assert.equal(fields.get('access'), asset.Accessibility.DEVICE_FIRST_UNLOCKED)
      assert.equal(fields.get('sync'), asset.SyncType.NEVER)
      assert.equal(fields.get('conflict'), asset.ConflictResolution.THROW_ERROR)
      check('add')
      if (keys.has(aliasOf(fields))) throw error(24000003)
      keys.set(aliasOf(fields), fields.get('secret').slice())
    },
    remove() { destructive.push('remove asset') }
  }
  const relationalStore = {
    SecurityLevel: { S4: 4 },
    deleteRdbStore() { destructive.push('delete database') },
    async getRdbStore(_context, config) {
      const { name, cryptoParam } = config
      opens.push(name)
      if (config.allowRebuild !== false) destructive.push('rebuild allowed')
      assert.equal(config.securityLevel, 4)
      assert.equal(config.encrypt, true)
      assert.deepEqual(cryptoParam.encryptionKey, keys.get(name === v1 ? oldAlias : newAlias))
      check(name)
      if (!files.has(name)) files.set(name, new Map())
      const rows = files.get(name)
      return {
        async executeSql(sql, [key, value] = []) {
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS')) return check('schema')
          if (sql.startsWith('INSERT OR REPLACE')) return rows.set(key, value)
          if (sql.startsWith('DELETE FROM credentials WHERE key = ?')) return rows.delete(key)
          destructive.push(sql)
        },
        async querySql(_sql, [key]) {
          return { goToFirstRow: () => rows.has(key), getString: () => rows.get(key), close() {} }
        }
      }
    }
  }
  const imports = {
    '@kit.ArkData': { relationalStore },
    '@kit.AssetStoreKit': { asset },
    '@kit.ArkTS': { util: { TextEncoder: { create: () => ({ encodeInto: text => new TextEncoder().encode(text) }) } } },
    '@kit.CryptoArchitectureKit': { cryptoFramework: {
      createRandom: () => ({ generateRandomSync: size => ({ data: track(new Uint8Array(size).fill(2)) }) })
    } },
    '@kit.CoreFileKit': { fileIo: { async stat(path) {
      assert.equal(path, '/fixture/rdb/' + v2)
      check('stat')
      if (!files.has(v2)) throw error(13900002)
      return {}
    } } }
  }
  function restart() {
    const exports = {}
    load(exports, name => {
      assert.ok(Object.hasOwn(imports, name), name)
      return imports[name]
    }, { warn: (...args) => warnings.push(args) })
    return exports.SecureItems
  }
  t.after(() => {
    assert.deepEqual(destructive, [])
    for (const bytes of temporary) assert.deepEqual(bytes, new Uint8Array(32))
    for (const [tag, stage, code, ...rest] of warnings) {
      assert.equal(tag, 'MobileCredentialStore')
      assert.match(stage, /^(asset|open|schema)(-v2)?$/)
      assert.ok(Number.isInteger(code) && code > 0)
      assert.deepEqual(rest, [])
    }
  })
  return { keys, files, failures, opens, restart }
}

test('a healthy encrypted original opens without replacing the key or store', async t => {
  const { restart, keys, opens } = fixture(t)
  const store = restart()
  assert.equal(await store.prepare(context), true)
  assert.deepEqual(JSON.parse(await store.read('session')), { ok: true, value: 'A' })
  assert.deepEqual(opens, [v1])
  assert.deepEqual([...keys.keys()], [oldAlias])
})

test('only a corrupt original switches stores and neither restart nor logout revives it', async t => {
  const { restart, failures, opens, files, keys } = fixture(t)
  failures.set(v1, 14800011)
  const first = restart()
  assert.equal(await first.prepare(context), true)
  assert.deepEqual(opens, [v1, v2])
  assert.notDeepEqual(keys.get(newAlias), keys.get(oldAlias))
  assert.deepEqual(JSON.parse(await first.read('password-login')), { ok: true, value: null })
  assert.equal(await first.write('session', 'B'), true)
  failures.clear()
  const second = restart()
  assert.equal(await second.prepare(context), true)
  assert.deepEqual(JSON.parse(await second.read('session')), { ok: true, value: 'B' })
  assert.equal(await second.remove('session'), true)
  const third = restart()
  assert.equal(await third.prepare(context), true)
  assert.deepEqual(JSON.parse(await third.read('session')), { ok: true, value: null })
  assert.deepEqual(opens, [v1, v2, v2, v2])
  assert.deepEqual([...files.get(v1)], [['session', 'A'], ['password-login', 'saved-A']])
})

test('loss of the replacement key never permits fallback to an existing old session', async t => {
  const { restart, files, keys, opens } = fixture(t)
  files.set(v2, new Map())
  const store = restart()
  assert.equal(await store.prepare(context), false)
  assert.deepEqual(JSON.parse(await store.read('session')), { ok: false, value: null })
  assert.deepEqual(opens, [])
  assert.equal(keys.has(newAlias), false)
})

test('interrupted cutover and a second corruption both keep the replacement selected', async t => {
  const { restart, failures, opens, files, keys } = fixture(t)
  failures.set(v1, 14800011)
  failures.set(v2, 14800029)
  assert.equal(await restart().prepare(context), false)
  assert.equal(files.has(v2), false)
  assert.equal(keys.has(newAlias), true)
  failures.delete(v1)
  failures.set(v2, 14800011)
  assert.equal(await restart().prepare(context), false)
  failures.clear()
  assert.equal(await restart().prepare(context), true)
  assert.deepEqual(opens, [v1, v2, v2, v2])
  assert.deepEqual([...keys.keys()], [oldAlias, newAlias])
})

test('asset, metadata, non-corruption open and schema failures do not trigger replacement', async t => {
  for (const [operation, code] of [[newAlias, 24000005], [oldAlias, 24000007], ['stat', 13900012],
    [v1, 14800020], [v1, 14800023], [v1, 14800028], [v1, 14800029], ['schema', 14800011], ['add', 24000003]]) {
    const { restart, failures, keys, opens } = fixture(t)
    if (operation === 'add') failures.set(v1, 14800011)
    failures.set(operation, code)
    assert.equal(await restart().prepare(context), false, operation)
    assert.deepEqual(opens, [v1, 'schema', 'add'].includes(operation) ? [v1] : [])
    assert.deepEqual([...keys.keys()], [oldAlias])
  }
})
