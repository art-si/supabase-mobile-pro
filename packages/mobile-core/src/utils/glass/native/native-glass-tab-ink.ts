// Native equivalent of GlassLens.paintOptions (eb79ea7, MIT). Only the
// current control's own labels are drawn. No view or page snapshots.
import { glassGlyphs, type GlassGlyph } from '../render/glass-glyphs'

export type TabLabel = {
  label:string
  glyph?:GlassGlyph
  icon?:string
  size:number
  sizeToken:string
  family?:string
  weight?:'500'|'600'
}
export type TabLabelBox = TabLabel & { x:number; y:number; width:number }
type Context = CanvasRenderingContext2D

declare const __MOBILE_TMS_SC__: number[] | null
declare const __MOBILE_PRO_SC__: boolean

// The moving lens must measure the same face as the label underneath it.
export function tabCanvasFont(ctx: Context, weight: TabLabel['weight'], size: number, systemStack = false, family?:string) {
  const value = weight ?? '600'
  const spec = value + ' ' + size + 'px '
  ctx.font = spec + 'sans-serif'
  try {
    if (family === 'serif' || family === 'monospace')
      ctx.font = spec + family
    else if (typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__)
      ctx.font = spec + 'TmsSC' + value
    else if (typeof __MOBILE_PRO_SC__ !== 'undefined' && __MOBILE_PRO_SC__)
      ctx.font = spec + (value === '500' ? 'ProSC500' : 'ProSC700')
    else if (systemStack)
      ctx.font = spec + '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif'
  } catch { /* Some canvas hosts accept only the system family. */ }
}

// The shared glyph source uses absolute strokes and paired relative half
// circles. Keep the supported subset explicit and reject other SVG commands.
export function drawGlyph(ctx:Context, glyph:GlassGlyph, left:number, mid:number, d:number) {
  const path=glassGlyphs[glyph]
  if (!path) return false
  const tokens=path.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g)
  if (!tokens) return false
  let i=0, x=0, y=0
  const take=()=>Number(tokens[i++])
  const unit=d*16/24
  const X=(n:number)=>left+unit*n
  const Y=(n:number)=>mid+unit*(n-12)
  ctx.beginPath()
  while (i<tokens.length) {
    switch(tokens[i++]) {
      case 'M': x=take(); y=take(); ctx.moveTo(X(x),Y(y)); break
      case 'L': x=take(); y=take(); ctx.lineTo(X(x),Y(y)); break
      case 'V': y=take(); ctx.lineTo(X(x),Y(y)); break
      case 'H': x=take(); ctx.lineTo(X(x),Y(y)); break
      case 'C': {
        const x1=take(), y1=take(), x2=take(), y2=take()
        x=take()
        y=take()
        ctx.bezierCurveTo(X(x1),Y(y1),X(x2),Y(y2),X(x),Y(y))
        break
      }
      case 'a': {
        const r=take(), ry=take(), angle=take(), large=take(), sweep=take(), dx=take(), dy=take()
        if (r!==ry || angle!==0 || large!==1 || sweep!==0 || Math.abs(dx)!==2*r || dy!==0) return false
        const start=dx>0?Math.PI:0
        ctx.arc(X(x+dx/2),Y(y),unit*r,start,start-Math.PI,true)
        x+=dx
        break
      }
      case 'Z': ctx.closePath(); break
      default: return false
    }
  }
  ctx.lineWidth=unit*1.5
  ctx.lineCap='round'
  ctx.lineJoin='round'
  ctx.stroke()
  return true
}

