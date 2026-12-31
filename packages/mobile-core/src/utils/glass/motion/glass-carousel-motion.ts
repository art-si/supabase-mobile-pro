// GlassCarouselSlides glide, adapted from Bilal Abdullah Gürşen's glass-carousel.tsx.
// MIT, see vendor/liquid-glass/LICENSE. Coordinates below are CSS pixels on one axis.
// uni-swiper positions the slots. Only their faces and the sampled glass move by shift.
export function carouselGlide(omega:number) {
  let previous:number[] = []
  let last:number | undefined
  let aim = -1
  let shift = 0
  let velocity = 0
  let gap = 0
  let moving = false
  let commanded:number | undefined
  function spring(x:number, speed:number, seconds:number):[number,number] {
    const c = speed + omega*x
    const decay = Math.exp(-omega*seconds)
    return [(x+c*seconds)*decay,(speed-omega*c*seconds)*decay]
  }
  const settled = (distance:number,speed:number) => Math.abs(distance)<.05 && Math.abs(speed)<1
  function reset() {
    commanded = undefined
    previous = []
    aim = -1
    last = undefined
    moving = false
    shift = velocity = gap = 0
  }
  function frame(now:number, offsets:number[], target:number, held:boolean, dragged:boolean) {
    if (previous.length !== offsets.length || target < 0 || target >= offsets.length) reset()
    let dt = last === undefined ? 0 : Math.min(.1,Math.max(0,(now-last)/1000))
    const off = offsets[target] ?? 0
    let waitForScroll = false
    if (held) {
      // The finger owns the row. Keep the visible offset, including on interruption.
      velocity = 0
      moving = false
    } else {
      if (aim !== target && aim >= 0 && !dragged) {
        // A command can land between frames, just after the previous
        // spring came to rest. Evaluate its tail at the command time so
        // a stale frame cannot carry an extra tick into the new glide.
        if (moving && last !== undefined && commanded !== undefined) {
          const age = Math.max(0,commanded-last)/1000
          if (settled(...spring(gap,velocity,age))) {
            moving = false
            velocity = shift = 0
            dt = 0
          }
        }
        gap = (previous[target] ?? off) + shift
        if (!moving && commanded !== undefined) {
          // The upstream carousel wakes an idle glide on the first scroll
          // change. UI SDK uses its 340ms critically damped host spring.
          // If a click falls just before vsync the first move can round
          // to zero. Hold the face still until the host can show a pixel.
          const phase = 2*Math.PI*Math.max(0,now-commanded)/340
          const travel = Math.abs(gap)*(1-(1+phase)*Math.exp(-phase))
          waitForScroll = travel < .5
        }
        moving = true
      }
      if (dragged) moving = false
      // A page command springs the displayed gap to zero. After a drag, let
      // the swiper snap, returning only the leftover visual shift to zero.
      const x = moving ? gap : shift
      const [next,speed] = spring(x,velocity,dt)
      velocity = speed
      if (moving) gap = next
      shift = moving ? gap-off : next
      if (settled(next,velocity) && (!moving || Math.abs(off)<.75)) {
        moving = false
        shift = velocity = 0
      }
    }
    aim = target
    previous = offsets
    commanded = undefined
    last = !waitForScroll && (moving || held || shift || velocity) ? now : undefined
    return shift
  }
  return {frame,reset,command:(time:number) => { commanded = time },active:() => moving || shift !== 0 || velocity !== 0}
}
