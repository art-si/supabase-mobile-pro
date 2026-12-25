import uni from '@dcloudio/vite-plugin-uni'
import { liquidGlassWeb } from './src/uni_modules/art-liquidglass/vite.mjs'
export default { plugins: [liquidGlassWeb(), (uni.default || uni)()] }
