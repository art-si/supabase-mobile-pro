// #ifdef H5
// The field follows the same capsule distance and rim profile as Android AGSL.
// Build only on resize, then move the filtered element with the lens.
export function mountGlassFilter(bar: HTMLElement, id: string, width: number, height: number, strength = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const data = ctx.createImageData(canvas.width, canvas.height)
  const r = canvas.height / 2
  const half = canvas.width / 2
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
    return t*t*(3 - 2*t)
  }
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const qx = x + .5 - half, qy = y + .5 - r
      const dx = qx - Math.max(r - half, Math.min(half - r, qx))
      const t = Math.hypot(dx, qy) / r
      const edge = smooth(.54, .91, t) * (1 - smooth(.91, 1, t))
      const magnify = .045 * (1 - smooth(.45, 1, t))
      const i = 4 * (y * canvas.width + x)
      data.data[i] = 128 - (dx * .16 * edge + qx * magnify) * 255 / r
      data.data[i+1] = 128 - (qy * .16 * edge + qy * magnify) * 255 / r
      data.data[i+3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'fixed'
  const filter = document.createElementNS(ns, 'filter')
  filter.id = id
  filter.setAttribute('color-interpolation-filters', 'sRGB')
  filter.setAttribute('x', '-20%')
  filter.setAttribute('y', '-50%')
  filter.setAttribute('width', '140%')
  filter.setAttribute('height', '200%')
  const neutral = document.createElementNS(ns, 'feFlood')
  neutral.setAttribute('flood-color', '#808000')
  neutral.setAttribute('result', 'flat')
  const map = document.createElementNS(ns, 'feImage')
  map.setAttribute('href', canvas.toDataURL())
  map.setAttribute('preserveAspectRatio', 'none')
  map.setAttribute('result', 'lens')
  const composite = document.createElementNS(ns, 'feComposite')
  composite.setAttribute('in', 'lens')
  composite.setAttribute('in2', 'flat')
  composite.setAttribute('operator', 'over')
  composite.setAttribute('result', 'field')
  const warp = document.createElementNS(ns, 'feDisplacementMap')
  warp.setAttribute('in', 'SourceGraphic')
  warp.setAttribute('in2', 'field')
  warp.setAttribute('xChannelSelector', 'R')
  warp.setAttribute('yChannelSelector', 'G')
  warp.setAttribute('scale', String(r * strength))
  filter.append(neutral, map, composite, warp)
  svg.append(filter)
  document.body.append(svg)
  let attached = false
  return {
    move(x: number, sx: number, sy: number, active: boolean) {
      if (active !== attached) {
        bar.style.filter = active ? 'url(#' + id + ')' : ''
        attached = active
      }
      if (!active) return
      map.setAttribute('x', String(5 + x + width * (1 - sx) / 2))
      map.setAttribute('y', String(5 + height * (1 - sy) / 2))
      map.setAttribute('width', String(width * sx))
      map.setAttribute('height', String(height * sy))
    },
    remove() { bar.style.removeProperty('filter'); svg.remove() }
  }
}
// #endif
