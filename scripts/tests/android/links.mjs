import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

export function androidLinks(scheme, workspace, application, env = process.env) {
  const key = workspace ? 'VITE_WORKSPACE_API_URL' : 'VITE_SUPABASE_URL'
  let value = env[key]
  for (const file of ['.env.production.local', '.env.production', '.env.local', '.env']) {
    if (value !== undefined) break
    const source = join(application, file)
    if (existsSync(source)) value = parseEnv(readFileSync(source, 'utf8'))[key]
  }
  const origin = value?.trim().replace(/\/$/, '') ?? ''
  return {
    callback: scheme + '://auth/callback',
    origin: /^https:\/\/[a-z0-9.-]+$/.test(origin) && URL.canParse(origin) && new URL(origin).origin === origin ? origin : '',
    openApps: workspace
  }
}
