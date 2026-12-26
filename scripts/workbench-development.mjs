// Local servers and browser checks must resolve the same origins. Never import this into a client.
export const workbenchPorts = {
  workspace: 5173, platform: 5175, tms: 5181, vms: 5182, smis: 5183, driver: 5184, shipper: 5186
}

export function developmentServers(env = process.env) {
  const ports = {}
  const used = new Set()
  for (const [name, fallback] of Object.entries(workbenchPorts)) {
    const key = 'MOBILE_DEV_PORT_' + name.toUpperCase()
    const value = env[key] ?? fallback
    const port = Number(value)
    if (!/^\d+$/.test(String(value)) || port < 1 || port > 65535 || used.has(port)) {
      throw Error(key + ' 必须是未重复的有效端口')
    }
    used.add(port)
    ports[name] = port
  }
  function origin(name) {
    if (!Object.hasOwn(ports, name)) throw Error('未配置本地服务 ' + name)
    return 'http://localhost:' + ports[name]
  }
  return { ports, origin }
}
