// Geometry from GlassCarouselControls and GlassCarouselIndicators, MIT.
// See vendor/liquid-glass/LICENSE. The two orientations use different
// container thresholds. The selected dot occupies three dot lengths.
export function carouselLayout(width:number, height:number, vertical:boolean, count:number, play:boolean) {
  const axis = vertical ? height : width
  const slide = vertical ? Math.min(axis*.6,308,Math.max(0,width-52)) : Math.min(axis*.72,308)
  const compact = width < 340
  const needed = count * (compact ? 16 : 24) + 16 + (compact ? 14 : 26) +
    (play ? (compact ? 52 : 56) : 0)
  const mode = vertical
    ? height <= 340 ? 'column-short' : width <= 340 || height <= 420 ? 'column' : 'normal'
    : needed > width + .5 ? 'tight' : compact ? 'compact' : 'normal'
  const small = mode === 'tight' || mode === 'column' || mode === 'column-short'
  const gap = vertical ? height <= 340 ? 4 : 8 : mode === 'normal' ? 8 : 4
  const dot = small ? 6 : 8
  const pad = mode === 'column' ? 6 : gap
  const rim = mode === 'normal' ? 13 : mode === 'column' ? 9 : 7
  const step = dot + pad*2
  return {
    mode, slide, gutter:Math.max(0,(axis-slide)/2-8), gap, dot, bar:dot*3,
    button:small ? 32 : 48, icon:small ? 14 : 18,
    step, activeStep:step+dot*2, pill:step*count+dot*2+rim*2,
  }
}

// A swiper item includes half the 16px gap at each end. In a column
// the two rails sit outside the window, not inside the picture.
export function nativeCarouselFrame(width:number, height:number, vertical:boolean, count:number, play:boolean, caption?:number) {
  const layout = carouselLayout(width,height,vertical,count,play)
  const gutter = count > 1 ? layout.gutter : 0
  const inset = vertical && count > 1 ? layout.button + 16 : 0
  const windowWidth = Math.max(0,width-2*inset)
  const stride = Math.max(0,(vertical ? height : windowWidth)-2*gutter)
  const pictureWidth = vertical ? windowWidth : Math.max(0,stride-16)
  const windowHeight = !vertical && caption !== undefined ? pictureWidth+caption : height
  const pictureHeight = Math.max(0,(vertical ? stride-16 : windowHeight)-(caption ?? 0))
  return { ...layout, gutter, stride, inset, windowWidth, windowHeight, pictureWidth, pictureHeight }
}
