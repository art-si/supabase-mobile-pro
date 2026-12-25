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
// From glass-carousel.tsx at eb79ea7. The host supplies the slide rectangles.
import { drawDom } from './dom-snapshot'

export const CAROUSEL = {
  /** A slide one whole step from the middle: its scale and its opacity. Further ones stay there. */
  scale: 0.9,
  dim: 0.5,
  /** A dot and the current one's bar: their width (px), and how long and on what curve one becomes the other (Chánh Đại's Apple Carousel). */
  dot: 8,
  bar: 24,
  /** The same where the controls are 32 px and not 48: under a carousel too narrow for the row at 48 px, and beside a vertical one shorter than `narrow` (px). */
  small: { dot: 6, bar: 18 },
  narrow: 420,
  /** A vertical carousel narrower than this (px) has the 32 px controls too: they stand on its two sides, and at 48 px would leave the column of slides too little of a phone's width. */
  slim: 340,
  /** How many frames ahead the glass on the ends draws the slides under a finger, whose scroll the browser shows before a frame of ours can. */
  lead: 1,
  morph: '400ms cubic-bezier(0.645, 0.045, 0.355, 1)',
  /** A press that moves less than this (px) is a tap: on a neighbour, it brings that slide to the middle. */
  slop: 6,
  /** The ends of the window, where the slides blur and fade: how wide each is, the blur at the very edge (px), and in how many layers it gets there. (`fade` on GlassCarouselSlides takes the first two in an object; tried out in /carousel-lab.) */
  edge: 'min(20cqw, 240px)',
  blur: 16,
  layers: 4,
  /**
   * The glass on the ends (`bend`), in shares of a slide's width. The law is that of HorizonX's
   * Glass Edge Slider; the numbers are ours, set in /carousel-lab on 2026-12-10 (theirs: push
   * 0.38, reach 0.132, swell 0.31, swellReach 0.157, bow 0.04, and no split): a long, soft push,
   * a little stronger along the middle line, a lighter swell over a longer way, and the colours parted a quarter wider than the push.
   * How far the edge pushes what is under it towards the middle (`push`) and over what length that
   * falls to 1/e (`reach`); how much taller a slide is at the very edge (`swell`) and that one's
   * length (`swellReach`); how much stronger the push is along the middle line than at the slides'
   * top and bottom (`bow`); and how deep the glass is, in reaches (`depth`): there the bend is
   * nothing. A window with less room beside its middle slide than
   * that gets a shallower glass of the same shape. `split` is ours: how far the glass parts the
   * colours, as a share of the push (red is pushed that much more, blue that much less; 0: not at
   * all). Tuned in /carousel-lab.
   */
  bend: { push: 2, reach: 2, swell: 0.095, swellReach: 0.89, bow: 0.31, depth: 3.15, split: 1.255 },
  /** How long the slides go on being read after the last time they were seen to move (ms): a spring's slow end falls within it. */
  watch: 240,
  /**
   * How softly the row comes to a slide it was sent to (a dot, a neighbour tapped, an arrow key,
   * the rotation): a critically damped spring of this many rad/s, which is the step of HorizonX's
   * Glass Edge Slider, read off its running preview on 2026-12-10 (the place it hands its shader,
   * frame by frame over three steps: 5.0 fits it to 0.0004 of a card). UI SDK's own spring to a
   * slide is 18.5 (a response of 0.34 s) and is not ours to set, so the row is only shown gliding: see GlassCarouselSlides.
   * A drag let go keeps UI SDK's spring.
   */
  glide: 5,
  /**
   * How the play button and the pill of dots arrive, the first time the carousel is seen: one
   * body, from `rise` px below, on `spring`; once that has `part` of its way left (0–1), the
   * button buds off the pill's end. That part is GlassSearch's, to the number: the
   * engine's BUD and SPRINGS.bud*, and how the icon comes with the droplet (`icon`: it begins
   * when the droplet is `from` of the way out and is all there at `to`, fading up, growing from
   * `scale` × its size and clearing out of `blur` px).
   */
  arrive: { rise: 40, spring: { omega: 10, zeta: 0.8 }, part: 0.15, icon: { from: 0.7, to: 0.99, scale: 0.4, blur: 7 } },
}

