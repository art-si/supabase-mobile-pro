// GlassSlideToConfirm (eb79ea7), Copyright (c) 2026 Bilal Abdullah Gürşen.
// MIT, see vendor/liquid-glass/LICENSE. Only the parent can submit a form.
import { stepSpring, type Spring } from './glass-switch-model'
// #ifdef APP-HARMONY
import { bezierEase } from '../../../vendor/liquid-glass/glass-wave-model'
const inkEase=bezierEase(.25,.1,.25,1)
// #endif

export const clampSlide = (v:number) => Math.min(1,Math.max(0,v))
export function slideMotion() {
  const x={x:0,v:0}, tail={x:0,v:0}, swell={x:0,v:0}, press={x:0,v:0}
  const collapse={x:0,v:0}, dissolve={x:0,v:0}, spin={x:0,v:0}, morph={x:0,v:0}
  const popX={x:0,v:0}, popY={x:0,v:0}
  let arrived=false, greeted=false, returning=false
  // #ifdef APP-HARMONY
  let ink=0, inkFrom=0, inkTo=0, inkTime=0
  // #endif
  // These are visual states. They never call the business action, including
  // when the host restores a pending request or cancels an ongoing gesture.
  function step(dt:number,h:number,travel:number,offset:number,held:boolean,
    busy:boolean,done:boolean,still:boolean) {
    let moving=false
    function spring(s:Spring,target:number,omega:number,zeta:number) {
      if (still) {
        s.x=target
        s.v=0
      } else if (stepSpring(s,target,omega,zeta,dt)) moving=true
    }
    const d=h-8
    if (!busy && !done) {
      if (arrived) returning=true
      arrived=false
    }
    if (held || busy || done) returning=false
    const goal=held ? (offset<0 ? 4*offset/(d/2-offset) : Math.min(travel,offset)) :
      busy || done || (returning && collapse.x>.09) ? travel : 0
    spring(x,goal,held ? 40 : returning ? 22 : 14,held ? .999 : .75)
    if (goal===0 && x.x===0) returning=false
    const open=Number(!still && (held || Math.abs(x.x-goal)>d*.06))
    spring(press,open,16,.6)
    // #ifdef APP-HARMONY
    // The web thumb transitions color for 150ms from the moment the lens
    // opens. A quick release reverses from its current color.
    if (still) ink=inkTo=0
    if (open!==inkTo) {
      inkFrom=ink
      inkTo=open
      inkTime=0
    }
    if (ink!==inkTo) {
      inkTime+=dt
      const duration=.15*Math.abs(inkTo-inkFrom)
      ink=inkTime>=duration ? inkTo : inkFrom+(inkTo-inkFrom)*inkEase(inkTime/duration)
      if (ink!==inkTo) moving=true
    }
    // #endif
    spring(tail,x.x,17,.8)
    spring(swell,Number(!still && held),24,.32)
    if ((busy || done) && Math.abs(x.x-travel)<=d*.06) arrived=true
    spring(collapse,Number(arrived),13.4,1)
    const confirmed=done && collapse.x>.99
    if (confirmed && !greeted && !still) {
      popX.v+=29
      popY.v+=18.7
    }
    greeted=confirmed
    const spinning=busy && !done && collapse.x>.6
    spring(spin,Number(spinning),spinning ? 18 : 40,1)
    spring(dissolve,Number(confirmed || (!done && dissolve.x>.5 && collapse.x>.75)),40,1)
    spring(morph,Number(confirmed),20,1)
    spring(popX,0,17,.42)
    spring(popY,0,12,.34)
    const squash=held ? 0 : Math.min(.2,1.15*Math.max(0,-x.x)/d)
    const at=Math.max(x.x,-(4+d/2*squash))
    const speed=clampSlide(Math.abs(x.v)/(22*d))
    const p=clampSlide(x.x/travel)
    const c=clampSlide(collapse.x)
    const off=c*travel, back=Math.min(0,at+d/2*squash)
    const a=Math.max(0,tail.x-off-back), b=Math.max(0,at-off-back)
    const lift=clampSlide(press.x)
    return {
      moving,at,p,off,back,a,b,c,held,lift,
      // #ifdef APP-HARMONY
      ink,
      // #endif
      fill:lift+(1-lift)*clampSlide((Math.max(a,b)-.5)/6),
      lead:.75*Math.min(4,Math.max(0,-at)), stretch:Math.min(16,.78*Math.max(0,at-travel)),
      amp:Math.max(0,swell.x)*.043*h*(1+.8*speed),
      grow:1+.12*Math.min(1.15,Math.max(-.12,press.x)),
      sx:(1+.2*speed)*(1-squash)*(1+.12*popX.x),
      sy:(1-.12*speed)*(1+.6*squash)*(1+.12*popY.x),
      spin:clampSlide(spin.x), tint:clampSlide(dissolve.x), mark:clampSlide(morph.x),
    }
  }
  return {step, hint(h:number) { x.v=8*(h-8) }}
}
export type SlideFrame = ReturnType<ReturnType<typeof slideMotion>['step']>
