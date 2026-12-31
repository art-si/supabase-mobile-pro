// Compare the actual displayed faces, not the invisible swiper slots.
// The two local preview servers must be running. The clock is synthetic, not device FPS.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

const early=process.argv.includes('--early')
const args=process.argv.slice(2).filter(s=>s!=='--early')
const out=join(import.meta.dirname,'../artifacts/glass-controls/carousel-glide',early?'early':'')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
async function compare(mode,colorScheme) {
  const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme})
  const key=mode+'-'+colorScheme
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT)||90000)
  try {
    await page.clock.install()
    const demo='glass-carousel-'+mode
    await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo='+demo+'#carousel',{waitUntil:'domcontentloaded'})
    const sides=['#left','#right'].map(s=>page.frameLocator(s))
    const dots=sides.map((s,i)=>s.locator(i ? '.paired.'+demo+' .glass-carousel__step' : '[data-glass-carousel-dot]'))
    await Promise.all(dots.map(d=>d.last().waitFor()))
    await sides[1].locator('.mobile-carousel-edge').last().waitFor()
    await page.waitForTimeout(1100)
    const first=await page.locator('#left').boundingBox(),second=await page.locator('#right').boundingBox()
    const clip={x:first.x,y:first.y,width:second.x+second.width-first.x,height:560}
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+30000))
    const advance=ms=>page.clock.runFor(ms)
    // Give both renderers one complete frame for the first host movement.
    // Playwright schedules animation frames at multiples of 16ms.
    // --early issues the command 1ms before the next frame instead.
    const phase=await page.evaluate(()=>performance.now()%16)
    await advance(720+((early?31:16)-phase)%16)
    const jump=index=>Promise.all(dots.map(d=>d.nth(index).evaluate(el=>el.click())))
    const sample=()=>Promise.all(dots.map((d,i)=>d.evaluateAll((nodes,{i,mode})=>{
      const vertical=mode==='vertical'
      const axis=el=>{const b=el.getBoundingClientRect();return vertical?b.y+b.height/2:b.x+b.width/2}
      const win=document.querySelector(i?'.glass-carousel__window':'[data-glass-carousel-window]')
      const mid=axis(win)
      const boxes=Array.from(win.querySelectorAll(i?'.glass-carousel__face':'[data-glass-carousel-face]'))
      const round=x=>Math.round(x*1000)/1000
      return {selected:nodes.findIndex(el=>i?el.getAttribute('aria-pressed')==='true':el.hasAttribute('data-selected')),
        faces:boxes.map(el=>({offset:round(axis(el)-mid),opacity:+getComputedStyle(el).opacity,scale:+getComputedStyle(el).scale})),
        raw:boxes.map(el=>round(axis(el.parentElement)-mid))}
    },{i,mode})))
    const rows=[]
    for (const [action,index] of [['next',2],['back',1],['reverse',2],['first',0],['last',6]]) {
      await jump(index)
      let last=0
      for (const time of [16,80,160,240,320,448,640,960,1280,1760,2400]){
        await advance(time-last)
        last=time
        const [left,right]=await sample()
        const image=key+'-'+action+'-'+time+'.png'
        const error=Math.max(...left.faces.map((f,j)=>Math.abs(f.offset-right.faces[j].offset)))
        rows.push({action,index,time,left,right,error,image})
        if (left.selected!==index || right.selected!==index) throw Error(JSON.stringify(rows.at(-1)))
        await page.screenshot({path:join(out,image),clip,timeout:Number(process.env.GLASS_TIMEOUT)||90000})
        if (action==='back' && time===240) break
      }
      writeFileSync(join(out,key+'.json'),JSON.stringify(rows,null,2))
      console.log(key,action,'position errors',rows.filter(r=>r.action===action).map(r=>+r.error.toFixed(2)).join(','))
    }
    assert.deepEqual(errors,[])
    assert.equal(rows.length,48)
    for(const r of rows){
      assert.equal(r.left.faces.length,7)
      assert.equal(r.right.faces.length,7)
      assert.ok(r.error<1.5,key+' '+r.image+' error '+r.error)
      assert.ok(r.left.faces.every((v,j)=>Math.abs(v.opacity-r.right.faces[j].opacity)<.01 && Math.abs(v.scale-r.right.faces[j].scale)<.003))
    }
  } finally { await page.close() }
}
try {
  for(const mode of args[0]?[args[0]]:['basic','vertical'])
    for(const theme of args[1]?[args[1]]:['light','dark']) await compare(mode,theme)
} finally { await browser.close() }