const BENT = 16
/** The share of the glass's depth, at its inner end, over which it fades into the slides themselves. */
const MEET = 0.4
/** Clear room around a slide's picture among the others (device px), so one never shows in its neighbour's blur. */
const GUTTER = 8
/**
 * The blur the glass draws, where the page's own is not there (a phone). A point is the weighted
 * mean of TAPS points around it, on a sunflower's spiral out to REACH times the blur's radius,
 * weighted as a Gaussian of that radius; each is read from the mip of the slides' pictures that
 * is as coarse as the points are apart (SPREAD of the radius), so nothing between two of them is
 * missed and no grain shows. STRENGTH brings what that gives to what the four layers of
 * backdrop-filter give at the same place.
 * Set aside for now (`on: false`, 2026-12-12: the look on a phone was not liked): the ends of a
 * phone only fade, as they did. All of it stays here to come back improved; `on: true` is the switch.
 */
const SOFT = { on: false, taps: 16, reach: 2, strength: 1.1 }
const SOFT_SPREAD = Math.sqrt(Math.PI / SOFT.taps) * SOFT.reach
const SOFT_TAPS = (() => {
  const all = Array.from({ length: SOFT.taps }, (_, k) => {
    const f = (k + 0.5) / SOFT.taps
    const turn = k * Math.PI * (3 - Math.sqrt(5))
    return { x: SOFT.reach * Math.sqrt(f) * Math.cos(turn), y: SOFT.reach * Math.sqrt(f) * Math.sin(turn), w: Math.exp((-SOFT.reach * SOFT.reach * f) / 2) }
  })
  const sum = all.reduce((a, t) => a + t.w, 0)
  return all.map((t) => `vec3(${t.x.toFixed(5)},${t.y.toFixed(5)},${(t.w / sum).toFixed(6)})`).join(',')
})()

const BEND_VERTEX = `#version 300 es
in vec2 p;
void main(){gl_Position=vec4(p,0.,1.);}`

