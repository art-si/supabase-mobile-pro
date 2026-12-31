import { globSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, resolve, sep } from 'node:path'

const workspace = resolve(import.meta.dirname, '..')
const selection = process.env.MOBILE_RENDER_CONFIG
const candidates = selection
  ? [resolve(workspace, selection)]
  : globSync('modules/*/scripts/render-review.json', { cwd: workspace }).map(file => resolve(workspace, file))
if (candidates.length !== 1) {
  throw new Error('设置 MOBILE_RENDER_CONFIG 指向目标消费仓的 scripts/render-review.json。')
}

const manifest = candidates[0]
const root = dirname(dirname(manifest))
const config = JSON.parse(readFileSync(manifest, 'utf8'))
if (!/^[a-z][a-z0-9-]*$/.test(config.name) || !config.title || /[<>&]/.test(config.title) ||
    !Array.isArray(config.routes) || config.routes.length !== 4 ||
    config.routes.some(route => !route.label || /[<>&-]/.test(route.label)) ||
    new Set(config.routes.map(route => route.label)).size !== config.routes.length ||
    ![config.routes[0], config.routes[2]].every(route => /^\/pages\/[\w/?=&-]+$/.test(route.path)) ||
    !['android', 'harmony'].every(target => /^(?:[a-zA-Z][\w]*\.)+[a-zA-Z][\w]*$/.test(config.packages?.[target])) ||
    !Array.isArray(config.buildInputs) || config.buildInputs.some(file =>
      typeof file !== 'string' || isAbsolute(file) || !resolve(root, file).startsWith(root + sep))) {
  throw new Error('消费仓的渲染配置缺少底栏路由、原生包名或相对构建输入。')
}
export const review = { ...config, root }
