import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

function load(name) {
  const {outputText} = ts.transpileModule(coreSource(name+'.ts'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  const api = {}
  Function('exports','require',outputText)(api,load)
  return api
}
const {artworkLayout,cornerBackdrop,ticketBackdrop} = load('glass-artwork-layout')
const {activityImage,wallpaperImage,weatherImages,gridImage,buttonMarks} = load('native-glass-artwork')
const svg = url=>Buffer.from(url.split(',')[1],'base64').toString('ascii')

test('native stage grids retain separate 1px top and left borders, including faded intersections',()=>{
  const grid = {columns:3,rows:2,opacity:[0,0,.5,0,1,0]}
  for (const dark of [false,true]) {
    const body = svg(gridImage(grid,dark))
    assert.ok(body.includes(dark?'fill="#ffffff"':'fill="#000000"'))
    assert.match(body,/viewBox="0 0 120 80"/)
    assert.equal(body.match(/<path/g)?.length,4)
    assert.match(body,/fill-opacity="0.0500" d="M80 0h40v1h-40Z"/)
    assert.match(body,/fill-opacity="0.1000" d="M40 40v40h1v-40Z"/)
  }
})

test('button backgrounds preserve the 33 rules and the 61 faded ticks at an 8px pitch',()=>{
  const marks = (corners,dark)=>{
    const body = svg(buttonMarks(corners,dark))
    assert.ok(body.includes(dark?'fill="#ffffff"':'fill="#000000"'))
    return [...body.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="(\d+)" height="(\d+)" fill-opacity="([\d.]+)"/g)]
      .map(values=>values.slice(1).map(Number))
  }
  for (const dark of [false,true]) {
    const rules=marks(true,dark), ticks=marks(false,dark)
    assert.equal(rules.length,33)
    assert.deepEqual(rules[0],[0,0,672,1,.1])
    assert.deepEqual(rules[32],[0,287,672,1,.1])
    assert.equal(ticks.length,61)
    assert.equal(ticks[0][4],0)
    assert.equal(ticks[60][4],0)
    assert.deepEqual(ticks[30],[240,88,1,112,.15])
    assert.deepEqual(ticks[31],[248,124,1,40,.15])
    assert.deepEqual(ticks[35],[280,104,1,80,.15])
  }
})

test('the calendar fits at 176 + 20 + 256px regardless of the device breakpoint',()=>{
  assert.equal(artworkLayout(451,1024).calendar,false)
  assert.equal(artworkLayout(452,540).calendar,true)
  assert.equal(artworkLayout(353,393).calendar,false)
})

test('both widget columns and the record fit exactly over the clipped wallpaper',()=>{
  const small=artworkLayout(353,393)
  assert.deepEqual([small.grid,small.square,small.ring,small.cover,small.wallpaperHeight],[316,152,48,72,372])
  const large=artworkLayout(840,1024)
  assert.deepEqual([large.grid,large.square,large.ring,large.cover,large.wallpaperHeight],[372,176,72,104,468])
  assert.equal(large.wallpaper,672)
  for(const l of [small,large,artworkLayout(280,320),artworkLayout(353,640)]){
    assert.equal(l.square*2+l.gap,l.grid)
    assert.ok(l.grid+(l.large?40:24)<=l.wallpaper)
    assert.equal(l.square+l.gap+l.recordHeight+(l.large?128:80),l.wallpaperHeight)
    const wall=svg(wallpaperImage(l.wallpaper,l.wallpaperHeight))
    assert.equal(wall.match(/<rect /g).length,5)
    assert.equal(wall.match(/<circle /g).length,3)
    assert.match(wall,/rotate\(-25\)/)
    assert.match(svg(activityImage(l.ring)),/stroke-opacity="0.22"/)
    assert.equal(svg(activityImage(l.ring)).match(/fill="#ff375f"/g)?.length, 2)
  }
  assert.match(svg(weatherImages('#ffffff').cloud),/fill="#ffffff"/)
  assert.match(svg(weatherImages('#171717').navigation),/fill="#171717"/)
})

test('ticket bands and both rounded cover corners line up in badge-local coordinates',()=>{
  const sold=ticketBackdrop(353)
  assert.equal(sold.color,'#0a84ff')
  assert.equal(sold.rects[0].color,'#ff375f')
  assert.equal(sold.rects[0].x,68.25)
  const sale=cornerBackdrop('#f1f1f3','#ffd60a',320,240,28,10,10).rects[0]
  assert.deepEqual([sale.x+sale.width,sale.y,sale.radius],[54,10,28])
  const tile=cornerBackdrop('#121315','#ff375f',112,112,30,12,8).rects[0]
  assert.deepEqual([tile.x+tile.width,tile.y,tile.radius],[52,8,30])
})

test('app icons wrap at the actual 112px tile and 40px gap boundaries',()=>{
  for(const [available,count] of [[263,1],[264,2],[415,2],[416,3]]){
    assert.equal(artworkLayout(available,460).columns,count)
  }
  assert.equal(artworkLayout(319,359).storeLeft,16)
  assert.equal(artworkLayout(320,360).storeLeft,32)
})
