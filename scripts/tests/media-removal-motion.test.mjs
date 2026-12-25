import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const src=readFileSync(new URL('../../packages/mobile-core/src/media-removal-motion.ts',import.meta.url),'utf8')
const script=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText
const {mediaRemovalMotion}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))

test('removal motion has no media url/content and never controls queue removal',async()=>{
  const save=new Map(['document','window','getComputedStyle'].map(k=>[k,globalThis[k]]))
  let reduced=false, pausedCompositor=false, layout=[0,80,160], moves=[], shells=[]
  const rect=left=>({left,top:0,width:76,height:76})
  const node=left=>({getBoundingClientRect:()=>rect(left),animate:(frames,options)=>moves.push({frames,options})})
  const root={isConnected:true,animate(){},getBoundingClientRect:()=>rect(0),querySelectorAll:()=>layout.map(node),appendChild:node=>shells.push(node)}
  try{
    globalThis.window={matchMedia:()=>({matches:reduced})}
    globalThis.getComputedStyle=()=>({borderRadius:'12px'})
    globalThis.document={createElement(tag){assert.equal(tag,'span');return {style:{},dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},remove(){this.gone=true},animate(){return{finished:pausedCompositor?new Promise(()=>{}):Promise.resolve()}}}}}
    const apply=mediaRemovalMotion(root,1);assert.equal(typeof apply,'function');assert.equal(shells.length,0)
    apply();assert.equal(shells.length,0,'no exit if the parent refused removal')
    layout=[0,80];apply();assert.equal(shells.length,1);assert.equal(shells[0].attrs['aria-hidden'],'true');assert.equal(shells[0].style.pointerEvents,'none');assert.equal(shells[0].attrs.inert,'');assert.equal(moves.length,1);await Promise.resolve();assert.equal(shells[0].gone,true)
    pausedCompositor=true;layout=[0,80];const bounded=mediaRemovalMotion(root,0);layout=[0];bounded();const capped=shells.at(-1);await new Promise(r=>setTimeout(r,260));assert.equal(capped.gone,true,'clean even if animation never notifies');
    reduced=true;assert.equal(mediaRemovalMotion(root,0),undefined)
    reduced=false;root.isConnected=false;assert.equal(mediaRemovalMotion(root,0),undefined)
  }finally{for(const[k,v] of save){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
})
