import { runtimeFailure } from './runtime-failure'
import { chooseImages } from './files'
import { isLocalMediaFile, readLocalMediaSize } from './native-media-file'

export interface MobileFile {
  name:string
  size:number
  arrayBuffer:()=>Promise<ArrayBuffer>
}
export type StorageObject={bytes:ArrayBuffer;mime:string}

type Options={accept:string;maxBytes:number;imagesOnly?:boolean}
const tooLarge=(limit:number)=>'请选择不超过 '+Math.floor(limit/1024/1024)+' MB 的文件'
const readFailed='无法读取所选文件，请重新选择'

// #ifndef H5
function fromPath(path:string,name:string,maxBytes:number):Promise<MobileFile>{
  return new Promise((resolve,reject)=>{
    if(!isLocalMediaFile(path))return reject(Error(readFailed))
    readLocalMediaSize(uni,path,size=>{
      if(!Number.isSafeInteger(size)||size<=0||size>maxBytes)return reject(Error(tooLarge(maxBytes)))
      resolve({name,size,arrayBuffer:()=>new Promise<ArrayBuffer>((ok,fail)=>{
        uni.getFileSystemManager().readFile({filePath:path,success:res=>{
          if(typeof res.data==='string'||res.data.byteLength!==size)fail(Error(readFailed))
          else ok(res.data)
        },fail:()=>fail(Error(readFailed))})
      })})
    },()=>reject(Error(readFailed)))
  })
}
// #endif

/** Called from a user gesture. Cancellation leaves the current draft untouched. */
export async function selectMobileFile(options:Options):Promise<MobileFile|undefined>{
  // #ifdef H5
  return new Promise((resolve,reject)=>{
    const input=document.createElement('input')
    input.type='file'
    input.accept=options.accept
    input.addEventListener('change',()=>{
      const file=input.files?.[0]
      if(file&&(!file.size||file.size>options.maxBytes))reject(Error(tooLarge(options.maxBytes)))
      else resolve(file)
    },{once:true})
    input.addEventListener('cancel',()=>resolve(undefined),{once:true})
    input.click()
  })
  // #endif
  // #ifdef MP-WEIXIN
  if(!options.imagesOnly && typeof uni.chooseMessageFile==='function'){
    return new Promise((resolve,reject)=>{
      uni.chooseMessageFile({count:1,type:'all',success:res=>{
        const file=res.tempFiles[0]
        if(file)fromPath(file.path,file.name,options.maxBytes).then(resolve,reject)
        else resolve(undefined)
      },fail:err=>runtimeFailure(err) === 'cancel'?resolve(undefined):reject(Error(readFailed))})
    })
  }
  // #endif
  // #ifndef H5
  const [path]=await chooseImages(1)
  if(!path)return
  const extension=/\.(jpe?g|png|webp|gif)$/i.exec(path)?.[1]||'jpg'
  return fromPath(path,'图片-'+Date.now()+'.'+extension,options.maxBytes)
  // #endif
}

/** Detect the actual format before saving a private image, including files with no extension. */
export function photoFormat(buffer:ArrayBuffer){
  const b=new Uint8Array(buffer)
  const matches=(offset:number,seq:number[])=>seq.every((x,i)=>b[i+offset]===x)
  if(matches(0,[255,216,255]))return {suffix:'jpg',mime:'image/jpeg'}
  if(matches(0,[137,80,78,71,13,10,26,10]))return {suffix:'png',mime:'image/png'}
  if(matches(0,[71,73,70,56])&&[55,57].includes(b[4])&&b[5]===97)return {suffix:'gif',mime:'image/gif'}
  if(matches(0,[82,73,70,70])&&matches(8,[87,69,66,80]))return {suffix:'webp',mime:'image/webp'}
  throw Error('请选择 JPG、PNG、WebP 或 GIF 图片')
}
