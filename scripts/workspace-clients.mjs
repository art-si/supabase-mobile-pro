// Both H5 launchers build these clients against the workbench's public project.
// Personal tools and the internal read-only modules do not share this session.
export const management = ['platform', 'tms', 'vms', 'mdm']
export const clients = [...management, 'smis', 'tms-driver', 'tms-shipper']

export function workspaceClientEnv(app, api, key) {
  if (!clients.includes(app) || !api || !key) return {}
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?\/?$/i.test(api) || !/^sb_publishable_[\w-]+$/.test(key)) {
    throw new Error('请检查工作台的服务地址和客户端公开密钥。')
  }
  return management.includes(app)
    ? { VITE_PLATFORM_API_URL: api, VITE_PLATFORM_API_PUBLIC_KEY: key }
    : { VITE_SUPABASE_URL: api, VITE_SUPABASE_KEY: key }
}
