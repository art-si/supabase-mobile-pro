import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'

const source=readFileSync(new URL('../../packages/mobile-core/src/file-clipboard.ts',import.meta.url),'utf8')
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.CommonJS}})

function browser(clipboard,fetch,secure=true){
  const exports={}
  class ClipboardItem {
    constructor(types){this.types=types}
  }
  runInNewContext(outputText,{exports,window:{isSecureContext:secure},navigator:{clipboard},ClipboardItem,File,fetch})
  return exports
}
test('an explicit paste takes only the provided files without reading device contents',async()=>{
  const {readClipboardFiles}=browser({read:()=>assert.fail('unexpected clipboard read')})
  const file=new File(['fixture'],'证明.pdf',{type:'application/pdf'})
  const result=await readClipboardFiles({files:[file]})
  assert.equal(result[0],file)
  assert.equal((await readClipboardFiles({files:[]})).length,0)
})
test('clipboard action skips text and prepares only supported file types',async()=>{
  const items=[{types:['text/html']},{types:['text/plain','image/png'],getType:async type=>new Blob(['test'],{type})}]
  const {readClipboardFiles}=browser({read:async()=>items})
  const result=await readClipboardFiles()
  assert.equal(result.length,1)
  assert.match(result[0].name,/\.png$/)
  assert.equal(result[0].type,'image/png')
  assert.equal(await result[0].text(),'test')
})
test('copying an image omits credentials, disallows redirects and fails after session loss',async()=>{
  let active=true,completed=0
  const blob=new Blob(['example'],{type:'image/png'})
  const clipboard={write:async([item])=>{
    assert.equal(await item.types['image/png'],blob)
    completed++
  }}
  const {copyClipboardImage}=browser(clipboard,async(url,options)=>{
    assert.equal(url,'https://assets.example.test/fixture.png')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.referrerPolicy,'no-referrer')
    return {ok:true,blob:async()=>blob}
  })
  const copy=()=>copyClipboardImage('https://assets.example.test/fixture.png',()=>active)
  await copy()
  const pending=copy()
  active=false
  await assert.rejects(pending,/图片读取失败/)
  assert.equal(completed,1)
})
test('insecure or unsupported browsers do not access the clipboard',async()=>{
  const {readClipboardFiles,copyClipboardImage}=browser({},undefined,false)
  await assert.rejects(readClipboardFiles(),/选择附件/)
  assert.throws(()=>copyClipboardImage('https://example.test/p.png',()=>true),/复制链接/)
})
