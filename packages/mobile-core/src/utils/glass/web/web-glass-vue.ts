// Browser renderer only. Keep business components independent of the upstream package.
// The uni-app x staging step excludes web-glass*.ts, including its CSS and WebGL engine.
import type { FunctionalComponent } from 'vue'
import {
  GlassMenuTrigger as Trigger, GlassMenuContent as Content,
  GlassMenuItem as Item, GlassMenuSeparator as Separator,
} from '@thegw/liquidglass-vue'
import '@thegw/liquidglass-vue/style.css'
import '../../../styles/glass/vue-glass.css'
export { h, type VNodeChild } from 'vue'
export * from '@thegw/liquidglass-vue'

// With a local Pro checkout the kit and the consuming app can resolve
// different Vue patch releases. Preserve each menu part's actual props and
// function identity without exporting the kit runtime's private compatConfig.
const menuPart = <P>(part: (props: P, ...args: never[]) => unknown) => part as FunctionalComponent<P>
export const GlassMenuTrigger = menuPart(Trigger)
export const GlassMenuContent = menuPart(Content)
export const GlassMenuItem = menuPart(Item)
export const GlassMenuSeparator = menuPart(Separator)

// Visual baseline: bilalgursen/liquid-glass, glass-card.tsx. The Vue kit's
// default bezel, dispersion and specular light differ from the React card.
export const reactCard = {
  tint: .85, blur: 3, swell: false,
  optics: {
    bendMode: 'radial', borderColor: '#000000', borderAlpha: 0, borderWidth: .95,
    outlineColor: '#000000', outlineAlpha: 0, outlineWidth: .1,
    frostMix: 1, frostEdge: 1, saturation: 1.5, refraction: 1, bendDepth: .7,
    bendCurve: 12, dispersion: 0, magnify: 0, light: 0, cursorLight: false, shadow: 0,
    dark: { tintColor: '#282828', tint: .62, borderColor: '#ffffff', borderAlpha: .45,
      outlineColor: '#000000', outlineAlpha: .17 },
  },
} as const
