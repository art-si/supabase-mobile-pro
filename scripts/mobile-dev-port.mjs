import { createServer } from 'node:net'
import { networkInterfaces } from 'node:os'

function probe(port, host) {
  return new Promise((resolve, reject) => {
    const server = createServer().unref()
    server.once('error', error => {
      if (['EADDRINUSE', 'EACCES'].includes(error.code)) resolve(false)
      else if (['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EINVAL'].includes(error.code)) resolve(true)
      else reject(error)
    })
    server.listen({ port, host }, () => server.close(error => error ? reject(error) : resolve(true)))
  })
}

function reserveLoopback(port) {
  return new Promise((resolve, reject) => {
    const server = createServer().unref()
    server.once('error', error => {
      if (['EADDRINUSE', 'EACCES'].includes(error.code)) resolve(undefined)
      else reject(error)
    })
    server.listen({ port, host: '127.0.0.1' }, () => resolve(server))
  })
}

function release(server) {
  return server ? new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())) : Promise.resolve()
}

export async function reserveMobileDevPort(start, strictPort = false) {
  if (start === 0) return { port: 0, release: () => Promise.resolve() }
  const addresses = new Set([undefined, '0.0.0.0', '127.0.0.1', '::1'])
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) addresses.add(entry.address)
  }
  for (let port = start; port <= (strictPort ? start : 65535); port++) {
    // Windows permits a wildcard listener to share a port already bound to a
    // specific address. Reserve loopback until Vite starts to serialize peers.
    const reservation = process.platform === 'win32' ? await reserveLoopback(port) : undefined
    if (process.platform === 'win32' && !reservation) continue
    try {
      let available = true
      for (const address of addresses) {
        if (reservation && address === '127.0.0.1') continue
        if (!await probe(port, address)) {
          available = false
          break
        }
      }
      if (available) return { port, release: () => release(reservation) }
    } catch (error) {
      await release(reservation)
      throw error
    }
    await release(reservation)
  }
  throw new Error(strictPort ? `Port ${start} is already in use` : `No available port at or above ${start}`)
}

export function mobileDevPortPlugin() {
  let reservation
  let holdDuringListen = false
  function releaseReservation() {
    if (!reservation) return Promise.resolve()
    const current = reservation
    reservation = undefined
    return current.release()
  }
  function configureBind(server) {
    // The Windows reservation itself listens on 127.0.0.1. Keep it across a
    // wildcard bind; release before point binds (including localhost and the
    // default host) so the real listener never collides with its own check.
    if (!server || !holdDuringListen) return releaseReservation()
    const releaseAfterBind = () => { void releaseReservation() }
    server.once('listening', releaseAfterBind)
    server.once('error', releaseAfterBind)
    server.once('close', releaseAfterBind)
  }
  return {
    name: 'mobile-dev-port',
    apply: 'serve',
    async configResolved(config) {
      const server = config.isPreview ? config.preview : config.server
      if (typeof server.port === 'number') {
        reservation = await reserveMobileDevPort(server.port, server.strictPort)
        holdDuringListen = server.host === true || server.host === '0.0.0.0' || server.host === '::'
        server.port = reservation.port
      }
    },
    configureServer(server) { return configureBind(server.httpServer) },
    configurePreviewServer(server) { return configureBind(server.httpServer) }
  }
}
