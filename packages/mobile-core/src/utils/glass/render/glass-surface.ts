// Shared GlassLens lighting. The WebGL path also has access to the scene
// texture. Native controls draw only their own bevel and theme light.
export const glassField = { inner: .35, reflection: .45, caustic: .55, rim: .9, mirror: .45, frostEdge: 1.1 }
export const glassSearch = { inner: .25, reflection: .25, caustic: .25, rim: .75, mirror: .25, saturation: 2 }
export const glassBrand = { inner: .48, reflection: .8, rim: .95 }
export const glassBevel = 120 * .42
export type CardLightConcentration = 'focused-corner'

// Harmony Canvas interpolates RGB before alpha. Fading to transparent black
// therefore draws a grey band over light surfaces. Preserve the source RGB.
export function clearPigment(hex: string) {
  const unit = hex.length <= 5 ? 1 : 2
  const channel = (i: number) => parseInt(hex.slice(1 + i * unit, 1 + (i + 1) * unit), 16) * (unit === 1 ? 17 : 1)
  return 'rgba(' + channel(0) + ',' + channel(1) + ',' + channel(2) + ',0.000)'
}

// The card's own origin is (0,0). H5 adds the sampling margins below.
// Android can use the same two gradients in a Drawable without a GL surface
// and a render thread for every row in the list.
export function cardLightFrame(width: number, height: number, dark: boolean, transmission: number, concentration?: CardLightConcentration) {
  if (concentration === 'focused-corner') {
    return {
      x: width * .91, y: Math.min(width * .06, height * .11, 24),
      radius: Math.min(122, width * (dark ? .24 : .27)), squash: .62,
      stop: .16, alpha: transmission * (dark ? .19 : .82),
      edgeX: 0, edgeY: 0, edgeRadius: 0, edgeStop: 0, edgeAlpha: 0
    }
  }
  const radius = Math.min(180, width * .52)
  return {
    x: width * .93, y: Math.min(height * .22, 40), radius, squash: 1,
    stop: 0, alpha: transmission * (dark ? .26 : .52),
    edgeX: width * .88, edgeY: -radius * .41, edgeRadius: radius * .73,
    edgeStop: .73, edgeAlpha: transmission * (dark ? .13 : .32)
  }
}

// A plain page has no colourful backdrop like the example's weather scene.
// Refract theme light behind the glass without reading labels, fields or photos.
// This is a static background, never a per-frame page capture.
export function paintCardLight(ctx: CanvasRenderingContext2D, width: number, height: number, side: number, accent: string, dark: boolean, transmission = 1, concentration?: CardLightConcentration) {
  if (!accent) return
  const frame = cardLightFrame(width, height, dark, transmission, concentration)
  const x = side + frame.x, y = 16 + frame.y
  const { squash, radius } = frame
  if (concentration === 'focused-corner') {
    // One static ellipse for cards with their own corner volume. Keep its
    // colour out of the label area rather than layering a second panel wash.
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1, squash)
    const reflection = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
    reflection.addColorStop(0, accent)
    reflection.addColorStop(frame.stop, accent)
    reflection.addColorStop(1, clearPigment(accent))
    ctx.globalAlpha = frame.alpha
    ctx.fillStyle = reflection
    ctx.fillRect(-x, -y / squash, width + side * 2, (height + 64) / squash)
    ctx.restore()
    return
  }
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  const clear = transmission < 1 ? clearPigment(accent) : 'transparent'
  light.addColorStop(0, accent)
  light.addColorStop(1, clear)
  ctx.save()
  ctx.globalAlpha = frame.alpha
  ctx.fillStyle = light
  ctx.fillRect(0, 0, width + side * 2, height + 64)
  // Only the scene sampler blurs a hard arc. A directly composited card
  // needs a continuous falloff all the way to its corner.
  if (transmission < 1) {
    // Reproduce the blurred edge of the same arc after native compositing.
    // Only the upper corner receives this second reflection.
    const cx = side + frame.edgeX, cy = 16 + frame.edgeY
    const feather = ctx.createRadialGradient(cx, cy, 0, cx, cy, frame.edgeRadius)
    feather.addColorStop(0, accent)
    feather.addColorStop(frame.edgeStop, accent)
    feather.addColorStop(1, clear)
    ctx.globalAlpha = frame.edgeAlpha
    ctx.fillStyle = feather
    ctx.fillRect(0, 0, width + side * 2, height + 64)
    ctx.restore()
    return
  }
  // Give the lens an edge to bend on a plain background. Keep the
  // reflection behind the upper corner and out of the body of long forms.
  ctx.fillStyle = accent
  ctx.globalAlpha = transmission * (dark ? .16 : .32)
  ctx.beginPath()
  ctx.arc(side + frame.edgeX, 16 + frame.edgeY, radius * .63, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
