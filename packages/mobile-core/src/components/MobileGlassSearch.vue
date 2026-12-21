<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MobileIconName } from '../icons'
import MobileSearch from './MobileSearch.vue'
import MobileAction from './MobileAction.vue'
import { useControlGlass } from '../display-settings'

const props = defineProps<{
  name:string; label:string; placeholder:string; suggestionIcon?:MobileIconName
  layers:readonly { id:string; label:string; items:readonly {id:string; label:string; description?:string}[] }[]
}>()
const glass = useControlGlass()
const query = defineModel<string>({ required:true })
const emit = defineEmits<{ select:[id:string]; layer:[id:string] }>()
const layer = ref('')
const results = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return []
  return props.layers.filter(l => !layer.value || layer.value === l.id).flatMap(l =>
    l.items.filter(item => (item.label + (item.description || '')).toLowerCase().includes(needle))
      .map(item => ({ ...item, prefix:l.label })))
})
function filter(id:string) {
  layer.value = layer.value === id ? '' : id
  emit('layer',layer.value)
}
function pick(id:string) {
  const item = results.value.find(it => it.id === id)
  if (item) { query.value = item.label; emit('select',id) }
}
</script>
<template>
  <view class="glass-search" :class="{ 'glass-search--lit':glass }">
    <MobileSearch v-model="query" :name="name" :label="label" :placeholder="placeholder" live liquid auto-select-first
      :suggestions="results" :suggestion-icon="suggestionIcon" :suggestion-status="query && !results.length ? '未找到匹配项' : ''" @select="pick">
    <template #filters>
    <view v-if="layers.length" :key="query || layer ? 'filtering' : 'resting'" class="glass-search__layers" role="group" aria-label="搜索范围">
      <MobileAction v-for="item in layers" :key="item.id" class="glass-search__drop"
        :aria-pressed="layer === item.id" @click="filter(item.id)">
        <text class="glass-search__label" :class="{ 'glass-search__label--active':layer === item.id }">{{ item.label }}</text>
      </MobileAction>
    </view>
    </template>
    </MobileSearch>
  </view>
</template>
<style scoped>
.glass-search__layers { display:flex; flex-direction:row; flex-wrap:wrap; justify-content:flex-end; }
.glass-search__drop.mobile-action { display:flex; flex-direction:row; justify-content:center; align-items:center; border-radius:22px; min-height:44px; min-width:44px; background-color:var(--mobile-workspace-surface); margin:4px 0 0 8px; padding:0 12px; }
.glass-search__label { color:var(--mobile-workspace-muted); font-size:14px; }
.glass-search__label--active { color:var(--mobile-workspace-accent); font-weight:700; }
/* #ifdef H5 */
.glass-search--lit {
  position:relative; min-height:48px;
  --search-shade:color-mix(in srgb,var(--mobile-workspace-ink) 10%, transparent);
}
/* The search and its expanded results share the same edges. Prevent a
   button-like intrinsic width when nested in a flex or grid container. */
.glass-search--lit :deep(.mobile-search-group .mobile-search.mobile-search--liquid) {
  display:flex; box-sizing:border-box; width:100%; padding:0; border:0; min-height:48px;
}
.glass-search--lit :deep(.mobile-search__entry) { min-height:48px; }
.glass-search--lit :deep(.mobile-search__suggestions:has(.mobile-search__suggestion:only-child)) {
  border-top:1px solid var(--search-shade);
}
.glass-search--lit:has(.mobile-search__suggestion:only-child) .glass-search__layers:not(:has([aria-pressed=true])) { display:none; }
.glass-search--lit:not(:has(.mobile-search__suggestions,.mobile-search__status)) .glass-search__layers { display:none; }
.glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status) {
  z-index:3;
  border-radius:24px;
  background:var(--lens-panel,var(--mobile-workspace-surface));
  backdrop-filter:blur(10.25px) saturate(150%);
  box-shadow:inset 0 0 0 .3px var(--lens-panel-line),var(--lens-panel-shadow);
}
.glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status) :deep(.mobile-search > [data-glass-lens]) { visibility:hidden; }
.glass-search--lit .glass-search__layers {
  flex-wrap:nowrap; justify-content:flex-start; gap:6px; overflow-x:auto;
  padding:10px 0 0; margin:0 12px; border-top:1px solid var(--search-shade);
  scrollbar-width:none;
}
.glass-search--lit .glass-search__drop.mobile-action {
  flex:none; height:28px; min-height:28px; margin:0; padding:0 10px;
  background:var(--search-shade); border-radius:14px; box-shadow:none;
}
.glass-search--lit .glass-search__label { font-size:13px; font-weight:500; color:var(--mobile-workspace-ink); }
.glass-search--lit .glass-search__drop[aria-pressed=true] { background:var(--mobile-workspace-accent); }
.glass-search--lit .glass-search__label--active { color:var(--mobile-workspace-on-accent,#fff); }
.glass-search--lit :deep(.mobile-search__suggestions) { background:transparent; box-shadow:none; border:0; margin:0; padding:6px; max-height:min(320px,60vh); }
.glass-search--lit :deep(.mobile-search__suggestion.mobile-action) {
  border:0; gap:12px; border-radius:16px; min-height:44px; padding:6px 10px;
}
.glass-search--lit :deep(.mobile-search__suggestion--active) { background:var(--search-shade); box-shadow:none; }
.glass-search--lit :deep(.mobile-search__suggestion-prefix) { order:1; text-align:end; opacity:.7; }
.glass-search--lit :deep(.mobile-search__status) { display:block; padding:24px 16px; text-align:center; }
@media (prefers-reduced-motion:no-preference) {
  .glass-search--lit :deep(.mobile-search__suggestions) { animation:glass-results .25s cubic-bezier(.22,1,.36,1); }
  @keyframes glass-results { from { transform:translateY(-8px); opacity:0; } }
}
@media (prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active) {
  .glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status) { background:var(--mobile-workspace-surface); backdrop-filter:none; }
}
/* #endif */
</style>