// GlassLens MIRROR sees soft patches about half an option high. Pool the
// local neutral track and its labels once, without reading the page behind
// the control. Outside this grid the ambient colour is the page surface.
function tabSurround(mask:Uint8Array, width:number, height:number, scale:number, top:number, bottom:number, dark:boolean) {
  const h=(top-6)/.3
  const reach=Math.max(24,Math.min(96,.55*h))*scale
  const step=Math.max(1,Math.round(reach))
  const cols=Math.ceil(width/step), rows=Math.ceil(height/step)
  const grid=new Float32Array(cols*rows)
  const pad=16*scale
  const left=Math.round(pad), right=width-left
  const first=Math.round(top*scale), last=height-Math.round(bottom*scale)
  // Track opacity and inactive label contrast, relative to the surface.
  const middle=dark ? .08 : -.05
  const label=dark ? .57 : -.49
  for(let y=first;y<last;y++) {
    const row=Math.floor(y/step)*cols
    for(let x=left;x<right;x++) {
      grid[row+Math.floor(x/step)]+=middle+label*mask[y*width+x]/255
    }
  }
  for(let i=0;i<grid.length;i++) grid[i]/=step*step
  function value(x:number,y:number) {
    return x<0 || y<0 || x>=cols || y>=rows ? 0 : grid[y*cols+x]
  }
  function sample(x:number,y:number) {
    const u=x/step-.5, v=y/step-.5
    const i=Math.floor(u), j=Math.floor(v), dx=u-i, dy=v-j
    return (value(i,j)*(1-dx)+value(i+1,j)*dx)*(1-dy)+(value(i,j+1)*(1-dx)+value(i+1,j+1)*dx)*dy
  }
  return {reach,sample}
}

export function tabInkLayer() {
  let labels:TabLabelBox[]=[]
  let ink:Uint8Array | undefined
  let surround:ReturnType<typeof tabSurround> | undefined
  let width=0, height=0, white=false
  return {
    layout(next:TabLabelBox[]) {
      labels=next
      surround=undefined
      ink=undefined
    },
    // One coverage mask serves both the refracted image and the stationary
    // foreground at landing. Reuse it throughout the gesture.
    get items(){ return labels },
    get surround(){return surround},
    read(ctx:Context, d:number, top:number, dark=false, bottom=0) {
      if (ink && white===dark && ctx.canvas.width===width && ctx.canvas.height===height) return ink
      ink=undefined
      white=dark
      surround=undefined
      if (!labels.length) return
      width=ctx.canvas.width
      height=ctx.canvas.height
      try {
        // Canvas rasterizers can adjust glyph coverage for the paint
        // colour. A white stencil makes dark text visibly too heavy.
        ctx.fillStyle=dark?'#fff':'#171717'
        ctx.strokeStyle=ctx.fillStyle
        ctx.textAlign='left'
        ctx.textBaseline='alphabetic'
        for (const item of labels) {
          const {label,glyph,size}=item
          const center=d*(item.x+16), mid=d*(item.y+top)
          const font=size*d
          tabCanvasFont(ctx,item.weight,font,true,item.family)
          const metric=ctx.measureText(label)
          if (!(metric.width>0)) return
          const ascent=metric.fontBoundingBoxAscent, descent=metric.fontBoundingBoxDescent
          // Match paintOptions: place ink at the label's left edge. The
          // baseline sits on the logical text line, even at 2x backing scale.
          const baseline=Number.isFinite(ascent-descent)
            ? Math.floor((mid+(ascent-descent)/2)/d)*d : mid+font*.35
          const left=center-item.width*d/2
          if (metric.width>item.width*d) ctx.fillText(label,left,baseline,item.width*d)
          else ctx.fillText(label,left,baseline)
          if (item.icon && (!glyph || !drawGlyph(ctx,glyph,center-(item.width/2+24)*d,mid,d))) return
        }
        const data=ctx.getImageData(0,0,width,height).data
        const mask=new Uint8Array(width*height)
        let painted=false
        for (let i=0;i<mask.length;i++) {
          mask[i]=data[i*4+3]
          if (mask[i]) painted=true
        }
        if (painted) {
          ink=mask
          if (bottom) surround=tabSurround(ink,width,height,d,top,bottom,dark)
        }
        return ink
      } catch {
        // Older native hosts can still draw glass below the native labels.
        labels=[]
      } finally {
        ctx.clearRect(0,0,width,height)
      }
    },
  }
}
