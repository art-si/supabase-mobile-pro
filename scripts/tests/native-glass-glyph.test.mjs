import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const load=name=>{
  const path=new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url)
  const {outputText}=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {asciiBase64,nativeGlassGlyph,accordionGlyphs,accordionArrows}=load('native-glass-glyph')
const {glassGlyphs}=load('glass-glyphs')

test('native artwork encoder preserves ASCII SVG markup and base64 padding',()=>{
  const svg='<svg width="540" height="360" viewBox="0 0 270 180" stroke="#0f6b5b">\n<path d="M0 0h3"/>\n</svg>'
  for (const text of ['',svg,svg+' ',svg+'  ']) {
    assert.equal(asciiBase64(text),Buffer.from(text,'ascii').toString('base64'))
  }
})

test('native SVGs use the exact H5 paths and stroke for light and dark ink',()=>{
  assert.ok(Object.keys(glassGlyphs).length>0)
  for (const [key,path] of Object.entries(glassGlyphs)) for (const color of ['#171717','#fff','#a3a3a3','#737373']) {
    const [format,data]=nativeGlassGlyph(key,color).split(',')
    assert.equal(format,'data:image/svg+xml;base64')
    const svg=Buffer.from(data,'base64').toString('utf8')
    assert.equal(Buffer.from(svg).toString('base64'),data)
    assert.match(svg,/^<svg .*viewBox="0 0 24 24">/)
    assert.equal(svg.match(/ d="([^"]+)"/)[1],path)
    assert.ok(svg.includes('stroke="'+color+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"'))
  }
})

test('unresolved theme tokens and unknown glyph names use the ordinary icon',()=>{
  assert.equal(nativeGlassGlyph('not-registered','#fff'),'')
  assert.equal(nativeGlassGlyph('Crop','var(--ink)'),'')
  assert.equal(nativeGlassGlyph('Crop','red" fill="red'),'')
})

test('accordion glyphs retain their independent strokes, caps and dark ink',()=>{
  for (const color of ['#171717','#ffffff']) {
    const glyphs=accordionGlyphs(color)
    for (const [name,weight] of Object.entries({plus:1.5,arrow:2,previous:2.5,next:2.5,close:2.5})) {
      const svg=Buffer.from(glyphs[name].split(',')[1],'base64').toString('utf8')
      assert.ok(svg.includes('stroke="'+color+'" stroke-width="'+weight+'" stroke-linecap="round"'))
    }
    assert.equal(new Set(Object.values(glyphs)).size,5)
  }
})

test('tile arrows turn about the same center at every step, including reversal',()=>{
  for (const ink of ['#171717','#ffffff']) {
    const frames = accordionArrows(ink)
    assert.equal(frames[0], accordionGlyphs(ink).arrow)
    assert.equal(frames.length, 13)
    frames.slice(1).forEach((image, index) => {
      const svg = Buffer.from(image.split(',')[1], 'base64').toString()
      assert.ok(svg.includes('transform="rotate(' + (index+1)*15 + ' 12 12)"'))
      assert.ok(svg.includes('viewBox="0 0 24 24"'))
    })
  }
})
