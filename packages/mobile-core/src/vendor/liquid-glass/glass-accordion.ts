/*! MIT License

Copyright (c) 2026 Bilal Abdullah Gürşen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
// From glass-accordion.tsx at eb79ea7. Vue owns the entry list and state.
// Keep DOM animation independent of the controller and of Vue's scheduler.
import { getGlassEngine } from './engine'

const MORPH = { seconds: 0.45, closeSeconds: 0.45, ease: [0.645, 0.045, 0.355, 1] as const }
/**
 * The quick tempo (`tempo="quick"`, GlassTempo in engine.ts): Emil Kowalski's budget for UI, under
 * 300 ms and closing faster than opening. The card grows in 300 ms and shrinks in 250; the
 * content arrives over 200 ms, 100 ms in, and leaves in 120; the label comes back over 150 ms
 * once the card is 150 ms into shrinking (LABEL_QUICK, CONTENT_QUICK).
 */
const MORPH_QUICK = { seconds: 0.3, closeSeconds: 0.25 }

/**
 * The tiles' motion, measured on Skiper UI's "Bouncy accordion" (skiper-ui.com/v1/skiper103) from a
 * 16 ms recording of its DOM. The height is a spring of stiffness 300 and damping 20 on a mass
 * of 1 (zeta 0.58): it goes 11% past its size about 240 ms in and has settled by 650 ms, and
 * closing it sinks as far under nothing and comes back. Without the bounce the same spring is
 * critically damped (2√300 ≈ 35). The space around the open tile and the corners run on the
 * same spring.
 */
const STIFFNESS = 300
const DAMPING = { bounce: 20, flat: 35 }
/** How far the open tile steps away from its neighbours, and how round a tile's free corners are (px). Both are in TILE too. */
const GAP = 10
const CORNER = 18
const TILES = '[data-glass-accordion-item]'
const PILLS = '[data-glass-accordion-item],[data-glass-accordion-control]'
type Entry = { value: string; disabled: boolean }
const px = (value: number) => `${value.toFixed(2)}px`

/**
 * Runs a motion a frame at a time until it rests (`advance` says whether it still moves), on
 * the engine's own frame, before it draws: the glass is then drawn with the size its host has
 * on that same frame. On a loop of its own the motion ran after the glass had drawn, and the
 * glass showed the host of the frame before. Without the engine (no WebGL2: plain panels) it
 * does run on frames of its own.
 */
