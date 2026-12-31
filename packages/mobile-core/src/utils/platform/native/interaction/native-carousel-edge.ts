// Canvas2D adaptation of GlassCarousel's FRAGMENT shader for the decorative
// fruit slides. Bilal Abdullah Gürşen, MIT. See vendor/liquid-glass/LICENSE.
// Never snapshot a page or an application's arbitrary carousel slot.
import type { nativeCarouselFrame } from '../../../glass/models/glass-carousel-layout'

export type CarouselFrame = ReturnType<typeof nativeCarouselFrame>

export function carouselEdge(frame:CarouselFrame, vertical:boolean, end:boolean) {
  const along = vertical ? frame.windowHeight : frame.windowWidth
  const across = vertical ? frame.windowWidth : frame.windowHeight
  const length = frame.stride-16
  const room = Math.floor((along-length)/2)
  // MEET occupies the last 40%. There the mapping is already the original
  // image, so the native slide can draw that part without a second layer.
  const depth = Math.round(.6*Math.min(room,Math.round(2*3.15*length)))
  if (room < 8 || depth <= 0 || across <= 0 || depth*across > 65536) return
  return {
    along, across, length, depth, vertical, end,
    left:frame.inset + (!vertical && end ? along-depth : 0),
    top:vertical && end ? along-depth : 0,
    width:vertical ? Math.round(across) : depth,
    height:vertical ? depth : Math.round(across),
  }
}

type Edge = NonNullable<ReturnType<typeof carouselEdge>>
const rgb = (hex:string) => Number.parseInt(hex.slice(1),16)
function dim(ink:number, paper:number, fade:number) {
  if (!fade) return ink
  // Settled neighbours are always at half opacity.
  if (fade === .5) return (ink & paper) + (((ink ^ paper) & 0xfefefe) >>> 1)
  const mix = (a:number,b:number) => Math.round(a+(b-a)*fade)
  return (mix(ink>>16,paper>>16)<<16) | (mix(ink>>8 & 255,paper>>8 & 255)<<8) | mix(ink & 255,paper & 255)
}

function fruitColour(frame:CarouselFrame, palette:readonly string[], seeds:readonly number[][]) {
  const [wall,table,plate] = palette.map(rgb)
  const { pictureWidth:w, pictureHeight:h } = frame
  const radius = Math.min(20,w/2,h/2)
  const r = w*.39
  const top = h*.76-r
  return (x:number,y:number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return -1
    const dx = Math.max(0,radius-Math.min(x,w-x))
    const dy = Math.max(0,radius-Math.min(y,h-y))
    if (dx*dx+dy*dy > radius*radius) return -1
    const u = (x-w/2)/r, v = (y-top)/r
    const distance = u*u+v*v
    if (v >= 0 && distance <= 1) {
      if (distance > .94*.94) return 0x1f6b3f
      if (distance > .89*.89) return 0x7db85a
      if (distance > .84*.84) return 0xf7f3e3
      for (const point of seeds) {
        const sx = u+1-point[0]*.02-.03
        const sy = Math.max(0,Math.abs(v-point[1]*.01-.045)-.015)
        if (sx*sx+sy*sy <= .03*.03) return 0x1b1b1d
      }
      return 0xe0383e
    }
    if (y < .7*h) return wall
    const a = (x/w-.5)/.36, b = (y/h-.76)/.05
    return a*a+b*b <= 1 ? plate : table
  }
}

// The native swiper supplies the centres. During a swipe the outgoing slide
// can cross the edge before the next one arrives, in either orientation.
export function carouselPage(frame:CarouselFrame, vertical:boolean, index:number,
  root:{left:number;top:number;width:number}, face:{left:number;top:number;width:number;height:number}) {
  if (!(frame.stride>0 && root.width>0 && face.width>0 && face.height>0)) return
  const delta = vertical
    ? root.top+frame.windowHeight/2-face.top-face.height/2
    : root.left+root.width/2-face.left-face.width/2
  if (Number.isFinite(delta)) return index+delta/frame.stride
}

export function paintCarouselEdge(ctx:CanvasRenderingContext2D, frame:CarouselFrame, edge:Edge,
  palettes:readonly string[][], seeds:readonly number[][], background:string, page:number) {
  const { along, across, length, depth, vertical, end, width, height } = edge
  const paper = rgb(background)
  const sign = end ? -1 : 1
  const fall = (d:number,reach:number) => {
    const tail = Math.exp(-depth/reach)
    return Math.max(0,(Math.exp(-d/reach)-tail)/(1-tail))
  }
  // Limit the work to faces that can touch this strip, including the
  // red/blue fringe. A clear gap must not hold pixels from a previous page.
  const layers = palettes.flatMap((palette,index)=>{
    const centre = along/2+(index-page)*frame.stride
    const distance = Math.min(1,Math.abs(index-page))
    const scale = 1-.1*distance
    const fromEdge = end ? along-centre : centre
    if (fromEdge-length*scale/2>depth*2 || fromEdge+length*scale/2 < -depth) return []
    const sample = fruitColour(frame,palette,seeds)
    const fade = .5*distance
    return [{fade, at:(axis:number,cross:number)=>{
      const u = length/2+(axis-centre)/scale
      const v = across/2+cross/scale
      return vertical ? sample(v,u) : sample(u,v)
    }}]
  })
  if (!layers.length) return
  const offsets = Array.from({length:depth},(_,i)=>{
    const d = end ? depth-i-.5 : i+.5
    return {
      axis:end ? along-d : d,
      push:sign*depth/3.15*fall(d,depth/3.15),
      swell:1+.095*fall(d,.89*depth/6.3),
    }
  })
  function colour(x:number,y:number) {
    const { axis,push,swell } = offsets[vertical ? y : x]
    const cross = (vertical ? x : y)+.5-across/2
    const offset = push*(1+.31*(1-(cross/(across*.65))**2))
    const side = cross/swell
    const centre = axis+offset
    let clear = false
    for (const layer of layers) {
      const ink = layer.at(centre,side)
      if (ink < 0) {
        // Retain native caption glyphs below the picture.
        clear ||= layer.at(axis,cross) >= 0
        continue
      }
      const split = 1.255*offset
      const red = layer.at(centre+split,side)
      const blue = layer.at(centre-split,side)
      return dim(((red < 0 ? ink : red) & 0xff0000) | (ink & 0xff00) | ((blue < 0 ? ink : blue) & 0xff),paper,layer.fade)
    }
    return clear ? paper : -1
  }
  const sx = ctx.canvas.width/width, sy = ctx.canvas.height/height
  const fills = new Map<number,string>()
  for (let y=0;y<height;y++) {
    const top = Math.round(y*sy)
    let start = 0, value = colour(0,y)
    for (let x=1;x<=width;x++) {
      const next = x === width ? -1 : colour(x,y)
      if (value === next) continue
      if (value >= 0) {
        let fill = fills.get(value)
        if (!fill) {
          fill = '#'+value.toString(16).padStart(6,'0')
          fills.set(value,fill)
        }
        ctx.fillStyle = fill
        const left = Math.round(start*sx)
        ctx.fillRect(left,top,Math.round(x*sx)-left,Math.round((y+1)*sy)-top)
      }
      start = x
      value = next
    }
  }
}
