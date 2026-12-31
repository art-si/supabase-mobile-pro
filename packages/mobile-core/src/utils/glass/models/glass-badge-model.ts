// GlassBadge at eb79ea7, Copyright (c) 2026 Bilal Abdullah Gürşen.
// MIT, see vendor/liquid-glass/LICENSE. Shared by the web and native painters.
// Decorations are expressed in badge-local CSS pixels. Only explicitly
// supplied solid shapes are used, never a capture of the parent view.
export type BadgeBackdrop = {
  color:string
  rects?:{x:number; y:number; width:number; height:number; radius?:number; color:string}[]
}

export function badgeMotion() {
  let phase = 0, rate = 1
  return {
    get phase() { return phase },
    advance(dt:number, speed:number, hovered:boolean) {
      rate += ((hovered ? 3.5 : 1) - rate) * Math.min(1, dt * 1.6)
      phase = (phase + dt * speed * rate) % 1
    },
  }
}

// Paint only the badge's own label beneath the lens. The caller owns
// the typeface, origin, backing scale, backdrop and refraction pass.
export function badgeInk(ctx:CanvasRenderingContext2D, label:string, ink:string, dot:string,
  width:number, height:number, phase:number, still:boolean) {
  ctx.textBaseline = 'middle'
  const mid = height / 2 + .5
  if (still) {
    ctx.textAlign = 'center'
    ctx.fillStyle = ink
    ctx.fillText(label, width / 2, mid)
    return
  }
  ctx.textAlign = 'left'
  const period = ctx.measureText(label).width + 12
  if (!Number.isFinite(period) || period <= 0) return
  for (let x = -phase * period - period; x < width + period; x += period) {
    ctx.fillStyle = ink
    ctx.fillText(label, x + 6, mid)
    ctx.fillStyle = dot
    ctx.fillRect(x - 2, height / 2 - 1.5, 4, 4)
  }
}