function onFrames(advance: (dt: number) => boolean) {
  let running = false
  let release: (() => void) | null = null
  let frame = 0
  let last = 0
  const tick = (now: number) => {
    const dt = Math.min(0.064, Math.max(0, (now - last) / 1000))
    last = now
    running = advance(dt)
    frame = running ? requestAnimationFrame(tick) : 0
  }
  return {
    run() {
      if (running) return
      running = true
      const engine = getGlassEngine()
      if (engine) release = engine.drive((dt) => (running = advance(dt)))
      else {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    },
    stop() {
      release?.()
      cancelAnimationFrame(frame)
    },
  }
}

/**
 * The glass follows its host: its size, its corners, and where it now is on the page. Only a
 * host that changed is told, one whose own motion moved it (`own`) or that another pushed
 * along: glass told to measure draws again, and a host that lies still has nothing to draw.
 * Called once every host is written, so the page is laid out once for all of them.
 */
function follow(hosts: HTMLElement[], own: Set<HTMLElement>, placed: WeakMap<HTMLElement, string>) {
  for (const host of hosts) {
    const box = host.getBoundingClientRect()
    const at = `${box.left.toFixed(2)}|${box.top.toFixed(2)}|${box.width.toFixed(2)}|${box.height.toFixed(2)}`
    if (!own.has(host) && at === placed.get(host)) continue
    placed.set(host, at)
    host.dispatchEvent(new Event('glass-measure'))
  }
}

// ── The pills ──

/** A CSS `cubic-bezier(x1, y1, x2, y2)`: how far along (0–1) it is at a share of its time (0–1). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  const slope = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t)
      if (Math.abs(d) < 1e-6) break
      t = Math.min(1, Math.max(0, t - (at(x1, x2, t) - x) / d))
    }
    return at(y1, y2, t)
  }
}

const EASE = bezier(...MORPH.ease)

/** One side of a pill on its way from one size to another: where it is (`x`), `t` seconds into `d`. `k`: how much shorter than MORPH this way is (see `head`). */
type Tween = { from: number; to: number; x: number; t: number; d: number; k: number }
type Pill = {
  open: boolean
  width: Tween
  height: Tween
  /** On its way: its size is written on it. At rest it is as large as what it shows (see PILL). */
  moving: boolean
}

const tween = (): Tween => ({ from: 0, to: 0, x: 0, t: 0, d: 0, k: 1 })

/**
 * Heads a side for a new size, from where it is. Turned back before it arrived, the way back
 * takes as much less time as the way it had come was short of the whole: what a CSS transition
 * does when it is reversed, so a pill pressed again half way does not crawl back.
 */
function head(side: Tween, from: number, to: number, time: { seconds: number; closeSeconds: number }) {
  const back = side.t < side.d && Math.abs(to - side.from) < 0.5
  const come = side.d > 0 ? EASE(Math.min(1, side.t / side.d)) : 1
  side.k = back ? Math.min(1, Math.max(0, come * side.k + (1 - side.k))) : 1
  side.from = side.x = from
  side.to = to
  side.t = 0
  side.d = (to >= from ? time.seconds : time.closeSeconds) * side.k
}

/** `dt` seconds on. Returns whether the side still moves. */
function walk(side: Tween, dt: number) {
  side.t += dt
  if (side.t >= side.d) {
    side.x = side.to
    return false
  }
  side.x = side.from + (side.to - side.from) * EASE(side.t / side.d)
  return true
}

/**
 * Drives the pills of one accordion: reads which are open from the DOM whenever that changes,
 * heads each pill that changed for its new size, and writes width and height every frame until
 * it is there. Focus follows the card. `report` is told the items, in order, when they change.
 * Returns the cleanup.
 */
function bindPills(root: HTMLElement, report: (entries: Entry[]) => void, quick: () => boolean) {
  const pills = new WeakMap<HTMLElement, Pill>()
  const placed = new WeakMap<HTMLElement, string>()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reported = ''

  /** This accordion's own: not those of an accordion inside one of its cards. */
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => el.closest('[data-glass-accordion]') === root)
  const part = (host: HTMLElement, name: string) => host.querySelector<HTMLElement>(`:scope > [data-glass-accordion-clip] > [data-glass-accordion-${name}]`)

  /** A pill on its way has its size written on it; at rest it gives its size back to CSS. */
  const write = (host: HTMLElement, pill: Pill) => {
    host.style.width = pill.moving ? px(pill.width.x) : ''
    host.style.height = pill.moving ? px(pill.height.x) : ''
  }

  const frames = onFrames((dt) => {
    const hosts = all(PILLS)
    const own = new Set<HTMLElement>()
    let moving = false
    for (const host of hosts) {
      const pill = pills.get(host)
      if (!pill?.moving) continue
      // (Both sides are stepped: `||` alone would leave the height where it is.)
      const wide = walk(pill.width, dt)
      const tall = walk(pill.height, dt)
      pill.moving = wide || tall
      write(host, pill)
      own.add(host)
      moving ||= pill.moving
    }
    follow(hosts, own, placed)
    return moving
  })

  /** Heads every pill that opened or closed for its new size. `still`: go there at once. */
  const aim = (still: boolean) => {
    const hosts = all(TILES)
    const entries = hosts.map((host) => ({ value: host.getAttribute('data-glass-accordion-item') ?? '', disabled: host.hasAttribute('data-disabled') })).filter((entry) => entry.value)
    const key = JSON.stringify(entries)
    if (key !== reported) {
      reported = key
      report(entries)
    }
    const own = new Set<HTMLElement>()
    let opened: HTMLElement | null = null
    let closed: HTMLElement | null = null
    let moving = false
    for (const host of hosts) {
      const open = host.hasAttribute('data-open')
      const pill = pills.get(host)
      if (!pill) {
        // A pill met for the first time is where it rests: nothing plays as the page loads.
        pills.set(host, { open, width: tween(), height: tween(), moving: false })
        continue
      }
      if (open === pill.open) continue
      pill.open = open
      if (open) opened = host
      else closed = host
      // A pill that opens is lit softly as it grows (the engine's rule, above GLOW).
      if (open) lightGlass(host)
      // From what it showed to what it shows now: its label, or its content.
      const heading = part(host, 'heading')
      const card = part(host, 'panel')
      const leaving = open ? heading : card
      const arriving = open ? card : heading
      const grows = !!arriving && !still && !reduced.matches
      if (arriving && grows) {
        // (A pill caught half way turns where it is.)
        const was = leaving ?? arriving
        const from = pill.moving ? { width: pill.width.x, height: pill.height.x } : { width: was.offsetWidth, height: was.offsetHeight }
        const time = quick() ? MORPH_QUICK : MORPH
        head(pill.width, from.width, arriving.offsetWidth, time)
        head(pill.height, from.height, arriving.offsetHeight, time)
      }
      pill.moving = grows
      // Before the next paint: an opening pill starts from the size it has, not from its card's.
      write(host, pill)
      own.add(host)
      moving ||= pill.moving
    }
    follow(all(PILLS), own, placed)
    if (moving) frames.run()
    // Focus follows the card: into the one a pill has just opened, and back to the pill when
    // its card closes and no other opens (Escape, the close button). The up and down buttons
    // keep it, so pressing one again keeps stepping.
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !root.contains(active)) return
    const onLabel = !!active.closest('[data-glass-accordion-heading]')
    if (opened && onLabel) part(opened, 'panel')?.focus({ preventScroll: true })
    else if (closed && !onLabel && !hosts.some((host) => host.hasAttribute('data-open'))) part(closed, 'heading')?.querySelector<HTMLElement>('button,[role=button]')?.focus({ preventScroll: true })
  }

  aim(true)
  // What is open is written on the items (`data-open`); a card's content comes into the page as it opens.
  const marked = (node: Node) => node instanceof HTMLElement && (node.matches('[data-glass-accordion-item],[data-glass-accordion-panel]') || !!node.querySelector(TILES))
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some(marked))) aim(false)
  })
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-open', 'data-disabled'] })
  return () => {
    observer.disconnect()
    frames.stop()
  }
}