// A point of the glass shows the page at another point: pushed towards the window's middle by an
// amount that falls off exponentially from the edge (so much at the edge itself that the picture
// turns over there), and nearer the middle line, so what is under the edge looks taller. Both are
// brought to exactly nothing at the glass's inner end (uDepth). Then: which slide is at that
// point, and its picture's colour there. In a vertical carousel (uTurn) the edges are the top and
// the bottom: the same sums with the two axes changed over, and changed back to look a slide up.
const BEND_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uOrigin,uWindow,uAtlas,uCell;
uniform float uRatio,uCanvas,uDepth,uMeet,uPush,uReach,uSwell,uSwellReach,uBow,uCols,uSplit,uTurn;
uniform int uCount;
uniform vec4 uBox[${BENT}];
uniform vec2 uLook[${BENT}];
uniform sampler2D uPictures;
out vec4 o;
float fall(float d,float l){float e=exp(-uDepth/l);return max(0.,(exp(-d/l)-e)/(1.-e));}
vec4 slide(vec2 s,vec2 gx,vec2 gy){
for(int i=0;i<${BENT};i++){
if(i>=uCount)break;
vec4 b=uBox[i];
vec2 l=(s-b.xy)/b.zw;
if(abs(l.x)<1.&&abs(l.y)<1.){
float n=uLook[i].y;
vec2 cell=vec2(mod(n,uCols),floor(n/uCols))*(uCell+${GUTTER * 2}.)+${GUTTER}.;
vec2 k=uCell/(2.*b.zw)/uAtlas;
return textureGrad(uPictures,(cell+(l*.5+.5)*uCell)/uAtlas,gx*k,gy*k)*uLook[i].x;}}
return vec4(0.);}
vec2 turn(vec2 a){return uTurn>.5?a.yx:a;}
void main(){
vec2 at=turn(uOrigin+vec2(gl_FragCoord.x,uCanvas-gl_FragCoord.y)/uRatio);
float left=at.x,right=uWindow.x-at.x,mid=uWindow.y*.5;
float yn=clamp((at.y-mid)/(mid*1.3),-1.,1.);
float push=uPush*(1.+uBow*(1.-yn*yn))*(fall(left,uReach)-fall(right,uReach));
float swell=1.+uSwell*(fall(left,uSwellReach)+fall(right,uSwellReach));
vec2 s=turn(vec2(at.x+push,mid+(at.y-mid)/swell));
vec2 gx=dFdx(s),gy=dFdy(s);
vec4 c=slide(s,gx,gy);
if(uSplit>0.){
// (Each colour from its own place: red pushed further, blue less. Only where there is a slide
// at the point itself, and as solid as it is there: a colour that finds no slide at its own
// place keeps the point's, so no patch of one colour lies on the page beside a slide.)
vec2 far=turn(vec2(push*uSplit,0.));
vec4 r=slide(s+far,gx,gy),b=slide(s-far,gx,gy);
if(c.a>0.)c=vec4(r.a>0.?r.r/r.a*c.a:c.r,c.g,b.a>0.?b.b/b.a*c.a:c.b,c.a);}
// Past where the bend ends the glass hands over to the page: the slides come in under it (a mask,
// m) and the glass goes out by as much as keeps the two together exactly as solid as a slide is.
float m=clamp((min(left,right)-uDepth)/max(uMeet-uDepth,1.),0.,1.);
c*=(1.-m)/max(1.-c.a*m,1e-4);
o=c;}`

// The same glass where it also blurs (a phone: see SOFT). A program of its own, so that the one
// above stays as it is to the letter, and draws from `sm` up exactly what it drew: the same sums
// written in another order round a pixel here and there to the level beside it.
const SOFT_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uOrigin,uWindow,uAtlas,uCell;
uniform float uRatio,uCanvas,uDepth,uHand,uMeet,uPush,uReach,uSwell,uSwellReach,uBow,uCols,uSplit,uTurn,uGutter,uSpread,uBlur,uEdge;
uniform int uCount;
uniform vec4 uBox[${BENT}];
uniform vec2 uLook[${BENT}];
uniform sampler2D uPictures;
out vec4 o;
float fall(float d,float l){float e=exp(-uDepth/l);return max(0.,(exp(-d/l)-e)/(1.-e));}
const vec3 TAPS[${SOFT.taps}]=vec3[](${SOFT_TAPS});
// (Under a blur a slide is read a little past its own edge too, into the clear room around its
// picture (uSpread), where a coarse mip of it goes softly to nothing: two slides may then be at
// one point, and both count. With no blur the first slide found is the only one.)
vec4 slide(vec2 s,vec2 gx,vec2 gy){
vec4 c=vec4(0.);
vec2 e=1.+uSpread*2./uCell;
for(int i=0;i<${BENT};i++){
if(i>=uCount)break;
vec4 b=uBox[i];
vec2 l=(s-b.xy)/b.zw;
if(abs(l.x)<e.x&&abs(l.y)<e.y){
float n=uLook[i].y;
vec2 cell=vec2(mod(n,uCols),floor(n/uCols))*(uCell+uGutter*2.)+uGutter;
vec2 k=uCell/(2.*b.zw)/uAtlas;
c+=textureGrad(uPictures,(cell+(l*.5+.5)*uCell)/uAtlas,gx*k,gy*k)*uLook[i].x;
if(uSpread==0.)break;}}
return c;}
// The slides at a point, out of focus by a radius of g (px; under a quarter of a device pixel: as they are).
vec4 look(vec2 s,vec2 gx,vec2 gy,float g){
if(g*uRatio<=.25)return slide(s,gx,gy);
float far=max(1.,${SOFT_SPREAD.toFixed(4)}*g*uRatio);
vec4 c=vec4(0.);
for(int k=0;k<${SOFT.taps};k++)c+=TAPS[k].z*slide(s+g*TAPS[k].xy,gx*far,gy*far);
return c;}
vec2 turn(vec2 a){return uTurn>.5?a.yx:a;}
void main(){
vec2 at=turn(uOrigin+vec2(gl_FragCoord.x,uCanvas-gl_FragCoord.y)/uRatio);
float left=at.x,right=uWindow.x-at.x,mid=uWindow.y*.5;
float yn=clamp((at.y-mid)/(mid*1.3),-1.,1.);
float push=uPush*(1.+uBow*(1.-yn*yn))*(fall(left,uReach)-fall(right,uReach));
float swell=1.+uSwell*(fall(left,uSwellReach)+fall(right,uSwellReach));
vec2 s=turn(vec2(at.x+push,mid+(at.y-mid)/swell));
vec2 gx=dFdx(s),gy=dFdy(s);
// The blur at this point: that of the layers of backdrop-filter that would lie over it, each
// twice the one inside it and coming in over its own band of the end (uEdge), as one radius.
float g=0.;
if(uBlur>0.){
float t=clamp(1.-min(left,right)/uEdge,0.,1.),v=0.;
for(int i=0;i<${CAROUSEL.layers};i++){float r=uBlur/exp2(float(${CAROUSEL.layers - 1}-i));v+=r*r*clamp(t*${CAROUSEL.layers}.-float(i),0.,1.);}
g=sqrt(v)*${SOFT.strength.toFixed(3)};}
vec4 c=look(s,gx,gy,g);
if(uSplit>0.){
// (Each colour from its own place: red pushed further, blue less. Only where there is a slide
// at the point itself, and as solid as it is there: a colour that finds no slide at its own
// place keeps the point's, so no patch of one colour lies on the page beside a slide.)
vec2 far=turn(vec2(push*uSplit,0.));
vec4 r=look(s+far,gx,gy,g),b=look(s-far,gx,gy,g);
if(c.a>0.)c=vec4(r.a>0.?r.r/r.a*c.a:c.r,c.g,b.a>0.?b.b/b.a*c.a:c.b,c.a);}
// Past where the bend ends the glass hands over to the page: the slides come in under it (a mask,
// m) and the glass goes out by as much as keeps the two together exactly as solid as a slide is.
float m=clamp((min(left,right)-uHand)/max(uMeet-uHand,1.),0.,1.);
c*=(1.-m)/max(1.-c.a*m,1e-4);
o=c;}`

