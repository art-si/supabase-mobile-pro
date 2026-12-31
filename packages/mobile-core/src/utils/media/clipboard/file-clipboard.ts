import type {MobileFile} from '../picker/mobile-file-picker'

// H5 only. Read the clipboard exclusively from a paste event or a direct user action.
const formats:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp','application/pdf':'pdf'}
export async function readClipboardFiles(data?:DataTransfer|null):Promise<MobileFile[]>{
  if(data)return Array.from(data.files)
  if(!window.isSecureContext||!navigator.clipboard?.read)throw Error('浏览器不支持读取剪贴板，请选择附件')
  const result:MobileFile[]=[]
  for(const item of await navigator.clipboard.read()){
    const type=item.types.find(t=>Object.hasOwn(formats,t))
    if(!type)continue
    const blob=await item.getType(type)
    result.push(new File([blob],'粘贴-'+Date.now()+'-'+(result.length+1)+'.'+formats[type],{type}))
  }
  return result
}

async function png(url:string,active:()=>boolean){
  const response=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
  if(!active()||!response.ok)throw Error('图片读取失败')
  const blob=await response.blob()
  if(!active()||blob.size>20*1024*1024||!/^image\/(png|jpeg|gif|webp)$/.test(blob.type))throw Error('无法复制此图片')
  if(blob.type==='image/png')return blob
  const bitmap=await createImageBitmap(blob)
  try{
    if(bitmap.width*bitmap.height>16000000)throw Error('图片过大')
    const surface=document.createElement('canvas')
    surface.width=bitmap.width
    surface.height=bitmap.height
    const context=surface.getContext('2d')
    if(!context||!active())throw Error('无法处理图片')
    context.drawImage(bitmap,0,0)
    return await new Promise<Blob>((ok,fail)=>surface.toBlob(result=>result&&active()?ok(result):fail(Error('无法复制图片')),'image/png'))
  }finally{bitmap.close()}
}
export function copyClipboardImage(url:string,active:()=>boolean){
  if(!window.isSecureContext||!navigator.clipboard?.write||typeof ClipboardItem==='undefined'||!active())throw Error('请使用复制链接')
  return navigator.clipboard.write([new ClipboardItem({'image/png':png(url,active)})])
}
