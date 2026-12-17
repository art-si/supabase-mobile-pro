import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const child = spawn(process.execPath, [
  resolve(import.meta.dirname, 'modules.mjs'), 'dev:h5', 'workspace', ...process.argv.slice(2)
], {
  stdio: 'inherit',
  env: { ...process.env, MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW: '1' }
})
child.once('error', error => { console.error(error.message); process.exitCode = 1 })
child.once('exit', (code, signal) => { process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1) })
