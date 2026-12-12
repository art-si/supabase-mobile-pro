import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { test } from 'node:test'
import { mobileDevPortPlugin, reserveMobileDevPort } from '../mobile-dev-port.mjs'

for (const host of ['127.0.0.1', '::1']) {
  test(`avoids a port occupied only on ${host}`, async t => {
    const server = createServer()
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen({ port: 0, host }, resolve)
      })
    } catch (error) {
      if (host === '::1' && ['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)) {
        t.skip('IPv6 loopback is unavailable')
        return
      }
      throw error
    }
    t.after(() => new Promise(resolve => server.close(resolve)))
    const occupied = server.address().port
    const next = await reserveMobileDevPort(occupied)
    t.after(() => next.release())
    assert.ok(next.port > occupied)
    await assert.rejects(reserveMobileDevPort(occupied, true), /already in use/)
  })
}

test('preserves the operating system automatic port option', async () => {
  const reservation = await reserveMobileDevPort(0)
  assert.equal(reservation.port, 0)
  await reservation.release()
})

test('simultaneous Windows startups reserve different ports', async t => {
  if (process.platform !== 'win32') return t.skip('Windows-specific reservation')
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen({ port: 0, host: '127.0.0.1' }, resolve)
  })
  const start = server.address().port
  await new Promise(resolve => server.close(resolve))
  const [first, second] = await Promise.all([reserveMobileDevPort(start), reserveMobileDevPort(start)])
  t.after(() => Promise.all([first.release(), second.release()]))
  assert.notEqual(first.port, second.port)
})

function bind(server, host, port) {
  return new Promise((resolve, reject) => {
    const failed = error => { server.removeListener('listening', ready); reject(error) }
    const ready = () => { server.removeListener('error', failed); resolve() }
    server.once('listening', ready)
    server.once('error', failed)
    server.listen({ host, port })
  })
}

function close(server) {
  return new Promise(resolve => server.close(() => resolve()))
}

for (const isPreview of [false, true]) {
  test((isPreview ? 'preview' : 'dev') + ' binds a real explicit loopback listener at the strict port', async t => {
    const finder = createServer()
    await bind(finder, '127.0.0.1', 0)
    const port = finder.address().port
    await close(finder)

    const plugin = mobileDevPortPlugin()
    const config = { host: '127.0.0.1', port, strictPort: true }
    await plugin.configResolved({ isPreview, [isPreview ? 'preview' : 'server']: config })
    const httpServer = createServer()
    t.after(() => close(httpServer))
    await plugin[isPreview ? 'configurePreviewServer' : 'configureServer']({ httpServer })
    await bind(httpServer, config.host, config.port)
    assert.equal(httpServer.address().port, port)
  })
}

test('a wildcard dev listener binds at the next available port on an actual socket', async t => {
  const occupied = createServer()
  await bind(occupied, '127.0.0.1', 0)
  t.after(() => close(occupied))
  const start = occupied.address().port
  const plugin = mobileDevPortPlugin()
  const config = { host: true, port: start, strictPort: false }
  await plugin.configResolved({ isPreview: false, server: config })
  const httpServer = createServer()
  t.after(() => close(httpServer))
  await plugin.configureServer({ httpServer })
  await bind(httpServer, '0.0.0.0', config.port)
  assert.equal(httpServer.address().port, config.port)
  assert.ok(config.port > start)
})