type Bent = { x: number; y: number; w: number; h: number; scale: number; opacity: number }

/** What the shader is handed at every draw, by name: each one's place in the program is looked up once. */
const BEND_UNIFORMS = ['uOrigin', 'uWindow', 'uAtlas', 'uCell', 'uRatio', 'uCanvas', 'uDepth', 'uHand', 'uMeet', 'uGutter', 'uSpread', 'uBlur', 'uEdge', 'uPush', 'uReach', 'uSwell', 'uSwellReach', 'uBow', 'uSplit', 'uTurn', 'uCols', 'uCount', 'uBox', 'uLook'] as const

/** One end's program (the one that also blurs, with `soft`), and the texture the slides' pictures go to, on that end's context. */
function buildBend(gl: WebGL2RenderingContext, soft = false) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, BEND_VERTEX],
    [gl.FRAGMENT_SHADER, soft ? SOFT_FRAGMENT : BEND_FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    // (It goes with the program.)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const at = {} as Record<(typeof BEND_UNIFORMS)[number], WebGLUniformLocation | null>
  for (const name of BEND_UNIFORMS) at[name] = gl.getUniformLocation(program, name)
  return { program, buffer, texture, at, soft }
}

/** Lets the browser hand back a context it took. (One function: adding it to a canvas again adds nothing.) */
const handBack = (e: Event) => e.preventDefault()

