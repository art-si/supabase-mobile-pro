import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../../packages/mobile-core/src/h5-boot-recovery.js', import.meta.url), 'utf8')
function fixture() {
  const eventHandlers = {}, timers = [], message = { textContent: '正在加载工作台…' }, button = { hidden: true }
  const location = new URL('https://app.example/#/original?tab=map')
  let reloads = 0, mounted = false
  const root = { dataset: {}, querySelector: selector => selector.endsWith('message]') ? message : button }
  const document = { readyState: 'complete', scripts: [], querySelector: () => mounted ? null : root, addEventListener: (name, handler) => { eventHandlers[name] = handler } }
  class HTMLScriptElement {
    constructor(src, type = 'module') { this.src = src; this.type = type }
  }
  const window = {
    location: { reload: () => reloads++ },
    addEventListener: (name, handler) => { eventHandlers[name] = handler },
    setTimeout: handler => timers.push(handler)
  }
  runInNewContext(script, { window, document, location, HTMLScriptElement, URL })
  return { root, message, button, document, window, HTMLScriptElement, eventHandlers, timers, reloads: () => reloads, mount: () => { mounted = true } }
}

test('no timeout or reload storm from a slow healthy boot; recovery is always user-initiated', () => {
  const f = fixture()
  assert.equal(f.button.hidden, true)
  f.timers[0]()
  assert.equal(f.root.dataset.bootState, 'slow')
  assert.match(f.message.textContent, /继续等候/)
  assert.equal(f.reloads(), 0)
  f.button.onclick()
  assert.equal(f.reloads(), 1)
})
test('a broken same-origin module offers immediate retry; later timeouts cannot mask the error', () => {
  const f = fixture()
  for (const target of [{}, new f.HTMLScriptElement('https://app.example/@vite/client'), new f.HTMLScriptElement('https://cdn.example/metrics.js')])
    f.eventHandlers.error({ target })
  assert.equal(f.button.hidden, true)
  f.eventHandlers.error({ target: new f.HTMLScriptElement('https://app.example/assets/index.js') })
  assert.equal(f.button.hidden, false)
  f.timers[0]()
  assert.equal(f.root.dataset.bootState, 'failed')
  assert.match(f.message.textContent, /未能加载/)
  assert.equal(f.reloads(), 0)
})
test('events after the application mounts have no visible effect', () => {
  const f = fixture()
  f.mount()
  f.eventHandlers['vite:preloadError']()
  f.timers[0]()
  assert.equal(f.button.hidden, true)
  assert.equal(f.reloads(), 0)
})
test('a crashing app entry also offers recovery, but unrelated runtime errors are ignored', () => {
  const f = fixture(), entry = new f.HTMLScriptElement('https://app.example/assets/index.js')
  f.document.scripts.push(entry)
  f.eventHandlers.error({ target: f.window, filename: 'https://app.example/metrics.js' })
  assert.equal(f.button.hidden, true)
  f.eventHandlers.error({ target: f.window, filename: entry.src })
  assert.equal(f.root.dataset.bootState, 'failed')
})
