/** Wot forwards these inline styles to its transition's actual view. Its
 * parent-owned popup classes cannot cross uni-app x style isolation 2.0. */
export function popupPositionStyle(position: 'center' | 'bottom'): string {
  // #ifdef MP-WEIXIN
  const fixed = 'position:fixed;max-height:100%;'
  return fixed + (position === 'center'
    ? 'left:50%;top:50%;transform:translate3d(-50%,-50%,0);'
    : 'left:0;right:0;bottom:0;')
  // #endif
  // #ifdef APP && VUE3-VAPOR
  return position === 'center'
    ? 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);'
    : 'position:fixed;left:0;right:0;bottom:0;'
  // #endif
  return ''
}

export function popupScrimStyle(): string {
  // #ifdef MP-WEIXIN
  return 'position:fixed;left:0;top:0;right:0;bottom:0;background:var(--wot-overlay-bg,var(--wot-opac-7_55,rgba(0,0,0,.5490196078)));'
  // #endif
  // #ifdef APP && VUE3-VAPOR
  return 'position:fixed;left:0;top:0;right:0;bottom:0;background-color:rgba(0,0,0,.55);'
  // #endif
  return ''
}
