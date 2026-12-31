import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const cpp = join(import.meta.dirname, '../../packages/mobile-core/native/harmony-dock/cpp')
const executable = process.platform === 'win32' ? 'raster.exe' : 'raster'

function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd, windowsHide: true, encoding: 'utf8' })
  if (result.error?.code === 'ENOENT') return false
  assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout || command)
  return true
}

// DevEco's Windows SDK bundles Clang and LLD but no MSVC runtime libraries.
// Use its host target and the OS's C runtime for the binary fixture only.
function devEco(cwd, fixture, flags) {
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
    '-DRASTER_SDK_HOST', '-D__DEFINED_size_t', '-fno-stack-protector', '-fno-exceptions', '-fno-rtti',
    '-idirafter', inc, '-idirafter', join(inc, 'x86_64-linux-ohos'), '-c', fixture, '-o', 'raster.obj']))
  writeFileSync(join(cwd, 'crt.def'), 'LIBRARY msvcrt.dll\nEXPORTS\nfopen\nfread\nfwrite\nfclose\nmemset\nsqrt\nfabs\nceil\nexit\n')
  assert.ok(run(cwd, lld, ['/dll', '/noentry', '/machine:x64', '/def:crt.def', '/implib:crt.lib']))
  assert.ok(run(cwd, lld, ['/entry:rasterEntry', '/subsystem:console', '/nodefaultlib', '/out:raster.exe', 'raster.obj', 'crt.lib']))
  return clang
}

export function compileRaster(cwd, source, options = []) {
  const fixture = join(import.meta.dirname, source)
  const flags = ['-std=c++17', '-O3', '-fno-fast-math', '-ffp-contract=off', '-I', cpp, ...options]
  const { CXX } = process.env
  const compilers = CXX ? [CXX] : ['c++', 'clang++', 'g++']
  if (!CXX && process.platform === 'win32') compilers.push('cl.exe')
  for (const compiler of compilers) {
    const args = /(^|[\\/])cl(\.exe)?$/i.test(compiler)
      ? ['/nologo', '/std:c++17', '/O2', '/fp:strict', '/utf-8', '/I', cpp, fixture, '/Fe:' + executable]
      : [...flags, fixture, '-o', executable]
    if (run(cwd, compiler, args)) return compiler
  }
  if (!CXX && process.platform === 'win32' && process.arch === 'x64') return devEco(cwd, fixture, flags)
}

export function runRaster(cwd) {
  assert.ok(run(cwd, join(cwd, executable), []))
}
