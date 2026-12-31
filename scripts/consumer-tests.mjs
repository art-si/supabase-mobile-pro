import { globSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function runConsumerSuites(pattern) {
  const root = resolve(import.meta.dirname, '..')
  process.env.MOBILE_PRO_ROOT ??= root
  const suites = globSync('modules/*/scripts/tests/' + pattern, { cwd: root }).sort()
  if (!suites.length) throw new Error('未发现对应的消费仓测试，请核对已检出的子仓版本。')
  // A root-only install has no consumer node_modules. Bootstrap these suites
  // with this checkout's resolver, even when a consumer has an older pin.
  const hook = registerHooks({
    resolve(id, context, nextResolve) {
      if (id === 'supabase-mobile-pro/scripts/consumer.mjs') {
        return { url: new URL('./consumer.mjs', import.meta.url).href, shortCircuit: true }
      }
      return nextResolve(id, context)
    }
  })
  try {
    for (const suite of suites) {
      await import(pathToFileURL(resolve(root, suite)).href)
    }
  } finally {
    hook.deregister()
  }
}
