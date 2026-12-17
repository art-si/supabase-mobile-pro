import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function load(name) {
  const source=readFileSync(new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}})
  return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'))
}

const {noteParagraphs}=await load('note-paragraphs')
const {checkedChannels,AUTH_CHANNEL_PRESETS}=await load('website-channels')
const check=items=>checkedChannels(JSON.stringify(items))
const marker='<span data-note-image="owner/web/n/1.png"></span>'

test('editing a note keeps existing marks, links and unchanged entities',()=>{
  const original='<h1>标题 &#x1F31F;</h1><p><strong>正文</strong><a href="https://example.test/?id=2">A &amp; B</a></p>'+marker
  const note=noteParagraphs(original)
  assert.deepEqual(note.slots.map(s=>s.value),['标题 🌟','正文','A & B'])
  assert.equal(note.compose({content:'标题 🌟'},[]),original)
  assert.equal(note.compose({content1:'<x>\n新段落',append:'A&B',noteStyle:'quote'},[]),
    original.replace('正文','&lt;x&gt;<br>新段落')+'<blockquote><p>A&amp;B</p></blockquote>')
})

test('a note with only pictures accepts new text and removes only selected markers',()=>{
  const next=marker.replace('1.png','2.png')
  const note=noteParagraphs(marker+next)
  assert.equal(note.append,false)
  assert.equal(note.compose({content:'<img>',noteStyle:'bold'},['owner/web/n/1.png']),next+'<p><strong>&lt;img&gt;</strong></p>')
  assert.equal(note.compose({},[]),marker+next)
})

test('new titles and lines escape inserted markup without changing a plain original',()=>{
  const note=noteParagraphs('笔记')
  assert.equal(note.compose({content:'笔记'},[]),'笔记')
  assert.equal(note.compose({content:'标题\r\n</h2>',noteStyle:'title'},[]),'<h2>标题<br>&lt;/h2&gt;</h2>')
})

test('website channel presets and custom channels retain intentional access flags',()=>{
  const input={...AUTH_CHANNEL_PRESETS[0],key:' Team ',provider:' custom:corp ',icon:'<>',enabled:'true',allowLinking:false}
  assert.equal(check(AUTH_CHANNEL_PRESETS).length,AUTH_CHANNEL_PRESETS.length)
  const [item]=check([input])
  assert.equal(item.key,'team')
  assert.equal(item.provider,'custom:corp')
  assert.equal(item.icon,'ri:login-circle-line')
  assert.equal(item.enabled,false)
  assert.equal(item.allowLinking,false)
})

test('invalid providers, conflicting channels and incomplete authorization parameters block publishing',()=>{
  const a=AUTH_CHANNEL_PRESETS[0],b=AUTH_CHANNEL_PRESETS[1]
  assert.throws(()=>check([a,{...b,key:a.key.toUpperCase()}]),/重复/)
  assert.throws(()=>check([a,{...b,provider:a.provider}]),/已被其他渠道使用/)
  assert.throws(()=>check([{...a,provider:'unknown'}]),/Provider 无效/)
  assert.throws(()=>check([{...a,queryParamName:'foo&bar'}]),/参数名无效/)
  assert.throws(()=>check([{...a,queryParamName:'prompt'}]),/缺少授权参数值/)
  assert.throws(()=>check([null]),/不完整/)
  assert.throws(()=>checkedChannels('invalid'),/格式有误/)
})
