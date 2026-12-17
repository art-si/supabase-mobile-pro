// The editor only exposes text nodes. Never render untrusted HTML or let edited values supply markup or URLs.
type Slot = {key:string;value:string;label:string}
export const paragraphStyles=[
  {value:'body',label:'正文'},{value:'title',label:'标题'},{value:'bold',label:'加粗'},{value:'quote',label:'引用'},
]
function escapeText(s:string){
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
}
function textValue(s:string){
  const entities:Record<string,string>={quot:'"',apos:"'",amp:'&',lt:'<',gt:'>',nbsp:'\u00a0'}
  return s.replace(/&(quot|apos|amp|lt|gt|nbsp|#\d+|#x[0-9a-f]+);/gi,(raw:string,name:string)=>{
    if(!name.startsWith('#'))return entities[name.toLowerCase()]||raw
    const cp=Number(name.slice(1).replace(/^x/i,'0x'))
    return Number.isInteger(cp)&&cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):raw
  })
}
function paragraph(text:string,style:string){
  const html=escapeText(text).replace(/\r?\n/g,'<br>')
  if(style==='title')return '<h2>'+html+'</h2>'
  if(style==='quote')return '<blockquote><p>'+html+'</p></blockquote>'
  if(style==='bold')return '<p><strong>'+html+'</strong></p>'
  return '<p>'+html+'</p>'
}
export function noteParagraphs(original:string){
  const slots:Slot[]=[]
  const rich=/<[a-z][^>]*>/i.test(original)
  const parts=rich?original.split(/(<!--[\s\S]*?-->|<\/?[a-z](?:[^>"']|"[^"]*"|'[^']*')*>)/gi):[original]
  const keys=new Map<number,Slot>()
  let skip=false
  parts.forEach((raw,i)=>{
    if(rich&&i%2){
      if(/^<(script|style|template)\b/i.test(raw))skip=true
      if(/^<\/(script|style|template)>/i.test(raw))skip=false
    }else if(!skip&&(!rich||raw.trim())){
      const label=slots.length?'正文片段 '+(slots.length+1):'笔记正文'
      const field={key:slots.length?'content'+slots.length:'content',label,value:textValue(raw)}
      slots.push(field)
      keys.set(i,field)
    }
  })
  if(!slots.length)slots.push({key:'content',label:'笔记正文',value:''})
  function compose(input:Record<string,string>,removed:string[]){
    const style=input.noteStyle||'body'
    const formatted=parts.map((raw,i)=>{
      const field=keys.get(i)
      if(!field)return raw
      const value=input[field.key]??field.value
      if(!rich&&style!=='body')return paragraph(value,style)
      if(value===field.value)return raw
      return rich?escapeText(value).replace(/\r?\n/g,'<br>'):escapeText(value)
    }).join('').replace(/<span\s+data-note-image=(["'])([^"']+)\1\s*><\/span>/gi,
      (raw,quote,path)=>removed.includes(path)?'':raw)
    const extra=rich?(keys.size?input.append:input.content):''
    return formatted+(extra?.trim()?paragraph(extra,style):'')
  }
  return {slots,rich,append:rich&&!!keys.size,compose}
}
