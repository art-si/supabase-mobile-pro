import type { InjectionKey } from 'vue'
import type { GlassPreview } from '../../models/glass-preview'

// A gallery host may supply its own content. Other consumers use the local,
// date-aware model from WebGlassReactDemo without importing a host's records.
export const reactExampleContentKey: InjectionKey<GlassPreview | undefined> = Symbol('reactExampleContent')
