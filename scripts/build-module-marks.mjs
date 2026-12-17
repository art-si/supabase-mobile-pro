// Rebuild the seven product masters and small launch marks from the same vector geometry.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const designs = {
  mdm: ['#3686FF','#4A43DA','#202278',
    '<path d="M16 29 48 12 80 29 48 46Z"/><path d="M15 36 45 52V84L15 68Z" fill="#D5E5FF"/><path d="M51 52 81 36V68L51 84Z" fill="#78F0E1"/>'],
  fms: ['#1FC998','#008B83','#105066',
    '<rect x="19" y="47" width="13" height="29" rx="5"/><rect x="41" y="35" width="13" height="41" rx="5"/><rect x="63" y="21" width="13" height="55" rx="5" fill="#B8FFE4"/><path d="M21 31 43 19" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>'],
  hr: ['#FB7861','#E04275','#952466',
    '<circle cx="39" cy="34" r="14"/><circle cx="66" cy="35" r="10" fill="#FFE2BA"/><path d="M58 53Q82 45 83 71Q83 75 78 75H70Q69 62 58 53" fill="#FFE2BA"/><path d="M14 70Q15 53 39 53Q63 53 64 70Q64 76 58 76H20Q14 76 14 70Z"/>'],
  wms: ['#FFAE40','#F36B24','#B43716',
    '<path d="M14 39 48 17 82 39V72Q82 78 76 78H71V44H25V78H20Q14 78 14 72Z"/><rect x="32" y="63" width="14" height="15" rx="2"/><rect x="50" y="63" width="14" height="15" rx="2" fill="#FFEB98"/><rect x="41" y="46" width="14" height="14" rx="2" fill="#FFEB98"/>'],
  mes: ['#3697FE','#1765C4','#123679',
    '<path fill="#8DE5FF" d="M21 19H34L36 54H19Z"/><path fill-rule="evenodd" d="M16 50 39 34V50L60 34V50L80 34V74Q80 78 76 78H20Q16 78 16 74ZM26 60V68H37V60ZM43 60V68H54V60ZM60 60V68H71V60Z"/>'],
  scm: ['#A974FD','#7143D6','#392387',
    '<g fill="none" stroke-width="10" stroke-linecap="round"><path d="M38 37 52 23A15 15 0 0 1 73 44L61 56" stroke="#91FFE7"/><path d="M58 59 44 73A15 15 0 0 1 23 52L35 40M39 57 57 39" stroke="white"/></g>'],
  pmis: ['#31BCD4','#087BA1','#164462',
    '<path fill-rule="evenodd" d="M40 14H56L58 23L66 26L74 21L84 35L77 42V54L84 61L74 75L66 70L58 73L56 82H40L38 73L30 70L22 75L12 61L19 54V42L12 35L22 21L30 26L38 23ZM48 29A19 19 0 1 0 48 67A19 19 0 1 0 48 29Z"/><circle cx="48" cy="48" r="10" fill="#86FFE0"/>']
}
const root = resolve(import.meta.dirname, '../modules')
const app = code => resolve(root, 'supabase-mobile-' + code)
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage()
  for (const [code, [top, mid, bottom, shape]] of Object.entries({ ...designs, smis: [] })) {
    const source = (round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="1024" height="1024"><defs><linearGradient id="g" x2=".25" y2="1"><stop stop-color="${top}"/><stop offset=".54" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="96" height="96" rx="${round ? 21 : 0}" fill="url(#g)"/><g fill="white">${shape}</g></svg>`
    const exportDir = resolve(app(code), 'brand')
    const target = resolve(app(code),'src/static/brand')
    const safety = code === 'smis' && readFileSync(resolve(app(code),'src/static/favicon.svg'),'utf8')
    if (!safety) {
      mkdirSync(exportDir,{recursive:true})
      mkdirSync(target,{recursive:true})
      writeFileSync(resolve(exportDir,'app-icon.svg'),source(false)+'\n')
    }
    for (const size of safety ? [192] : [1024,192]) {
      const result=await page.evaluate(async ({svg,size})=>{
        const img=new Image()
        img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
        await img.decode()
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=size
        canvas.getContext('2d').drawImage(img,0,0,size,size)
        return canvas.toDataURL('image/png').split(',')[1]
      },{svg:safety || source(size!==1024),size})
      const png=Buffer.from(result,'base64')
      if(size===1024) writeFileSync(resolve(exportDir,'app-icon.png'),png)
      else {
        if (!safety) writeFileSync(resolve(target,'app-mark.png'),png)
        writeFileSync(resolve(app('workspace'),'src/static/brand/entry-'+code+'.png'),png)
      }
    }
  }
} finally { await browser.close() }