/**
 * The glass on the window's two ends: the slides' pictures, and a canvas over each end that
 * draws them bent. `draw` is called with where the slides are, in the frame they are written.
 * `again` asks for a draw when nothing has moved: a picture inside a slide has arrived, or the
 * browser has handed back a context it took. In a `vertical` carousel the two ends are the top
 * and the bottom, and what is said of a slide's width below is said of its height.
 * `tuned` says what the glass does now: bend (its numbers, or null) and blur (`soft`: the blur at
 * the very edge and how wide an end is, in px, or null where the page blurs the ends itself).
 */
export function createBend(frame: HTMLElement, viewport: HTMLElement, canvases: HTMLCanvasElement[], tuned: () => { bend: typeof CAROUSEL.bend | null; soft: { blur: number; edge: number } | null }, again: () => void, vertical: boolean) {
  const sheet = document.createElement('canvas')
  const pen = sheet.getContext('2d')
  if (!pen) return null
  const sides: { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; made: ReturnType<typeof buildBend>; version: number }[] = []
  /** Gives back what an end holds. The canvases are React's: one that has left the page gives its context back too, since a page may only hold so many. One that stays (this effect only runs again: React's StrictMode, a hot update) keeps it, because a canvas whose context was given back never gets another, and the glass would be gone until the page is loaded again. */
  const free = () => {
    for (const { canvas, gl, made } of sides) {
      if (made) {
        gl.deleteProgram(made.program)
        gl.deleteBuffer(made.buffer)
        gl.deleteTexture(made.texture)
      }
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  for (const canvas of canvases) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    if (!gl) {
      free()
      return null
    }
    canvas.addEventListener('webglcontextlost', handBack)
    // (A context the browser has taken is waited for; a shader that does not build is no glass.)
    const made = gl.isContextLost() ? null : buildBend(gl)
    sides.push({ canvas, gl, made, version: -1 })
    if (!made && !gl.isContextLost()) {
      free()
      return null
    }
  }

  let ratio = 1
  let cell = { w: 0, h: 0 }
  let cols = 1
  let gutter = GUTTER
  let version = 0
  let stale = true
  let cut = ''
  let ready = false
  let dead = false

  const late = () => {
    if (dead) return
    stale = true
    again()
  }
  /** Every slide's picture, side by side on one sheet, each at the size it has in the middle. */
  const picture = (items: HTMLElement[], room: number) => {
    const first = items[0].getBoundingClientRect()
    ratio = Math.min(2, window.devicePixelRatio || 1)
    gutter = room
    cell = { w: Math.ceil(first.width * ratio), h: Math.ceil(first.height * ratio) }
    if (!cell.w || !cell.h) return false
    cols = Math.max(1, Math.min(items.length, Math.floor(4096 / (cell.w + gutter * 2))))
    sheet.width = cols * (cell.w + gutter * 2)
    sheet.height = Math.ceil(items.length / cols) * (cell.h + gutter * 2)
    items.forEach((item, i) => {
      const face = item.firstElementChild as HTMLElement | null
      // (As it is in the middle: whole, at full strength, and where its slide is: a face that is
      // on its way there (the glide) would be pictured beside its place, and cut off by it.
      // Put back before anything is painted.)
      const was = face ? [face.style.scale, face.style.opacity, face.style.translate] : null
      if (face) [face.style.scale, face.style.opacity, face.style.translate] = ['1', '1', 'none']
      const x = (i % cols) * (cell.w + gutter * 2) + gutter
      const y = Math.floor(i / cols) * (cell.h + gutter * 2) + gutter
      pen.save()
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.beginPath()
      pen.rect(x, y, cell.w, cell.h)
      pen.clip()
      pen.setTransform(ratio, 0, 0, ratio, x, y)
      // (A picture inside a slide that has not arrived yet is left out, and the slides are
      // pictured and drawn again when it has: not only at the row's next move.)
      drawDom(pen, item, { origin: item.getBoundingClientRect(), onStale: late })
      pen.restore()
      if (face && was) [face.style.scale, face.style.opacity, face.style.translate] = was
    })
    version++
    stale = false
    return true
  }

  /** The window is cut for the glass, and the glass shown, only while the glass has drawn what is there now. */
  const show = (on: boolean) => {
    if (on === ready) return
    ready = on
    frame.toggleAttribute('data-glass-carousel-bent', on)
  }
  // A context the browser takes (a page may only hold so many, and a GPU can restart) takes the
  // program and the pictures with it: the ends show the slides themselves until it is handed
  // back, then everything is made and drawn again.
  const gone = () => {
    for (const side of sides) if (side.gl.isContextLost()) side.made = null
    show(false)
  }
  const back = () => {
    for (const side of sides) {
      if (side.made || side.gl.isContextLost()) continue
      side.made = buildBend(side.gl)
      side.version = -1
    }
    // (The sheet of pictures may have gone with it.)
    stale = true
    again()
  }
  for (const { canvas } of sides) {
    canvas.addEventListener('webglcontextlost', gone)
    canvas.addEventListener('webglcontextrestored', back)
  }

  const paint = (items: HTMLElement[], slides: Bent[]) => {
    if (dead || sides.some((side) => !side.made)) return false
    if (!items.length || items.length > BENT) return false
    const box = viewport.getBoundingClientRect()
    const outer = frame.getBoundingClientRect()
    const slide = slides[0]
    // The window along the way the slides go and across it, and a slide's length along that way.
    const [along, across, length] = vertical ? [box.height, box.width, slide?.h] : [box.width, box.height, slide?.w]
    if (!along || !length) return false
    const { bend, soft } = tuned()
    // Under a blur the clear room around a slide's picture is as wide as the coarsest mip the
    // blur reads is: a slide's own picture goes softly to nothing in it, and no neighbour is in it.
    const far = soft ? soft.blur * Math.sqrt((1 - 0.25 ** CAROUSEL.layers) / 0.75) * SOFT.strength : 0
    const clear = soft ? Math.min(64, Math.max(GUTTER, Math.ceil(SOFT_SPREAD * far * Math.min(2, window.devicePixelRatio || 1)))) : GUTTER
    if (clear !== gutter) stale = true
    if (stale && !picture(items, clear)) return false
    // How deep the glass is: as deep as the bend asks, but never over the slide in the middle.
    const { push, reach, swell, swellReach, bow, depth: reaches, split } = bend ?? CAROUSEL.bend
    const full = Math.max(1, reach * reaches * length)
    const room = Math.max(0, Math.floor((along - length) / 2))
    const thick = bend ? Math.min(Math.round(full), room) : 0
    // (No room for the glass: the ends are not bent, and blurred where that is the glass's to do.)
    const glass = thick >= 8 ? thick : 0
    // The blur's end, where it is the glass's to draw: as wide as the page's own would be, but
    // never over the slide in the middle either (a narrow carousel has less room beside it than an end is wide).
    const end = soft ? Math.min(Math.round(soft.edge), room) : 0
    const now = Math.max(glass, end)
    if (now < 8) return false
    // The bend ends before the glass does: over the rest (MEET) the glass fades into the slides
    // themselves, which are the same picture there, so no line shows where one takes over.
    const bent = Math.round(glass * (1 - MEET))
    const by = bent / full
    // (A blur alone hands over to the slides over the inner quarter of its end, the band of its
    // faintest layer; with the glass, wherever the bend has ended and the blur is that faint.)
    const hand = soft ? Math.max(bent, now - Math.max(glass - bent, Math.round(end / CAROUSEL.layers))) : bent
    // A slide is at most `swell` taller at the edge: that much room above and below the window.
    // (And never less than a blur over the glass spreads.)
    const tall = Math.max(16, Math.ceil((across * swell) / 2) + 2)
    const pad = soft ? Math.max(glass ? tall : 0, Math.ceil(soft.blur * 2.5)) : tall
    const key = `${hand} ${now} ${tall}`
    if (key !== cut || !ready) {
      cut = key
      frame.style.setProperty('--glass-carousel-bend', `${hand}px`)
      frame.style.setProperty('--glass-carousel-meet', `${now}px`)
      frame.style.setProperty('--glass-carousel-pad', `${tall}px`)
    }
    sides.forEach((side, n) => {
      const { canvas, gl } = side
      // (The blur has come or gone, a window made narrower or wider: the end's other program.)
      if (side.made && side.made.soft !== !!soft) {
        gl.deleteProgram(side.made.program)
        gl.deleteBuffer(side.made.buffer)
        gl.deleteTexture(side.made.texture)
        side.made = buildBend(gl, !!soft)
        side.version = -1
      }
      const { made } = side
      if (!made) return
      const { at } = made
      const deep = Math.round(now * ratio)
      const wide = Math.round((across + pad * 2) * ratio)
      const [w, h] = vertical ? [wide, deep] : [deep, wide]
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        canvas.style.width = `${w / ratio}px`
        canvas.style.height = `${h / ratio}px`
      }
      gl.viewport(0, 0, w, h)
      const x = n === 0 ? 0 : along - now
      const [left, top] = vertical ? [-pad, x] : [x, -pad]
      canvas.style.left = `${box.left - outer.left + left}px`
      canvas.style.top = `${box.top - outer.top + top}px`
      if (side.version !== version) {
        side.version = version
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      gl.uniform2f(at.uOrigin, left, top)
      gl.uniform2f(at.uWindow, along, across)
      gl.uniform1f(at.uTurn, vertical ? 1 : 0)
      gl.uniform2f(at.uAtlas, sheet.width, sheet.height)
      gl.uniform2f(at.uCell, cell.w, cell.h)
      gl.uniform1f(at.uRatio, ratio)
      gl.uniform1f(at.uCanvas, h)
      // (With no glass nothing is pushed, over a depth that is only there to divide by.)
      gl.uniform1f(at.uDepth, glass ? bent : 1)
      gl.uniform1f(at.uHand, hand)
      gl.uniform1f(at.uMeet, now)
      gl.uniform1f(at.uPush, glass ? push * length * by : 0)
      gl.uniform1f(at.uReach, glass ? reach * length * by : 1)
      gl.uniform1f(at.uSwell, glass ? swell : 0)
      gl.uniform1f(at.uSwellReach, glass ? swellReach * length * by : 1)
      gl.uniform1f(at.uBow, bow)
      gl.uniform1f(at.uSplit, glass ? split : 0)
      gl.uniform1f(at.uGutter, gutter)
      gl.uniform1f(at.uSpread, soft ? gutter : 0)
      gl.uniform1f(at.uBlur, soft ? soft.blur : 0)
      gl.uniform1f(at.uEdge, Math.max(1, end))
      gl.uniform1f(at.uCols, cols)
      gl.uniform1i(at.uCount, slides.length)
      gl.uniform4fv(at.uBox, slides.flatMap((b) => [b.x + b.w / 2 - box.left, b.y + b.h / 2 - box.top, (b.w * b.scale) / 2, (b.h * b.scale) / 2]))
      gl.uniform2fv(at.uLook, slides.flatMap((b, i) => [b.opacity, i]))
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    })
    return true
  }

  return {
    /** What the slides show may have changed: picture them again at the next draw. */
    retake: () => (stale = true),
    /** Draws the ends, or shows the slides themselves there when it cannot (no room for the glass, more slides than it draws, a context the browser took). */
    draw(items: HTMLElement[], slides: Bent[]) {
      const drawn = paint(items, slides)
      show(drawn)
      return drawn
    },
    remove() {
      show(false)
      // (What may still call after this, a promise or a frame, finds nothing to draw with.)
      dead = true
      for (const { canvas } of sides) {
        canvas.removeEventListener('webglcontextlost', gone)
        canvas.removeEventListener('webglcontextrestored', back)
      }
      free()
    },
  }
}

