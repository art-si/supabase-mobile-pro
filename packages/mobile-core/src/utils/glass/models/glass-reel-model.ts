// Native subset of GlassDateReel (eb79ea7, Bilal Abdullah Gürşen, MIT).
// See vendor/liquid-glass/LICENSE. Keep DOM and WebGL out of native bundles.
import { stepSpring } from './glass-switch-model'

export const REEL = {
  row:36, angle:20*Math.PI/180, radius:3.36, depth:4, fade:1.5,
  intro:6, stagger:.07, reveal:{duration:.36,ease:'cubic-bezier(.22,1,.36,1)',turn:.12},
  drag:42, friction:3, spring:{omega:17.5,zeta:1.04}, stretch:{limit:3,resistance:.5}
}
const radius=REEL.row*REEL.radius
// Start at a valid year even when the requested value is close to the minimum.
// The intro moves only the drum. It never commits a value to the parent form.
export function reelIntro(target:number, count:number, cyclic:boolean, order:number) {
  const steps=REEL.intro+order
  let from=target-steps
  if (!cyclic && from<0) {
    from=target+steps<count ? target+steps : target===0 ? Math.min(1,count-1) : 0
  }
  return {from,wait:order*REEL.stagger+REEL.reveal.turn}
}
export function reelIndex(i:number, count:number, cyclic:boolean) {
  if (count<2) return 0
  return cyclic ? ((i%count)+count)%count : Math.min(count-1,Math.max(0,i))
}

// Only the front half of the cylinder is visible. Keep the same nine
// native text nodes throughout the drag, even when the value wraps.
export function reelRow(position:number, slot:number, count:number, cyclic:boolean) {
  const i=Math.round(position)+slot-4
  const theta=(i-position)*REEL.angle
  const cos=Math.max(0,Math.cos(theta))
  const perspective=REEL.depth/(REEL.depth+1-cos)
  return {
    index:reelIndex(i,count,cyclic),
    opacity:!cyclic && (i<0 || i>=count) ? 0 : Math.pow(cos,REEL.fade),
    y:radius*Math.sin(theta), sx:perspective, sy:perspective*cos
  }
}
export function reelTap(distance:number) {
  return Math.asin(Math.min(1,Math.max(-1,distance/radius)))/REEL.angle
}
export function reelDrag(start:number, dy:number, count:number, cyclic:boolean) {
  const raw=start-dy/REEL.drag
  if (cyclic) return raw
  const end=reelIndex(raw,count,false)
  const {limit,resistance}=REEL.stretch
  const past=raw-end
  return end+Math.sign(past)*limit*(1-1/(1+Math.abs(past)*resistance/limit))
}
export function reelRelease(x:number, v:number, count:number, cyclic:boolean) {
  function land(at:number) {
    return cyclic ? Math.round(at) : reelIndex(Math.round(at),count,false)
  }
  if ((cyclic || (x>=0 && x<=count-1)) && Math.abs(v)>.5) {
    const target=land(x+v/REEL.friction)
    const rate=v/(target-x)
    if (rate>1 && rate<8) return {target,rate}
  }
  return {target:land(x),rate:0}
}
export function stepReel(state:{x:number;v:number}, target:number, rate:number, seconds:number) {
  const dt=Math.min(.05,Math.max(0,seconds))
  if (!rate) return stepSpring(state,target,REEL.spring.omega,REEL.spring.zeta,dt)
  const left=(target-state.x)*Math.exp(-rate*dt)
  state.x=target-left
  state.v=rate*left
  if (Math.abs(left)>=.002) return true
  state.x=target
  state.v=0
  return false
}
