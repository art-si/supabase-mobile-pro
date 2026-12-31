// GlassLens at eb79ea7. Copyright (c) 2026 Bilal Abdullah Gürşen.
// MIT, see vendor/liquid-glass/LICENSE. No DOM or platform dependencies.
import { stepSpring, type Spring } from './glass-switch-model'

export type TabBox = { x:number; y:number; w:number; h:number }
export const tabHold = 100
export const tabGrace = 80
const spring = (x=0):Spring => ({ x, v:0 })
const clamp = (x:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,x))

// Native layout cannot query the DOM's max-content width. Reserve a full
// em for each CJK glyph and use the measured theme size, not a smaller font.
export function controlLabelWidth(label:string, font:number, extras:number) {
  let em=0
  for (const char of label) em += char.charCodeAt(0) < 128 ? .65 : 1
  return em*font + extras
}

// H5 distributes free space from each label's natural width before applying
// the 48px minimum. Clamping the basis first makes short labels too wide.
export function contentTabRow(width:number, font:number, items:readonly {label:string;icon?:string}[]) {
  if (items.length < 2 || items.length > 5 || !(width > 0 && font > 0)) return
  const bases = items.map(item => controlLabelWidth(item.label, font, item.icon ? 32 : 8))
  const room = width - (items.length - 1) * 4
  if (bases.reduce((sum, n) => sum + Math.max(48, n), 0) > room) return
  let extra = room - bases.reduce((sum, n) => sum + n, 0)
  let remaining = bases.length
  for (const n of [...bases].sort((a,b) => a-b)) {
    if (n + extra / remaining >= 48) break
    extra -= 48 - n
    remaining--
  }
  return bases.map(n => Math.max(48, n + extra / remaining))
}

export function contentTabWidths(width:number, font:number, items:readonly {label:string;icon?:string}[]) {
  const track = width - 4
  const widths = items.map(item => Math.max(48, Math.min(track - 4, Math.ceil(
    controlLabelWidth(item.label, font, item.icon ? 36 : 12)))))
  if (widths.length === 5) {
    const firstFour = widths.slice(0, 4).reduce((sum, n) => sum + n + 4, 0)
    if (firstFour <= track && firstFour + widths[4] + 4 > track)
      return widths.map(n => Math.max(n, Math.ceil(track * .26)))
  }
  return widths
}

// A traveling lens needs a single axis. Reserve the normal touch target,
// the track inset, gaps and enough space for each localized label.
export function fitsTabRow(width:number, font:number, items:readonly {label:string;icon?:string}[]) {
  if (items.length < 2 || items.length > 5 || !(width > 0 && font > 0)) return false
  const cell=(width-8)/items.length-4
  if (cell < Math.max(48,font*3.55)) return false
  return items.every(item => controlLabelWidth(item.label,font,item.icon ? 32 : 8) <= cell)
}

// GlassLens/engine.ts uses a target-scaled stop threshold for pixel springs.
function follow(s:Spring, to:number, drag:boolean, dt:number) {
  stepSpring(s,to,drag ? 40 : 14,drag ? .999 : .75,dt)
  const scale = Math.max(1,Math.abs(to))
  if (Math.abs(s.x-to)>=.0005*scale || Math.abs(s.v)>=.005*scale) return true
  s.x=to
  s.v=0
  return false
}

export function tabMotion() {
  const x=spring(), y=spring(), width=spring(), height=spring()
  const press=spring(), bud=spring(1)
  // GlassLens starts the engine's GLOW_BRIEF only on arrival from a slide.
  // A held press, a drag over the selected option or a cancelled bud is unlit.
  const glow=spring(), spread=spring()
  let wasSliding=false, hold=0, level=0
  let target:TabBox | undefined
  let drag:TabBox | undefined
  let pressed=false, apart=false, leaving=false, active=false, travel=false
  function place(box:TabBox) {
    x.x=box.x
    y.x=box.y
    width.x=box.w
    height.x=box.h
    x.v=y.v=width.v=height.v=0
  }
  function stop() {
    active=pressed=apart=leaving=travel=wasSliding=false
    hold=level=glow.x=glow.v=spread.x=spread.v=0
    drag=undefined
    press.x=press.v=bud.v=0
    bud.x=1
    if (target) place(target)
  }
  function sync(box:TabBox, animate:boolean) {
    if (!animate || !target) {
      target=box
      stop()
      return
    }
    if (!active) place(target)
    active=true
    apart=leaving=false
    target=box
  }
  function start(other:boolean) {
    if (leaving) stop()
    pressed=true
    if (!other || active) active=true
    return !active
  }
  function move(box:TabBox) {
    if (!pressed) return
    if (!active) {
      place(box)
      bud.x=bud.v=press.v=0
      press.x=1
      apart=active=true
    }
    drag=box
  }
  function release(cancel:boolean) {
    pressed=false
    drag=undefined
    if (apart && cancel) leaving=true
  }
  function step(dt:number, vertical:boolean) {
    if (!active || !target) return false
    const goal=drag || (apart ? {x:x.x,y:y.x,w:width.x,h:height.x} : target)
    const a=follow(x,goal.x,!!drag,dt)
    const b=follow(y,goal.y,!!drag,dt)
    const c=follow(width,goal.w,!!drag,dt)
    const d=follow(height,goal.h,!!drag,dt)
    const sliding=!drag && Math.hypot(x.x-goal.x,y.x-goal.y)>(vertical ? target.h : target.w)*.06
    if (wasSliding && !sliding && !pressed && !apart && !leaving) {
      if (glow.x<.08) spread.x=spread.v=0
      hold=.05
      // The engine treats this non-button host as a selected choice.
      level=Math.min(3,.45+Math.max(0,glow.x))
    }
    wasSliding=sliding
    const bright=hold>0
    hold=Math.max(0,hold-dt)
    stepSpring(glow,bright ? level : 0,bright ? 90 : 11,1,dt)
    stepSpring(spread,Number(bright || glow.x>.004),10,1,dt)
    const open=pressed || sliding || apart
    travel=open && !leaving
    const e=stepSpring(press,Number(open),16,.6,dt)
    const f=stepSpring(bud,Number(!leaving),16,.6,dt)
    const moving=a || b || c || d || e || f || bright || glow.x>.004
    if ((leaving && bud.x<.02) || (!moving && !pressed && !apart)) stop()
    return active && moving
  }
  function lens() {
    if (!active || !target || bud.x<.02) return
    const s=clamp(bud.x,0,1.15)
    const p=clamp(press.x,-.12,1.15)
    const strength=clamp(press.x,0,1)
    return { x:x.x, y:y.x, unit:height.x/80*s,
      hx:width.x/2*(1+.12*p)*s, hy:height.x/2*(1+.35*p)*s,
      strength, traveling:travel, apart, leaving, growth:s,
      glow:glow.x>.004 ? glow.x*3.55 : 0, spread:clamp(spread.x,0,1) }
  }
  return { start, move, release, stop, sync, step, lens,
    get active(){return active}, get apart(){return apart} }
}

export function tabHit(boxes:TabBox[], point:number, vertical:boolean) {
  const axis=(box:TabBox)=>vertical?box.y:box.x
  let index=0
  for(let i=1;i<boxes.length;i++){
    if (Math.abs(axis(boxes[i])-point)<Math.abs(axis(boxes[index])-point)) index=i
  }
  const along=clamp(point,axis(boxes[0]),axis(boxes[boxes.length-1]))
  const box=boxes[index]
  return {index,box:{ ...box,x:vertical?box.x:along,y:vertical?along:box.y }}
}