// ── The tiles ──

type Spring = { x: number; v: number; to: number }
type Tile = {
  /** The panel's height in px: under 0 it is the space the tile gives up below. */
  height: Spring
  /** Open and settled: the height is the content's own (`auto`). */
  settled: boolean
  /** Whether it was open when it was last aimed: a tile that has just opened is lit once. */
  open: boolean
  marginTop: Spring
  marginBottom: Spring
  top: Spring
  bottom: Spring
}

const spring = (x: number): Spring => ({ x, v: 0, to: x })

/** One step of a spring on a mass of 1, in slices of a quarter of a millisecond at most (coarser ones lose some of the bounce). Returns whether it still moves. */
function step(s: Spring, stiffness: number, damping: number, dt: number) {
  if (s.x === s.to && s.v === 0) return false
  const slices = Math.max(1, Math.ceil(dt / 0.00025))
  const h = dt / slices
  for (let i = 0; i < slices; i++) {
    s.v += (-stiffness * (s.x - s.to) - damping * s.v) * h
    s.x += s.v * h
  }
  if (Math.abs(s.x - s.to) < 0.05 && Math.abs(s.v) < 0.5) {
    s.x = s.to
    s.v = 0
    return false
  }
  return true
}

/**
 * Drives the tiles of one accordion: reads which are open from the DOM whenever that changes,
 * aims each tile's springs at its new rest, and writes height, space and corners every frame
 * until they rest. Returns the cleanup.
 */
