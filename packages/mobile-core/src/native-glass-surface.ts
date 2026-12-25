import { glassBevel, glassBrand, glassField, glassSearch, paintCardLight } from './glass-surface'
import type { CardLightConcentration } from './glass-surface'
import { pressGradient } from './glass-press-gradient'
import type { PressLight } from './glass-button-motion'

type Surface = { action?: boolean; tinted?: boolean; area?: boolean; search?: boolean; card?: boolean; cardLight?: CardLightConcentration }

// The shader uses a Gaussian flash and a shorter, linear pointer light.
// Resolve them against the control's own pigment. Native Canvas does not
// sample the screen behind the view, and the label stays above both lights.
export function paintPressLight(ctx: CanvasRenderingContext2D, width: number, height: number,
  press: PressLight, dark: boolean, tinted: boolean, accent: string) {
  if (!press.amount && !press.shine) return
  const { radius, stops } = pressGradient(width, height, press, dark, tinted, accent)
  const gradient = ctx.createRadialGradient(press.x, press.y, 0, press.x, press.y, radius)
  stops.forEach((color, index) => gradient.addColorStop(index / (stops.length - 1), color))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
}

// Draw the static light in logical pixels, beneath the live native text.
// Do not read the page or allocate a full-frame pixel buffer during a press.
export function paintNativeSurface(ctx: CanvasRenderingContext2D, width: number, height: number,
  surface: Surface, dark: boolean, accent: string, press?: PressLight) {
  const w = ctx.canvas.width, h = ctx.canvas.height
  if (!(w > 0 && h > 0 && width > 4 && height > 4)) return false
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  try {
    ctx.scale(w / width, h / height)
    if (surface.card) {
      if (!/^#[0-9a-f]{6}$/i.test(accent)) return false
      // H5 paints 16px above its card, then composites it through frost.
      ctx.translate(0, -16)
      paintCardLight(ctx, width, height, 0, accent, dark, .10, surface.cardLight)
      return true
    }
    const tune = surface.tinted ? glassBrand : surface.search ? glassSearch : glassField
    const radius = Math.min(width / 2, height / 2, surface.area ? 20 : Infinity)
    const bevel = Math.min(radius, (glassBevel + (62 - glassBevel) * (press?.lift ?? 0)) * (surface.area ? 48 : height) / 120)
    // Direct canvas compositing lacks the web lens blur on pale controls.
    const contrast = (dark ? .42 : surface.tinted ? 1 : surface.action ? .9 : .55) * (surface.area ? .45 : 1)
    // The surface clips the lighting to its own radius. Fill the recess
    // continuously so a native stroke never leaves a second outline.
    const band = bevel / height
    // White reflections stand out much more against a dark, clear
    // control. Keep the recess, but do not add a luminous lower border.
    const tint = surface.tinted ? .32 : dark ? .14 : 1
    const alpha = (amount: number) => (contrast * amount).toFixed(3)
    const light = ctx.createLinearGradient(0, 0, 0, height)
    light.addColorStop(0, 'rgba(42,41,68,' + alpha(tune.inner * .23) + ')')
    light.addColorStop(band * .08, 'rgba(38,36,66,' + alpha(tune.inner * .39) + ')')
    light.addColorStop(band * .27, 'rgba(56,55,85,' + alpha(tune.inner * .19) + ')')
    light.addColorStop(band, 'rgba(65,68,92,' + alpha(tune.inner * .055) + ')')
    light.addColorStop(1 - band, 'rgba(255,255,255,0.000)')
    light.addColorStop(1 - band * .24, 'rgba(255,255,255,' + alpha(tune.reflection * tint * .32) + ')')
    light.addColorStop(1, 'rgba(255,255,255,' + alpha(tune.rim * tint * .88) + ')')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, width, height)
    // Curve the light round the two short ends. Leave the label untouched.
    if (!surface.area) {
      // Fade to zero before the edge of each fill rectangle. Cutting a
      // radial gradient at the cap centre leaves a visible vertical seam.
      const span = Math.min(radius * 1.35, width / 2)
      const y = height / 2
      for (const left of [true, false]) {
        const x = left ? 0 : width
        const end = ctx.createRadialGradient(x, y, 0, x, y, span)
        // Dark picker caps catch a narrow reflection on both sides. There
        // is no stroke across the bottom edge or around the label.
        if (dark && !surface.tinted && !surface.search && !press) {
          end.addColorStop(0, 'rgba(255,255,255,0.22)')
          end.addColorStop(.10, 'rgba(255,255,255,0.09)')
          end.addColorStop(.42, 'rgba(255,255,255,0.000)')
          ctx.fillStyle = end
          ctx.fillRect(left ? 0 : x - span, 0, span, height)
          continue
        }
        const rgb = left ? 'rgba(44,43,75,' : 'rgba(255,255,255,'
        const glow = left ? tune.inner * .44 : tune.reflection * tint * .72
        end.addColorStop(0, rgb + alpha(glow) + ')')
        end.addColorStop(.25, rgb + alpha(glow * .6) + ')')
        end.addColorStop(.62, rgb + alpha(glow * .11) + ')')
        end.addColorStop(1, rgb + '0.000)')
        ctx.fillStyle = end
        ctx.fillRect(left ? 0 : x - span, 0, span, height)
      }
    }
    if (press) paintPressLight(ctx, width, height, press, dark, !!surface.tinted, accent)
    return true
  } finally { ctx.restore() }
}
