import { globSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function runConsumerSuites(pattern) {
  const root = resolve(import.meta.dirname, '..')
  process.env.MOBILE_PRO_ROOT ??= root
  const suites = globSync('modules/*/scripts/tests/' + pattern, { cwd: root }).sort()
  if (!suites.length) throw new Error('未发现对应的消费仓测试，请核对已检出的子仓版本。')
  for (const suite of suites) {
    await import(pathToFileURL(resolve(root, suite)).href)
  }
}