function bindTiles(root: HTMLElement, feel: () => { k: number; c: number }) {
  const tiles = new WeakMap<HTMLElement, Tile>()
  const placed = new WeakMap<HTMLElement, string>()
  // Pro adaptation: live or editable slots can be hundreds of pixels tall,
  // and can change once data arrives. The stock text-only example is untouched.
  const rich = root.hasAttribute('data-glass-accordion-rich')
  const deadlines = new WeakMap<HTMLElement, number>()
  const panelBodies = new Set<Element>()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const hostsOf = () => ([...root.children] as HTMLElement[]).filter((el) => el.hasAttribute('data-glass-accordion-item'))
  const panelOf = (host: HTMLElement) => ([...host.children] as HTMLElement[]).find((el) => el.hasAttribute('data-glass-accordion-panel'))

  /** Writes a tile as its springs have it. A tile at rest gives its space and corners back to CSS. */
  const write = (host: HTMLElement, tile: Tile) => {
    const style = host.style
    const edges = tile.marginTop.x !== tile.marginTop.to || tile.marginBottom.x !== tile.marginBottom.to || tile.top.x !== tile.top.to || tile.bottom.x !== tile.bottom.to
    if (edges) {
      const top = px(Math.max(0, tile.top.x))
      const bottom = px(Math.max(0, tile.bottom.x))
      style.marginTop = px(tile.marginTop.x)
      style.marginBottom = px(tile.marginBottom.x)
      style.borderTopLeftRadius = style.borderTopRightRadius = top
      style.borderBottomLeftRadius = style.borderBottomRightRadius = bottom
    } else {
      style.marginTop = style.marginBottom = style.borderTopLeftRadius = style.borderTopRightRadius = style.borderBottomLeftRadius = style.borderBottomRightRadius = ''
    }
    const panel = panelOf(host)
    if (panel) {
      // A height cannot go under nothing: what is left over pulls the tile's own end up instead.
      panel.style.height = tile.settled ? '' : px(Math.max(0, tile.height.x))
      panel.style.marginBottom = tile.settled || tile.height.x >= 0 ? '' : px(tile.height.x)
    }
  }

  /** One frame of the springs, `dt` seconds on: every tile is stepped and written, and its glass told. Returns whether any still moves. */
  const frames = onFrames((dt) => {
    const { k, c } = feel()
    const hosts = hostsOf()
    const own = new Set<HTMLElement>()
    let moving = false
    for (const host of hosts) {
      const tile = tiles.get(host)
      if (!tile) continue
      const springs = [tile.height, tile.marginTop, tile.marginBottom, tile.top, tile.bottom]
      const was = springs.map((s) => s.x)
      const deadline = deadlines.get(host)
      const expired = deadline !== undefined && performance.now() >= deadline
      if (expired) {
        for (const s of springs) { s.x = s.to; s.v = 0 }
        deadlines.delete(host)
      }
      const height = !expired && step(tile.height, k, c, dt)
      const edges = !expired && [tile.marginTop, tile.marginBottom, tile.top, tile.bottom].map((s) => step(s, k, c, dt)).some(Boolean)
      // Open and at rest: the content keeps its own height from here (it may wrap, or grow).
      const settles = !height && tile.height.to > 0 && !tile.settled
      if (settles) tile.settled = true
      write(host, tile)
      // (A spring that came to rest on this frame no longer moves, and still changed its tile.)
      if (settles || springs.some((s, i) => s.x !== was[i])) own.add(host)
      moving ||= height || edges
    }
    follow(hosts, own, placed)
    return moving
  })

  /** Aims every tile at its rest for what is open now. `still`: go there at once. */
  const aim = (still: boolean) => {
    const hosts = hostsOf()
    const open = hosts.map((host) => host.hasAttribute('data-open'))
    const own = new Set<HTMLElement>()
    let moving = false
    hosts.forEach((host, i) => {
      const above = i > 0 && open[i - 1]
      const below = i < hosts.length - 1 && open[i + 1]
      const rest = {
        marginTop: open[i] ? GAP : i === 0 || above ? 0 : -1,
        marginBottom: open[i] ? GAP : 0,
        top: open[i] || i === 0 || above ? CORNER : 0,
        bottom: open[i] || i === hosts.length - 1 || below ? CORNER : 0,
      }
      const panel = panelOf(host)
      let tile = tiles.get(host)
      if (!tile) {
        // A tile met for the first time is where it rests: nothing plays as the page loads.
        tile = { height: spring(0), settled: open[i], open: open[i], marginTop: spring(rest.marginTop), marginBottom: spring(rest.marginBottom), top: spring(rest.top), bottom: spring(rest.bottom) }
        tiles.set(host, tile)
        write(host, tile) // Vue retains collapsed panels for measurement.
        return
      }
      // A tile that opens is lit softly as it parts from the others (the engine's rule, above GLOW).
      if (open[i] && !tile.open && !still && !reduced.matches) lightGlass(host)
      if (rich && !still && !reduced.matches && tile.open !== open[i]) deadlines.set(host, performance.now() + 700)
      tile.open = open[i]
      tile.marginTop.to = rest.marginTop
      tile.marginBottom.to = rest.marginBottom
      tile.top.to = rest.top
      tile.bottom.to = rest.bottom
      if (open[i]) {
        // Up to the content's height, from wherever the panel is. (An open tile at rest keeps its own.)
        if (!tile.settled) tile.height.to = (panel?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0
      } else {
        // A tile at rest comes down from the height it has; one caught half way turns where it is.
        if (tile.settled) {
          tile.height.x = panel?.offsetHeight ?? 0
          tile.height.v = 0
          tile.settled = false
        }
        tile.height.to = 0
      }
      const springs = [tile.height, tile.marginTop, tile.marginBottom, tile.top, tile.bottom]
      const jumps = still || reduced.matches
      if (jumps) {
        for (const s of springs) {
          s.x = s.to
          s.v = 0
        }
        if (open[i]) tile.settled = true
      }
      const turned = springs.some((s) => s.x !== s.to || s.v !== 0)
      // Before the next paint: an opening panel starts from the height it has, not from its own.
      write(host, tile)
      if (turned || jumps) own.add(host)
      moving ||= turned
    })
    follow(hosts, own, placed)
    if (moving) frames.run()
  }

  const contentSize = rich && typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
    if (entries.some(({target}) => {
      const host = target.closest<HTMLElement>('[data-glass-accordion-item]')
      if (!host) return false
      const tile = tiles.get(host)
      return tile?.open && !tile.settled && (target as HTMLElement).offsetHeight !== tile.height.to
    })) aim(false)
  }) : null
  function followRichBodies() {
    if (!contentSize) return
    const current = new Set(hostsOf().flatMap(host => {
      const child = panelOf(host)?.firstElementChild
      return child ? [child] : []
    }))
    for (const body of panelBodies) if (!current.has(body)) { contentSize.unobserve(body); panelBodies.delete(body) }
    for (const body of current) if (!panelBodies.has(body)) { contentSize.observe(body); panelBodies.add(body) }
  }
  aim(true)
  followRichBodies()
  // What is open is written on the items (`data-open`); a panel comes into the page as it opens.
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof HTMLElement && (node.hasAttribute('data-glass-accordion-item') || node.hasAttribute('data-glass-accordion-panel'))))) {
      aim(false)
      followRichBodies()
    }
  })
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-open'] })
  return () => {
    observer.disconnect()
    contentSize?.disconnect()
    frames.stop()
  }
}

