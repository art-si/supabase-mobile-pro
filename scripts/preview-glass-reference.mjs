// Local development only. Never import the reference implementation into mobile-core.
// Run the H5 preview separately with node scripts/preview-mobile-controls.mjs glass.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join, resolve, relative } from 'node:path'

const checkout = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) || resolve(import.meta.dirname, '../../liquid-glass'))
const dir = resolve(import.meta.dirname, '../artifacts/glass-controls/upstream')
const deps = join(dir, 'node_modules')
const components = join(checkout, 'src/components/liquid-glass')
const demos = join(checkout, 'src/docs/demos')
const read = file => readFileSync(file, 'utf8')
const names = readdirSync(demos).filter(f => f.endsWith('.tsx')).sort()
const ids = names.map(f => f.slice(0, -4))
const revision = execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim()
const port = Number(process.env.GLASS_REFERENCE_PORT || 18780)
const preview = new URL(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/')
if (!['127.0.0.1','localhost'].includes(preview.hostname) || preview.protocol !== 'http:') throw Error('Use a local H5 preview')
const page = read(join(import.meta.dirname, 'fixtures/glass-reference.html'))
  .replaceAll('http://127.0.0.1:18774/', preview.origin + '/')
  .replace('__DEMOS__', JSON.stringify(ids)).replace('__REVISION__', revision)

mkdirSync(dir, { recursive:true })
if (!existsSync(join(deps, 'esbuild'))) throw Error('Install the isolated reference dependencies listed in mobile-liquid-glass/references/kit.md')
const requirePreview = createRequire(join(dir, 'preview.cjs'))
const entry = names.map((f,i) => 'import Demo' + i + ' from ' + JSON.stringify(join(demos, f))).join('\n')
  + '\nimport {createRoot} from "react-dom/client";\nconst demos = {'
  + ids.map((id,i) => JSON.stringify(id) + ':Demo' + i).join(',') + '}\n'
  + 'const root = createRoot(document.getElementById("root"))\n'
  + 'function render(){ const Demo=demos[location.hash.slice(1)]; if(Demo)root.render(<Demo key={location.hash}/>) }\n'
  + 'window.addEventListener("hashchange",render); render()'
await requirePreview('esbuild').build({
  stdin: {contents:entry, resolveDir:dir, loader:'jsx'},
  bundle:true, jsx:'automatic', minify:true, alias:{'@/components/liquid-glass':components},
  nodePaths:[deps], define:{'process.env.NODE_ENV':'"production"'}, outfile:join(dir,'reference-kit.js'),
})
const source = folder => '@source ' + JSON.stringify(relative(dir,folder).replaceAll('\\','/')) + ';'
writeFileSync(join(dir,'reference.css'), ['@import "tailwindcss" source(none);',source(components),source(demos),
  // In GlassSelect this utility runs directly into an interpolation. Keep
  // the dark highlight present in the official site's compiled stylesheet.
  '@source inline("dark:data-[highlighted]:bg-white/12");',
].join('\n'))
const tailwind = JSON.parse(read(join(deps,'@tailwindcss/cli/package.json')))
execFileSync(process.execPath, [join(deps,'@tailwindcss/cli',tailwind.bin.tailwindcss),'-i','reference.css','-o','reference-kit.css'], {cwd:dir})
const shell = read(join(import.meta.dirname, 'fixtures/glass-stage.html'))
const resources = new Map([
  ['/', ['text/html',page]],
  ['/upstream/examples.html', ['text/html',shell]],
  ['/upstream/kit.css', ['text/css',read(join(dir,'reference-kit.css'))]],
  ['/upstream/examples.js', ['text/javascript',read(join(dir,'reference-kit.js'))]],
])
console.log('Official examples',names.length,revision)
if (!process.argv.includes('--check')) {
  createServer((req,res) => {
    const resource = resources.get(req.url.split('?')[0])
    if (!resource || !['GET','HEAD'].includes(req.method)) { res.writeHead(404); return res.end() }
    res.writeHead(200,{'Content-Type':resource[0]+'; charset=utf-8','Cache-Control':'no-cache'})
    res.end(resource[1])
  }).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:' + port + '/#select'))
}
