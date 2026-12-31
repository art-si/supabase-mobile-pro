import type { BadgeBackdrop } from './glass-badge-model'

// The calendar is a container query, while the two widget sizes follow the
// viewport's sm breakpoint. These can differ inside a tablet workspace.
export function artworkLayout(available:number, viewport:number) {
  const large = viewport >= 640
  const wallpaper = Math.min(672,available)
  const grid = Math.min(large ? 372 : 316, Math.max(0,wallpaper - (large ? 40 : 24)))
  const gap = large ? 20 : 12
  const square = Math.max(0,(grid - gap)/2)
  const product = Math.min(320,available)
  const ticket = Math.min(384,available)
  const palette = Math.min(448,available)
  return {
    calendar:available >= 452, large, wallpaper, grid, square, gap,
    padding:large ? 16 : 12, ring:large ? 72 : 48, cover:large ? 104 : 72,
    recordPadding:large ? 20 : 14, recordHeight:large ? 144 : 128,
    wallpaperHeight:square + gap + (large ? 144+128 : 128+80),
    product, ticket, palette, columns:available >= 416 ? 3 : available >= 264 ? 2 : 1,
    storeLeft:viewport < 360 ? 16 : 32,
  }
}

// Only the decoration below a badge is supplied to its canvas. The corner
// of a rounded cover, for instance, reveals part of the stage around it.
export function cornerBackdrop(scene:string, color:string, width:number, height:number,
  radius:number, right:number, top:number):BadgeBackdrop {
  return {color:scene,rects:[{color, x:64-right-width, y:top, width, height, radius}]}
}

export const ticketBands = ['#0a84ff','#ff375f','#ffd60a','#30d158']
export function ticketBackdrop(width:number):BadgeBackdrop {
  const band = width/ticketBands.length
  // A 96px badge sits 20px from the ticket's top and left edges.
  return {color:ticketBands[0],rects:ticketBands.slice(1).map((color,i)=>({
    x:(i+1)*band-20,y:-20,width:band,height:230,color,
  }))}
}
