// Run against the local React and Pro previews started by preview-glass-reference.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
const dir=process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const timeout=Number(process.env.GLASS_TIMEOUT) || 45000
const before=process.argv.includes('--before')
const labels=['In an hour','Tonight at 8','Tomorrow morning']

// Computed outlines can still be clipped by an inner scroll viewport.
// Inspect the four edge midpoints in the same screenshot we keep as evidence.
async function checkFocus(page,row,{png,clip},name){
 const style=await row.evaluate(el=>{
  const css=getComputedStyle(el)
  return [el.matches(':focus-visible'),css.outlineStyle,css.outlineWidth,css.outlineOffset,css.outlineColor]
 })
 assert.deepEqual(style,[true,'solid','2px','2px','rgb(50, 145, 255)'],name+' keyboard outline')
 const box=await row.boundingBox()
 assert.ok(box,name+' missing bounds')
 const clipped=await page.evaluate(async ({data,clip,box})=>{
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
  const canvas=document.createElement('canvas')
  canvas.width=bitmap.width
  canvas.height=bitmap.height
  const ctx=canvas.getContext('2d')
  ctx.drawImage(bitmap,0,0)
  bitmap.close()
  const x=box.x-clip.x, y=box.y-clip.y, w=box.width, h=box.height
  const edges={left:[x-3,y+h/2],right:[x+w+3,y+h/2],top:[x+w/2,y-3],bottom:[x+w/2,y+h+3]}
  return Object.keys(edges).filter(side=>{
   const [cx,cy]=edges[side]
   const pixels=ctx.getImageData(Math.floor(cx)-1,Math.floor(cy)-1,3,3).data
   for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
    if(b>170 && b-g>45 && g-r>40)return false
   }
   return true
  })
 },{data:png.toString('base64'),clip,box})
 assert.deepEqual(clipped,[],name+' clipped outline')
}

