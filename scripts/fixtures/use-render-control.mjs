import { fileURLToPath } from 'node:url'

// The pixel and trace algorithms operate on four controls, independently of an installed app.
process.env.MOBILE_RENDER_CONFIG = fileURLToPath(new URL('./render-control.json', import.meta.url))
