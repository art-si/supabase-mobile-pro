import { asciiBase64 } from './native-glass-glyph'
import { flamePaths } from '../render/glass-glyphs'

// Fixed, local SVGs keep the sharp stops and cutouts on both Vapor hosts.
// The weather paths match the H5 masks (Hugeicons, MIT, see glass-glyphs).
const navigation = 'M15.8353 4.29256L8.34527 7.32048C4.79302 8.75652 3.0169 9.47453 3.00021 10.459C2.99809 10.5846 3.01186 10.7098 3.04121 10.8319C3.2714 11.7893 5.16111 12.1042 8.94051 12.7341C9.85191 12.886 10.3076 12.962 10.6276 13.2454C10.6725 13.2852 10.715 13.3277 10.7548 13.3726C11.0382 13.6925 11.1141 14.1482 11.266 15.0597C11.8959 18.8389 12.2109 20.7286 13.1682 20.9588C13.2902 20.9881 13.4156 21.0019 13.5411 20.9998C14.5256 20.9831 15.2435 19.207 16.6795 15.6549L19.7074 8.16477C20.8293 5.38967 21.3902 4.00211 20.6941 3.30595C19.9979 2.60978 18.6104 3.17071 15.8353 4.29256Z'
const cloud = 'M17.4776 10.0001C17.485 10 17.4925 10 17.5 10C19.9853 10 22 12.0147 22 14.5C22 16.9853 19.9853 19 17.5 19H7C4.23858 19 2 16.7614 2 14C2 11.4003 3.98398 9.26407 6.52042 9.0227M17.4776 10.0001C17.4924 9.83536 17.5 9.66856 17.5 9.5C17.5 6.46243 15.0376 4 12 4C9.12324 4 6.76233 6.20862 6.52042 9.0227M17.4776 10.0001C17.3753 11.1345 16.9286 12.1696 16.2428 13M6.52042 9.0227C6.67826 9.00768 6.83823 9 7 9C8.12582 9 9.16474 9.37209 10.0005 10'

// Vapor rounds a percentage radius to a capsule. Keep the web ellipse
// on the carousel's square illustration, including its short end curves.
export function fruitPlate(color:string) {
  return image(216,30,'<ellipse cx="108" cy="15" rx="108" ry="15" fill="'+color+'"/>')
}

function image(w:number,h:number,body:string) {
  const scale = Math.min(4,1024/Math.max(w,h))
  return 'data:image/svg+xml;base64,'+asciiBase64(
    '<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.round(w*scale)+'" height="'+Math.round(h*scale)+
    '" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>')
}

function filled(path:string,color:string) {
  return '<path d="'+path+'" stroke="'+color+'" fill="'+color+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
}

// One decorative image per scene. A native canvas created while a page
// is mounting can still have zero bounds and miss its only paint.
export function gridImage(grid:{columns:number;rows:number;opacity:number[]}, dark:boolean) {
  const cells = grid.opacity.map((alpha,i)=>{
    if (!alpha) return ''
    const x = (i%grid.columns)*40, y = Math.floor(i/grid.columns)*40
    const fill = (alpha*.1).toFixed(4)
    return '<path fill-opacity="'+fill+'" d="M'+x+' '+y+'h40v1h-40Z"/>'+
      '<path fill-opacity="'+fill+'" d="M'+x+' '+y+'v40h1v-40Z"/>'
  })
  return image(grid.columns*40,grid.rows*40,
    '<g fill="'+(dark?'#ffffff':'#000000')+'">'+cells.join('')+'</g>')
}

// Like the stage grid these are static backgrounds. Keep the moving
// connection between buttons on its own transparent canvas.
export function buttonMarks(corners:boolean,dark:boolean) {
  const width = corners ? 672 : 481
  const marks = []
  for (let i=0;i<(corners?33:61);i++) {
    const height = corners ? 1 : i%10===0 ? 112 : i%5===0 ? 80 : 40
    const x = corners ? 0 : 8*i
    const y = corners ? i*287/32 : (288-height)/2
    const opacity = corners ? .1 : .15*Math.min(1,(1-Math.abs(i-30)/30)/.4)
    marks.push('<rect x="'+x+'" y="'+y+'" width="'+(corners?width:1)+'" height="'+height+'" fill-opacity="'+opacity.toFixed(4)+'"/>')
  }
  return image(width,288,'<g fill="'+(dark?'#ffffff':'#000000')+'">'+marks.join('')+'</g>')
}

export function weatherImages(color:string) {
  return {navigation:image(24,24,filled(navigation,color)),cloud:image(24,24,filled(cloud,color))}
}

export function activityImage(size:number) {
  const c=size/2, r=c-4.25, end=2*Math.PI*420/600
  const icon=size===48?16:20
  return image(size,size,
    '<g fill="none" stroke="#ff375f" stroke-width="8.5">'+
    '<circle cx="'+c+'" cy="'+c+'" r="'+r+'" stroke-opacity="0.22"/>'+
    '<path d="M'+c+' 4.25 A'+r+' '+r+' 0 1 1 '+(c+r*Math.sin(end))+' '+(c-r*Math.cos(end))+'"/></g>'+
    '<g transform="translate('+(size-icon)/2+' '+(size-icon)/2+') scale('+icon/24+')">'+
    flamePaths.map(path=>filled(path,'#ff375f')).join('')+'</g>')
}

export function wallpaperImage(w:number,h:number) {
  const angle=25*Math.PI/180
  const span=w*Math.sin(angle)+h*Math.cos(angle)
  // A CSS 155deg gradient projected onto the diagonal of the actual frame.
  const stops=[0,.24,.46,.66,.84]
  const stripes=['#0a84ff','#5e5ce6','#bf5af2','#ff375f','#ff9f0a'].map((color,i)=>
    '<rect x="-1024" y="'+(span*stops[i])+'" width="2048" height="'+span+'" fill="'+color+'"/>')
  return image(w,h,'<g transform="rotate(-25)">'+stripes.join('')+'</g>'+
    '<circle cx="'+(.08*w+80)+'" cy="40" r="80" fill="#ffd60a"/>'+
    '<circle cx="'+(.94*w-112)+'" cy="'+(.38*h+112)+'" r="112" fill="#30d158"/>'+
    '<circle cx="'+(.22*w+96)+'" cy="'+(h-32)+'" r="96" fill="#fff"/>')
}

export const coverImage=image(100,100,
  '<defs><linearGradient id="disc" x1="0" y1="0" x2="1" y2="1">'+
  '<stop stop-color="#ff375f"/><stop offset="1" stop-color="#5e5ce6"/></linearGradient></defs>'+
  '<rect width="100" height="100" fill="url(#disc)"/><circle cx="30" cy="30" r="22" fill="#ffd60a"/>')