const browser=await chromium.launch({channel:process.env.GLASS_CHROME ? 'chrome' : undefined,timeout})
try{
 for(const colorScheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 45000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
   await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo=glass-popover-basic#popover',{waitUntil:'domcontentloaded'})
   assert.equal(await page.locator('#choose').inputValue(),'popover')
   assert.equal(await page.locator('#demo').inputValue(),'glass-popover-basic')
   const boxes=[]
   for(const side of ['left','right']){
    const frame=page.frameLocator('#'+side)
    const trigger=frame.locator(side==='left'?'#root button':'#glass-pop').first()
    await trigger.waitFor()
    await page.waitForTimeout(650)
    const size=await trigger.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.querySelector('svg')?.getBoundingClientRect().width])
    const dialog=frame.locator('.mobile-sheet-frame__surface,[role="dialog"]')
    const item=dialog.getByText(labels[0],{exact:true}).last()
    const show=async(keyboard=false)=>{
     if(keyboard)await trigger.press('Enter')
     else await trigger.tap()
     await item.waitFor()
     // The spring advances by a bounded amount per frame. A timer can
     // expire while the contents are still growing inside a full-size panel.
     await item.evaluate(async (node, timeout)=>{
       const panel=node.closest('.mobile-sheet-frame__surface,[role="dialog"]')
       const row=node.closest('button,uni-button')
       const end=performance.now()+timeout
       let stable=0, previous
       while (stable<6) {
         await new Promise(requestAnimationFrame)
         const box=row.getBoundingClientRect()
         const position=[box.x,box.y,box.width,box.height].join(',')
         const ready=!panel.closest('[data-glass-arriving]') && !panel.querySelector('[data-glass-arriving]') &&
           Math.abs(box.width-row.offsetWidth)<.51 && Math.abs(box.height-row.offsetHeight)<.51
         stable=ready && previous===position ? stable+1 : 0
         previous=position
         if(performance.now()>end)throw Error('Popover did not settle at '+position)
       }
     }, timeout)
    }
    const snap=async state=>{
     const box=await page.locator('#'+side).boundingBox()
     const clip={x:box.x,y:box.y+64,width:393,height:420}
     const png=await page.screenshot({path:join(dir,(before?'prev-':'')+colorScheme+'-reminder-'+side+'-'+state+'.png'),clip})
     return {png,clip}
    }
    await snap('closed')
    await show()
    await snap('open')
    const metrics=await item.evaluate(e=>{
     const rect=el=>{const b=el.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(n=>Math.round(n*10)/10)}
     const panel=e.closest('.mobile-sheet-frame__surface') || e.closest('[role="dialog"]')
     if(!panel)throw Error('No dialog ancestor: '+e.parentElement.className)
     const of=(q)=>panel.querySelector(q)
     const row=e.closest('button,uni-button')
     return {panel:rect(panel),title:rect(of('h2,h3,.mobile-sheet__title')),desc:rect(of('p,.notice,.glass-menu__description')),row:rect(row),glyph:row.querySelector('svg')?rect(row.querySelector('svg')):[],rows:[...panel.querySelectorAll('button,uni-button')].filter(b=>b.offsetHeight).map(b=>rect(b)[3])}
    })
    console.log(colorScheme,side,JSON.stringify({size,...metrics}))
    boxes.push({size,...metrics})
    if(before)continue
    for(let i=0;i<labels.length;i++){
     if(i)await show()
     const label=labels[i]
     await dialog.getByText(label,{exact:true}).last().tap()
     await item.waitFor({state:'hidden'})
     // React also emits a screen-reader-only copy of the label.
     const letters=trigger.locator('[data-glass-char]')
     await trigger.evaluate((el, {timeout,label})=>new Promise((resolve,reject)=>{
       const deadline=performance.now()+timeout
       let stable=0
       function settled(){
         const chars=[...el.querySelectorAll('[data-glass-char]')]
         // The label is already in the DOM before its staggered reveal is
         // installed. A single visible frame can be the start of the morph.
         const ready=!el.hasAttribute('data-glass-morphing') && chars.length &&
           chars.map(c=>c.textContent).join('').replace(/\s/g,'')===label.replace(/\s/g,'') &&
           chars.every(c=>Number(getComputedStyle(c).opacity)>.99 &&
             !c.getAnimations().some(a=>a.pending || a.playState==='running'))
         stable=ready?stable+1:0
         if (stable>=6)resolve()
         else if(performance.now()>deadline)reject(Error('Trigger letters still hidden after selection'))
         else requestAnimationFrame(settled)
       }
       settled()
     }),{timeout,label})
     assert.ok(await letters.evaluateAll(chars=>chars.every(c=>Number(getComputedStyle(c).opacity)>.99)))
     assert.equal((await letters.allTextContents()).join('').replace(/\s/g,''),label.replace(/\s/g,''))
     await snap('pick'+i)
    }
    await show(true)
    const choices=frame.locator('[data-glass-pick]:visible')
    assert.equal(await choices.count(),labels.length)
    for(let i=0;i<labels.length;i++){
     const row=choices.nth(i)
     if(i || !await row.evaluate(el=>el===document.activeElement))await page.keyboard.press('Tab')
     await checkFocus(page,row,await snap('focus'+i),colorScheme+' '+side+' '+labels[i])
    }
    await page.keyboard.press('Escape')
    await item.waitFor({state:'hidden'})
    await page.waitForTimeout(750)
    await show()
    const host=await page.locator('#'+side).boundingBox()
    await page.touchscreen.tap(host.x+15,host.y+91)
    await item.waitFor({state:'hidden'})
    await page.waitForTimeout(700)
    console.log('PASS',side,'all choices, keyboard focus rings, Escape and outside')
   }
   if(!before){
    const [a,b]=boxes
    assert.deepEqual(b.rows,a.rows)
    for(const key of ['size','panel','title','desc','row','glyph']){
     assert.equal(b[key].length,a[key].length,key)
     a[key].forEach((v,i)=>assert.ok(Math.abs(v-b[key][i])<=1,key+' '+i+' '+v+' / '+b[key][i]))
    }
    assert.deepEqual(errors,[])
    console.log('PASS',colorScheme)
   }
  }finally{await page.close()}
 }
}finally{await browser.close()}
