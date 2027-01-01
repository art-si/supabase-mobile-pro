import { glassGlyphs, type GlassGlyph } from '../render/glass-glyphs'

// Native image supports SVG data URLs, but not currentColor or inline SVG.
// This encoder only receives fixed ASCII markup, numeric paths and hex colors.
// Avoid a dependency on browser btoa or a particular host's Base64 extension.
export function asciiBase64(text:string) {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let result=''
  for (let i=0;i<text.length;i+=3) {
    const bits=text.charCodeAt(i)<<16 | (text.charCodeAt(i+1)||0)<<8 | (text.charCodeAt(i+2)||0)
    result+=alphabet[bits>>>18]+alphabet[bits>>>12&63]
    result+=i+1<text.length ? alphabet[bits>>>6&63] : '='
    result+=i+2<text.length ? alphabet[bits&63] : '='
  }
  return result
}

export function nativeGlassGlyph(key:GlassGlyph, color:string, weight=1.5) {
  return strokeImage(glassGlyphs[key],color,weight)
}

// GlassAccordion at eb79ea7 (MIT, vendor/liquid-glass/LICENSE). These paths
// use different stroke weights from the regular Hugeicons glyphs.
export function accordionGlyphs(ink:string) {
  return {
    plus:strokeImage('M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M8 12h8M12 8v8',ink,1.5),
    arrow:strokeImage('m6 9 6 6 6-6',ink,2),
    previous:strokeImage('m18 15-6-6-6 6',ink,2.5),
    next:strokeImage('m6 9 6 6 6-6',ink,2.5),
    close:strokeImage('M18 6 6 18M6 6l12 12',ink,2.5)
  }
}

// Vapor can pivot a transformed image around its top left. Rotate inside
// the SVG viewBox instead, once per frame of the 200 ms turn at 60 Hz.
export function accordionArrows(ink:string) {
  return Array.from({ length:13 }, (_,i) => strokeImage('m6 9 6 6 6-6',ink,2,i*15))
}

export function strokeImage(d:string, color:string, weight:number, degrees=0) {
  if (typeof d!=='string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return ''
  // Older HarmonyOS versions rasterize a data URL at its intrinsic size.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">'
    +'<path'+(degrees ? ' transform="rotate('+degrees+' 12 12)"' : '')+' d="'+d+'" stroke="'+color+'" stroke-width="'+weight+'" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'
  return 'data:image/svg+xml;base64,'+asciiBase64(svg)
}
