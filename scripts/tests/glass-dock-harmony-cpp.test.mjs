import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

const core = join(import.meta.dirname, '../../packages/mobile-core')
const cpp = join(core, 'native/harmony-dock/cpp')
const fixture = join(import.meta.dirname, 'glass-dock-harmony.cpp')
const executable = process.platform === 'win32' ? 'dock.exe' : 'dock'
const flags = ['-std=c++17', '-O3', '-fno-fast-math', '-ffp-contract=off', '-I', cpp]

function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd, windowsHide: true, encoding: 'utf8' })
  if (result.error?.code === 'ENOENT') return false
  assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout || command)
  return true
}

// DevEco's Windows SDK bundles Clang and LLD but no MSVC runtime libraries.
// Use its host target and the OS's C runtime for the binary fixture only.
function devEco(cwd) {
  const { OHOS_NATIVE_HOME, DEVECO_SDK_HOME } = process.env
  const registry = spawnSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Huawei\\DevEco Studio', '/s', '/ve'],
    { encoding: 'utf8', windowsHide: true })
  const studio = registry.stdout?.match(/REG_SZ\s+(.+)/)?.[1].trim()
  const sdk = DEVECO_SDK_HOME || (studio && join(studio, 'sdk'))
  const native = OHOS_NATIVE_HOME || (sdk && join(sdk, 'default/openharmony/native'))
  if (!native) return
  const clang = join(native, 'llvm/bin/clang++.exe'), lld = join(native, 'llvm/bin/lld-link.exe')
  if (!existsSync(clang) || !existsSync(lld)) return
  const inc = join(native, 'sysroot/usr/include')
  // Keep Clang's Win64 stdint.h and size_t rather than the sysroot's LP64 types.
  assert.ok(run(cwd, clang, [...flags, '--target=x86_64-pc-windows-msvc', '-ffreestanding',
    '-DDOCK_SDK_HOST', '-D__DEFINED_size_t', '-fno-stack-protector', '-fno-exceptions', '-fno-rtti',
    '-idirafter', inc, '-idirafter', join(inc, 'x86_64-linux-ohos'), '-c', fixture, '-o', 'dock.obj']))
  writeFileSync(join(cwd, 'crt.def'), 'LIBRARY msvcrt.dll\nEXPORTS\nfopen\nfread\nfwrite\nfclose\nmemset\nsqrt\nfabs\n')
  assert.ok(run(cwd, lld, ['/dll', '/noentry', '/machine:x64', '/def:crt.def', '/implib:crt.lib']))
  assert.ok(run(cwd, lld, ['/entry:main', '/subsystem:console', '/nodefaultlib', '/out:dock.exe', 'dock.obj', 'crt.lib']))
  return clang
}

function compile(cwd) {
  const { CXX } = process.env
  const compilers = CXX ? [CXX] : ['c++', 'clang++', 'g++']
  if (!CXX && process.platform === 'win32') compilers.push('cl.exe')
  for (const compiler of compilers) {
    const args = /(^|[\\/])cl(\.exe)?$/i.test(compiler)
      ? ['/nologo', '/std:c++17', '/O2', '/fp:strict', '/utf-8', '/I', cpp, fixture, '/Fe:' + executable]
      : [...flags, fixture, '-o', executable]
    if (run(cwd, compiler, args)) return compiler
  }
  if (!CXX && process.platform === 'win32' && process.arch === 'x64') return devEco(cwd)
}

function* cases() {
  // Exact half-texels exercise both ties-to-even and transparent taps
  // outside the first and last columns, without wrapping onto another row.
  const half = new Uint8Array(320 * 53 * 4)
  const row = 26 * 320
  half.set([1, 2, 253, 255, 2, 3, 254, 255], (row + 148) * 4)
  half.set([255, 0, 0, 255, 100, 80, 40, 255], (row - 1) * 4)
  half.set([96, 120, 200, 255, 0, 255, 0, 255], (row + 319) * 4)
  for (const [x, left] of [[156.5, 168], [7.5, 19], [326.5, 340]]) {
    yield [half, [320, 53, 336, 63, 1, 1, left, 47, 1, 1, x, 110, 57, 1, 1, 2, 0, 0, 0]]
  }

  let seed = 0x031abcdd
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  // Actual 342 x 62 four-tab Harmony canvas, plus an odd, narrow five-tab rail.
  for (const [w, h, count, sw, sh] of [[342, 62, 4, 732, 189], [287, 65, 5, 467, 146]]) {
    const sx = sw / (w + 24), sy = sh / (h + 32), cell = (w - 16) / count
    const iw = Math.round((w - 16) * sx), ih = Math.round((h - 10) * sy)
    const span = Math.ceil((cell + 56) * sx)
    const prefix = [iw, ih, w, h, sx, sy]
    const ink = new Uint8Array(4 * iw * ih)
    const x0 = 8 + cell / 2
    yield [ink.slice(), [...prefix, Math.floor((x0 + 4) * sx), Math.floor(19 * sy), Math.ceil(18 * sx),
      Math.ceil(18 * sy), x0, cell + 8, h - 8, 1, 1, 1, 0xffffff, 0xf2f6fb, 0]]
    for (let p = 0; p < ink.length; p += 4) {
      if (random() < .25) continue
      const a = Math.floor(random() * 256)
      ink[p + 3] = a
      for (let c = 0; c < 3; c++) ink[p + c] = Math.floor(random() * (a + 1))
    }
    for (const palette of [[0xf2f6fb, 0xfafcff, 0], [0x181a20, 0x242830, 1]]) {
      for (const [x, up, size] of [[x0, 0, 0], [x0, 1, 1], [w * random(), random(), random()], [w - x0, 1, 1]]) {
        const left = Math.max(0, Math.min(sw - span, Math.round((x + 13) * sx - span / 2)))
        yield [ink, [...prefix, left, 0, span, sh, x, cell + 8 + 16 * size, h - 8 + 16 * size,
          up, size, 1 + .16 * size, ...palette]]
      }
    }
  }
}

test('Harmony C++ dock matches DockLens.ets byte for byte on warmup, raised and moving lenses', t => {
  const dir = mkdtempSync(join(tmpdir(), 'dock-lens-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const compiler = compile(dir)
  if (!compiler) return t.skip('No supported host C++17 compiler available. Set CXX or OHOS_NATIVE_HOME.')
  const file = join(core, 'uni_modules/mobile-pro-harmony/utssdk/app-harmony/DockLens.ets')
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const { DockLens } = Function('exports', outputText + '\nreturn exports')({})
  const frames = [...cases()]
  writeFileSync(join(dir, 'frames.bin'), Buffer.concat(frames.flatMap(([ink, args]) => {
    assert.equal(args.length, 19)
    return [Buffer.from(Float64Array.from(args).buffer), ink]
  })))
  assert.ok(run(dir, join(dir, executable), []))
  const output = readFileSync(join(dir, 'tiles.bin'))
  let offset = 0
  for (const [ink, args] of frames) {
    const expected = new Uint8Array(new DockLens(ink.buffer, args).paint(args))
    const i = expected.findIndex((byte, i) => output[offset + i] !== byte)
    if (i !== -1) assert.fail('C++ ' + output[offset + i] + ' vs ETS ' + expected[i] + ' at byte ' + i + ', args ' + args)
    offset += expected.length
  }
  assert.equal(output.length, offset)
  t.diagnostic(compiler + ' matched ' + frames.length + ' frames and ' + offset + ' RGBA bytes')
})
