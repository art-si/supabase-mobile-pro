import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { workspaceWashPlan } from '../../packages/mobile-core/src/native-workspace-wash.ts'

const cpp = join(import.meta.dirname, '../../packages/mobile-core/native/harmony-dock/cpp')
const fixture = join(import.meta.dirname, 'harmony-density-wash.cpp')
const executable = process.platform === 'win32' ? 'wash.exe' : 'wash'
const flags = ['-std=c++17', '-O3', '-fno-fast-math', '-ffp-contract=off', '-fno-math-errno', '-I', cpp]

function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd, windowsHide: true, encoding: 'utf8' })
  if (result.error?.code === 'ENOENT') return false
  assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout || command)
  return true
}

function compile(dir) {
  const { CXX, DEVECO_SDK_HOME, OHOS_NATIVE_HOME } = process.env
  const windows = process.platform === 'win32'
  const compilers = windows ? ['c++', 'clang++', 'g++', 'cl.exe'] : ['c++', 'clang++', 'g++']
  for (const compiler of CXX ? [CXX] : compilers) {
    const args = /(^|[\\/])cl(\.exe)?$/i.test(compiler)
      ? ['/nologo', '/std:c++17', '/O2', '/fp:strict', '/utf-8', '/I', cpp, fixture, '/Fe:' + executable]
      : [...flags, fixture, '-o', executable]
    if (run(dir, compiler, args)) return compiler
  }
  // DevEco ships a host Clang and LLD, but Windows may have no MSVC SDK.
  if (CXX || !windows || process.arch !== 'x64') return
  const registry = spawnSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Huawei\\DevEco Studio', '/s', '/ve'],
    { encoding: 'utf8', windowsHide: true })
  const studio = registry.stdout?.match(/REG_SZ\s+(.+)/)?.[1].trim()
  const sdk = DEVECO_SDK_HOME || (studio && join(studio, 'sdk'))
  const native = OHOS_NATIVE_HOME || (sdk && join(sdk, 'default/openharmony/native'))
  if (!native) return
  const clang = join(native, 'llvm/bin/clang++.exe'), lld = join(native, 'llvm/bin/lld-link.exe')
  if (!existsSync(clang) || !existsSync(lld)) return
  const inc = join(native, 'sysroot/usr/include')
  assert.ok(run(dir, clang, [...flags, '--target=x86_64-pc-windows-msvc', '-ffreestanding',
    '-DWASH_SDK_HOST', '-D__DEFINED_size_t', '-fno-stack-protector', '-fno-exceptions', '-fno-rtti',
    '-idirafter', inc, '-idirafter', join(inc, 'x86_64-linux-ohos'), '-c', fixture, '-o', 'wash.obj']))
  writeFileSync(join(dir, 'crt.def'), 'LIBRARY msvcrt.dll\nEXPORTS\nfopen\nfread\nfwrite\nfclose\nmemset\nsqrt\nceil\n')
  assert.ok(run(dir, lld, ['/dll', '/noentry', '/machine:x64', '/def:crt.def', '/implib:crt.lib']))
  assert.ok(run(dir, lld, ['/entry:main', '/subsystem:console', '/nodefaultlib', '/out:wash.exe', 'wash.obj', 'crt.lib']))
  return clang
}

// Check every output byte independently of the C++ ellipse bounds. Each
// RGB sample uses the wash plan in logical units at a physical pixel centre.
function reference(plan, width, height, density) {
  const output = Buffer.alloc(width * height * 4)
  const base = [plan.base >> 16, plan.base >> 8 & 255, plan.base & 255]
  const layers = plan.layers.split(',').map(Number)
  const period = Math.max(256, 32 * Math.ceil(plan.height * density / 128)) - 2
  const rank = [0, 16, 4, 20, 1, 17, 5, 21]
  const round = .5 - 1 / 1024
  for (let y = 0; y < height; y++) {
    const row = (1 + (y - 1) % period) & 7
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      output[i] = base[0]
      output[i + 1] = base[1]
      output[i + 2] = base[2]
      output[i + 3] = 255
      const offset = (2 * rank[row] + rank[x & 7] - 31.5) * 4
      const bias = Math.fround((offset - Math.sign(offset) * .5) / 255) + round
      for (let k = 0; k < layers.length; k += 8) {
        const dx = (x + .5 - layers[k] * density) / (layers[k + 2] * density)
        const dy = (y + .5 - layers[k + 1] * density) / (layers[k + 3] * density)
        const strength = layers[k + 4] * (1 - Math.sqrt(dx * dx + dy * dy))
        const coverage = Math.floor(255 * strength + round)
        if (coverage <= 0) continue
        for (let c = 0; c < 3; c++) {
          const source = Math.min(coverage, Math.floor(layers[k + 5 + c] * strength + bias))
          output[i + c] = source + Math.round(output[i + c] * (255 - coverage) / 255)
        }
      }
    }
  }
  return output
}

test('Harmony workspace raster matches per-pixel light, coverage and tile phase at physical density', t => {
  const dir = mkdtempSync(join(tmpdir(), 'harmony-wash-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const compiler = compile(dir)
  if (!compiler) return t.skip('No host C++17 compiler available. Set CXX or OHOS_NATIVE_HOME.')
  let bytes = 0
  for (const [width, height, density, dark, auth] of [
    [1280, 2598, 3.5, false, false],
    // 293 logical rows paint 1025.5 physical rows before cropping. Use
    // 288-row tiles here, even though the visible surface is 1024 high.
    [637, 1024, 3.5, true, true],
    [437, 581, 2.625, false, true],
    [411, 838, 1, true, false],
    [1, 1, 2, false, false]
  ]) {
    const plan = workspaceWashPlan({
      width: Math.ceil(width / density), height: Math.ceil(height / density),
      base: dark ? '#18202a' : '#f2f3f7', accent: auth ? '#f5368e' : '#0f6b5b', dark, auth, tabbed: !auth
    })
    const args = Float64Array.from([width, height, density, plan.base, ...plan.layers.split(',').map(Number)])
    assert.equal(args.length, 36)
    writeFileSync(join(dir, 'plan.bin'), new Uint8Array(args.buffer))
    assert.ok(run(dir, join(dir, executable), []))
    const actual = readFileSync(join(dir, 'wash.bin'))
    const expected = reference(plan, width, height, density)
    assert.equal(actual.length, expected.length)
    if (!actual.equals(expected)) {
      const i = actual.findIndex((value, i) => value !== expected[i])
      assert.fail([width, height, density] + ' byte ' + i + ' expected ' + expected[i] + ' got ' + actual[i])
    }
    bytes += actual.length
  }
  t.diagnostic(compiler + ' matched ' + bytes + ' RGBA bytes')
})
