// Compare the snapshots from audit-glass-native-tabs.mjs (normal and --harmony).
// Keep the UI screenshot separate from the composited layer. A matching
// outline would still pass if the light in the middle were missing entirely.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(import.meta.dirname, '../artifacts/glass-controls', process.env.GLASS_TABS_RUN || '.')
const phases = ['bud','hold','retract','press','drag','slide','reverse','landing','afterglow','dimming']
const rows = []
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try {
  const page = await browser.newPage()
  for (const mode of ['tabs-canvas','tabs-harmony']) {
    const dir = resolve(root, mode)
    const frames = JSON.parse(readFileSync(resolve(dir,'frames.json'),'utf8'))
    for (const theme of ['light','dark']) for (const layout of ['basic','icons','vertical']) {
      const id = theme+'-'+layout
      const set = frames.filter(row=>row.key===id)
      assert.equal(set.length,15,mode+' '+id)
      assert.equal(new Set(set.map(row=>row.name)).size,15)
      for (const row of set) {
        const [reference, simulated] = row.pair
        assert.equal(reference.state, simulated.state)
        // The spring may be sampled up to one frame away from the 100ms
        // hold threshold. At rest the background must match exactly.
        const tolerance = ['bud', 'retract'].includes(row.name) ? .06 : .001
        assert.ok(Math.abs(reference.alpha-simulated.alpha)<=tolerance,
          mode+' '+id+' '+row.name+' highlight '+reference.alpha+' vs '+simulated.alpha)
        assert.ok(row.delta<=1 && row.delta>=0)
        assert.equal(row.pair[1].overlay,phases.includes(row.name))
      }
      for (const phase of phases) {
        const key = id+'-'+phase
        const paths = ['-lens-0','-lens-1','-0','-1'].map(part =>
          'data:image/png;base64,'+readFileSync(resolve(dir,key+part+'.png')).toString('base64'))
        const metrics = await page.evaluate(async images=>{
          const [a,b,left,right] = await Promise.all(images.map(async src=>{
            const img = new Image()
            img.src=src
            await img.decode()
            const canvas=document.createElement('canvas')
            canvas.width=img.width
            canvas.height=img.height
            const ctx=canvas.getContext('2d')
            ctx.drawImage(img,0,0)
            return ctx.getImageData(0,0,img.width,img.height)
          }))
          if (a.width!==b.width || a.height!==b.height || left.width!==right.width || left.height!==right.height)
            throw Error('Different snapshot dimensions')
          let intersection=0,union=0,count=0,delta=0,total=0
          for (let p=0;p<a.data.length;p+=4) {
            const x=a.data[p+3]/255, y=b.data[p+3]/255
            if (!x && !y) continue
            count++
            if (x>=.5 || y>=.5) union++
            if (x>=.5 && y>=.5) intersection++
            delta+=255*Math.abs(x-y)
            for(let c=0;c<3;c++)delta+=Math.abs(a.data[p+c]*x-b.data[p+c]*y)
          }
          for(let p=0;p<left.data.length;p+=4)
            for(let c=0;c<3;c++)total+=Math.abs(left.data[p+c]-right.data[p+c])
          return {mean:delta/(4*count),iou:intersection/union,full:total/(3*left.width*left.height)}
        },paths)
        rows.push({mode,key,phase,...metrics})
      }
    }
  }
} finally {
  await browser.close()
}
writeFileSync(resolve(root,'tab-frame-check.json'),JSON.stringify(rows,null,2))
assert.equal(rows.length,120)
for (const phase of phases) {
  const group=rows.filter(r=>r.phase===phase)
  const average=k=>group.reduce((sum,r)=>sum+r[k],0)/group.length
  console.log(phase,'lens',average('mean').toFixed(3),'UI',average('full').toFixed(3))
}
for (const row of rows) {
  // Same painted-pixel checks as the track controls for the landing light.
  // Whole-control appearance still needs side by side review.
  assert.ok(row.iou>=.97 && Number.isFinite(row.full),JSON.stringify(row))
  if (['landing','afterglow','dimming'].includes(row.phase))
    assert.ok(row.mean<=2,JSON.stringify(row))
}