function lightGlass(host: HTMLElement) {
  // React mounts a closed tile at natural height before measuring the glow.
  // Vue keeps the answer mounted. Release only its resting 0px constraint
  // for this synchronous measurement, preserving a reversal in flight.
  const panel = host.querySelector<HTMLElement>(':scope > [data-glass-accordion-panel]')
  const collapsed = panel?.style.height === '0px' && !panel.style.marginBottom
  if (collapsed) panel.style.height = ''
  host.dispatchEvent(new Event('glass-accordion-light'))
  if (collapsed) panel.style.height = '0px'
}

export function bindAccordion(root: HTMLElement, tiles: boolean) {
  const release = tiles
    ? bindTiles(root, () => ({ k:STIFFNESS, c:DAMPING.bounce }))
    : bindPills(root, () => {}, () => false)
  root.dataset.glassFoldBound = ''
  return () => {
    delete root.dataset.glassFoldBound
    release()
    root.querySelectorAll<HTMLElement>(TILES).forEach(host => {
      for (const key of ['width','height','margin-top','margin-bottom','border-top-left-radius',
        'border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius']) host.style.removeProperty(key)
      const panel = host.querySelector<HTMLElement>('[data-glass-accordion-panel]')
      panel?.style.removeProperty('height')
      panel?.style.removeProperty('margin-bottom')
    })
  }
}
