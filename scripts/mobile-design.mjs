import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, unlinkSync } from 'node:fs'
import { relative, resolve } from 'node:path'

/** Codex follows skill-directory links; keep one owned library in the installed Pro. */
export function linkMobileDesign(platformRoot, applicationRoot) {
  const source = realpathSync(resolve(platformRoot, '.agents/skills'))
  const app = realpathSync(applicationRoot)
  const agents = resolve(app, '.agents')
  mkdirSync(agents, { recursive: true })
  if (!lstatSync(agents).isDirectory() || lstatSync(agents).isSymbolicLink()) {
    throw new Error(`技能入口必须在项目自己的普通目录中：${agents}`)
  }
  const target = resolve(agents, 'skills')
  if (target === source) return target
  const existing = lstatSync(target, { throwIfNoEntry: false })
  if (existing && !existing.isSymbolicLink()) {
    throw new Error(`本地技能尚未迁移到 Pro，不会覆盖：${target}`)
  }
  if (existing && existsSync(target) && realpathSync(target) === source) return target
  // Remove only the link itself when a pinned Pro upgrade changes its target.
  if (existing) unlinkSync(target)
  symlinkSync(process.platform === 'win32' ? source : relative(agents, source), target,
    process.platform === 'win32' ? 'junction' : 'dir')
  return target
}

export function describeMobileDesign(platformRoot) {
  const directory = resolve(platformRoot, '.agents/skills/mobile-platform')
  const sources = JSON.parse(readFileSync(resolve(directory, 'sources.json'), 'utf8'))
  return [
    resolve(directory, 'SKILL.md'),
    '',
    ...Object.entries(sources).map(
      ([name, { repo, ref, entry }]) => `${name}: https://github.com/${repo}/blob/${ref}/${entry}`
    )
  ].join('\n')
}
