// Isolated Chromium layout check for the actual H5 boot markup and shared component styles.
const assert = require('node:assert/strict')
const { readdirSync, readFileSync, existsSync, statSync } = require('node:fs')
const { resolve, sep, extname, basename } = require('node:path')
const { chromium } = require('playwright')
const { coreSource } = require('./mobile-core-source.mjs')

const root = resolve(__dirname, '..')
const css = coreSource('styles/h5-boot.css') + coreSource('styles/h5-boot-recovery.css')
const markup = coreSource('assets/boot/h5-boot.html')
const runtime = coreSource('components/MobileStartup.vue')
  .match(/<style scoped>([\s\S]*?)<\/style>/)[1]
  .replace(/\/\* #ifdef APP && VUE3-VAPOR \*\/[\s\S]*?\/\* #endif \*\//g, '')
const domain = 'http://127.0.0.1:62430'
const mime = { '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png' }
const apps = readdirSync(resolve(root,'modules'), {withFileTypes:true})
  .filter(d=>d.isDirectory() && existsSync(resolve(root,'modules',d.name,'index.html')))
  .map(d=>d.name)
const documents = new Map()
// A host's pre-transform can replace Pro's placeholder entirely. In that
// case measure the generated entry, with the application scripts held back.
const builtEntries = JSON.parse(process.env.STARTUP_H5_ENTRIES || '{}')
for (const app of Object.keys(builtEntries)) assert(apps.includes(app), 'Unknown startup entry: ' + app)
for (const app of apps) {
  const entry = builtEntries[app]
  if (app === 'supabase-mobile-fishing' && !entry) {
    console.warn('Skipping the custom fishing splash. Provide its built index.html in STARTUP_H5_ENTRIES.')
    continue
  }
  let text = readFileSync(entry || resolve(root,'modules',app,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  const title = text.match(/<title>([^<]+)<\/title>/i)?.[1]
  if (!title) throw Error('Missing app title: '+app)
  if (entry) {
    assert.match(text, /data-mobile-boot-root/)
    assert.doesNotMatch(text, /<!-- mobile-boot -->/)
    if (app === 'supabase-mobile-fishing') assert.match(text, /class="fish-mark__vector"/)
  } else if (text.includes('<!-- mobile-boot -->')) {
    text = text.replace('<!-- mobile-boot -->',()=>markup.replace('{{title}}',()=>title))
      .replace('</head>',()=>'<style>'+css+'</style></head>')
  } else assert.equal(app,'supabase-mobile-note','Unknown independent boot screen')
  documents.set(app,text)
}
documents.set('runtime', `<!doctype html><style>
:root { --mobile-space-4:16px; --mobile-space-1:4px; --mobile-space-8:32px; --mobile-splash-mark-size:64px;
 --mobile-workspace-search-surface:#f2f2f7; --mobile-workspace-canvas:#eee; --mobile-workspace-ink:#222;
 --mobile-workspace-muted:#54545c; --mobile-workspace-accent:#5145bf; --mobile-type-title:20px;
 --mobile-type-name:14px; --mobile-font-bold:700; --mobile-control-radius:14px; }
 ${runtime}</style><div style="margin-top:48px;padding-bottom:85px">
 <div class="mobile-startup"><div class="mobile-startup__content">
 <div class="mobile-startup__mark"></div><strong class="mobile-startup__title">平台管理</strong>
 <span class="mobile-startup__message">正在启动…</span><div class="mobile-startup__signal"></div>
 </div></div></div>`)
function validFile(base, path) {
  const f = resolve(base, path)
  return f.startsWith(base+sep) && existsSync(f) && statSync(f).isFile() ? f : ''
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true})
 try {
  const settings=[
   {width:348,height:755,dark:false},
   {width:320,height:600,dark:true},
   {width:740,height:390,dark:true},
  ]
  let checked=0
  for(const setting of settings){
   const context = await browser.newContext({viewport:{width:setting.width,height:setting.height},colorScheme:setting.dark?'dark':'light',reducedMotion:'reduce'})
   await context.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==domain)return route.abort()
    const [,app,...rest]=url.pathname.split('/')
    if(documents.has(app)&&!rest.filter(Boolean).length)return route.fulfill({contentType:'text/html',body:documents.get(app)})
    if(!apps.includes(app)||!mime[extname(url.pathname)])return route.abort()
    const dir=resolve(root,'modules',app)
    const path=rest.join('/')
    const file=validFile(dir,path)||validFile(resolve(dir,'src'),path)
    return file?route.fulfill({contentType:mime[extname(url.pathname)],path:file}):route.fulfill({status:404})
   })
   const page=await context.newPage()
   for(const app of documents.keys()){
    await page.goto(domain+'/'+app+'/',{waitUntil:'load'})
    const data=await page.evaluate(()=>{
     const group=document.querySelector('.app-boot__group,.mobile-startup__content,.fishing-boot__content')
     if(group){const box=group.getBoundingClientRect();return [(box.left+box.right)/2,(box.top+box.bottom)/2,innerWidth,innerHeight]}
     const row=[...document.querySelector('.app-boot').children].map(e=>e.getBoundingClientRect())
     return [(Math.min(...row.map(e=>e.left))+Math.max(...row.map(e=>e.right)))/2,
       (row[0].top+row[row.length-1].bottom)/2,innerWidth,innerHeight]
    })
    assert(Math.abs(data[0]-data[2]/2)<=1.5,app+' horizontal center: '+data)
    assert(Math.abs(data[1]-data[3]/2)<=1.5,app+' vertical center: '+data)
    if(app==='supabase-mobile-fishing'){
     assert(await page.locator('.fishing-boot__content .fish-mark__vector').isVisible())
     assert.equal((await page.locator('.fishing-boot__title').textContent()).trim(),'钓友集')
    }
    if(app==='supabase-mobile-tms-driver'){
     const boot=await page.locator('.app-boot__group').evaluate(group=>{
      const mark=getComputedStyle(group.querySelector('.app-boot__mark'))
      return {
       title:group.querySelector('.app-boot__title').textContent.trim(),
       message:group.querySelector('[data-mobile-boot-message]').textContent.trim(),
       radius:mark.borderRadius, image:mark.backgroundImage,
      }
     })
     assert.equal(boot.title,'TMS司机端')
     assert.equal(boot.message,'正在启动…')
     assert.equal(boot.radius,'12px')
     assert.match(boot.image,/driver-mark\.png/)
    }
    if(process.env.STARTUP_SCREENSHOTS&&['supabase-mobile-workspace','supabase-mobile-tms-driver','supabase-mobile-fishing','supabase-mobile-tms','supabase-mobile-vms','runtime'].includes(app)){
     await page.screenshot({path:resolve(process.env.STARTUP_SCREENSHOTS,basename(app)+'-'+setting.width+'.png')})
    }
    checked++
   }
   if(setting.width===320){
    await page.goto(domain+'/supabase-mobile-workspace/')
    await page.setViewportSize({width:320,height:100})
    await page.locator('[data-mobile-boot-root]').evaluate(root=>{
      root.dataset.bootState='failed'
      root.querySelector('[data-mobile-boot-message]').textContent='应用暂时没有加载完成，请检查网络后再试。'
      root.querySelector('[data-mobile-boot-retry]').hidden=false
    })
    const overflow=await page.locator('.app-boot').evaluate(el=>({overflow:el.scrollHeight>el.clientHeight,top:el.querySelector('.app-boot__group').getBoundingClientRect().top}))
    assert(overflow.overflow&&overflow.top>=0,'Short screen keeps the full group scrollable from its leading edge')
    await page.getByRole('button',{name:'重新加载'}).scrollIntoViewIfNeeded()
   }
   await context.close()
  }
  console.log('PASS '+checked+' H5 layouts; '+(documents.size-1)+' app entry screens; shared runtime; short viewport recovery remains reachable')
 } finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
