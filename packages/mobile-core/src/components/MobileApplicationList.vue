<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileToolButton from './MobileToolButton.vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import MobileListSkeleton from './MobileListSkeleton.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import type { ThemePresetId } from '../theme'
import { directoryIcon, mobileDestination, type DirectoryApplication } from '../application-directory'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
const props = defineProps<{
  applications: DirectoryApplication[]
  icons?: object
  preset?: ThemePresetId
  localCodes?: string[]
  active: string
  busy: boolean
  opening: string
  error: string
  inSheet?: boolean
  placeholderRows?: number
}>()
const emit = defineEmits<{ select: [code: string]; retry: [] }>()
const entries = computed(() => {
  if (props.busy || props.error) return []
  return props.applications.filter(app => app.visible).map(app => {
    const selectable = app.available && (app.code === props.active ||
      props.localCodes?.includes(app.code) || !!mobileDestination(app))
    return { ...app, selectable, current: selectable && app.code === props.active }
  })
})
const failedImages = ref<string[]>([])
function hasBundledIcon(app: DirectoryApplication) {
  return app.icon.startsWith('ri:') && Object.prototype.hasOwnProperty.call(props.icons || {}, app.icon.slice(3))
}
function businessIconPath(app: DirectoryApplication) {
  const glyph = { ...app, iconUrl: '' }
  // #ifdef H5
  const base = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/') + 'static/business-icons/'
  return directoryIcon(glyph,props.icons || {},base)
  // #endif
  // #ifndef H5
  const suffix = props.preset==='forest'||props.preset==='ocean'?'.'+props.preset:''
  return directoryIcon(glyph,props.icons || {},'/static/business-icons/',suffix)
  // #endif
}
</script>

<template>
  <view class="app-list" :class="{ 'app-list--sheet': inSheet }" role="region" aria-label="业务平台列表" :aria-busy="busy">
    <MobileListSkeleton v-if="busy" class="app-list__loading" label="正在加载可用平台"
      :count="placeholderRows ?? 6" />
    <MobileEmptyState v-else-if="error" class="app-list__state" icon="warning" title="平台列表未加载"
      :description="error" announce="alert" show-actions>
      <MobileToolButton icon="refresh" tone="accent" label="重试" @click="emit('retry')" />
    </MobileEmptyState>
    <MobileEmptyState v-else-if="entries.length === 0" class="app-list__state" icon="lock" title="当前账号暂无可访问的业务平台" />
    <MobileAction
      v-for="app in entries"
      :key="app.code"
      class="app-row"
      :class="{ 'app-row--active': app.current, 'app-row--unavailable': !app.selectable }"
      wrap
      :disabled="Boolean(opening) || !app.selectable" :aria-busy="opening === app.code"
      :aria-label="app.name" :aria-describedby="app.description ? 'platform-app-description-' + app.code : undefined"
      :aria-pressed="app.current"
      @click="emit('select', app.code)"
    >
      <view class="app-row__body">
        <view class="app-row__icon" :class="{ 'app-row__icon--unavailable': !app.selectable }">
          <image v-if="app.iconUrl && !failedImages.includes(app.iconUrl)" class="app-row__brand" :src="app.iconUrl"
            mode="aspectFit" aria-hidden="true" alt="" @error="failedImages.push(app.iconUrl)" />
          <template v-else-if="app.icon && hasBundledIcon(app)">
          <!-- #ifdef H5 -->
          <view class="app-row__glyph app-row__glyph--mask" :style="{ backgroundColor:app.selectable?app.themeColor:'var(--mobile-workspace-muted)',maskImage: 'url(' + businessIconPath(app) + ')' }" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef H5 -->
          <image class="app-row__glyph" :src="businessIconPath(app)" mode="aspectFit" aria-hidden="true" alt="" />
          <!-- #endif -->
          </template>
          <image v-else-if="app.icon && !failedImages.includes(app.icon)" class="app-row__glyph"
            :src="businessIconPath(app)" mode="aspectFit" aria-hidden="true" alt="" @error="failedImages.push(app.icon)" />
          <MobileIcon v-else name="work" size="20px" :tone="app.selectable ? 'accent' : 'muted'" />
        </view>
        <view class="app-row__copy">
          <text class="app-row__title" :class="{'app-row__title--active':app.current,'app-row__title--unavailable':!app.selectable}">{{ app.name }}</text>
          <text v-if="app.description" :id="'platform-app-description-' + app.code" class="app-row__description">{{ app.description }}</text>
        </view>
        <text v-if="opening === app.code" class="app-row__description" role="status">进入中…</text>
        <MobileIcon v-else-if="app.current" name="check" size="19px" tone="accent" color="var(--mobile-workspace-accent)" />
        <MobileIcon v-else-if="app.selectable" name="chevron" size="14px" color="var(--mobile-workspace-muted)" />
        <MobileIcon v-else name="lock" size="15px" tone="muted" color="var(--mobile-workspace-muted)" />
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>
.app-list {
  display:flex; flex-direction:column; box-sizing:border-box; min-width:0;
  padding:var(--mobile-space-2); border-radius:var(--mobile-workspace-card-radius);
  background-color:var(--mobile-workspace-surface);
  --mobile-icon-tile-size-compact:var(--mobile-icon-tile-size, 38px);
}
.app-list--sheet { padding:0; background-color:transparent; }
.app-list__loading { background-color:transparent; }
.app-row {
  box-sizing:border-box; width:100%; margin:0; padding:0 var(--mobile-space-3);
  display:flex; flex-direction:row; min-height:calc(var(--mobile-touch-min) + var(--mobile-space-3));
  border-radius:var(--mobile-control-radius); text-align:left;
}
.app-row__body { flex:1; display:flex; flex-direction:row; align-items:center; min-width:0; padding:var(--mobile-space-2) 0; }
.app-row.app-row--active { background-color:var(--mobile-directory-active-fill,var(--mobile-workspace-accent-surface)); }
/* #ifdef H5 */
.app-row.mobile-action:focus-visible { outline:2px solid var(--mobile-workspace-accent); outline-offset:-2px; }
.app-row.mobile-action:not(:disabled):active { background-color:var(--mobile-directory-active-fill); }
/* #endif */
.app-row__icon { flex-shrink:0; display:flex; flex-direction:row; align-items:center; justify-content:center; width:var(--mobile-icon-tile-size, 38px); height:var(--mobile-icon-tile-size, 38px); margin-right:var(--mobile-space-3); border-radius:var(--mobile-control-radius); background:var(--mobile-directory-active-fill,var(--mobile-workspace-accent-surface)); }
.app-row__brand { width:var(--mobile-icon-tile-size, 38px); height:var(--mobile-icon-tile-size, 38px); border-radius:var(--mobile-control-radius); }
.app-row__glyph { display:block; width:var(--mobile-space-5); height:var(--mobile-space-5); flex-shrink:0; }
.app-row__copy { gap:var(--mobile-space-1); flex:1; display:flex; flex-direction:column; min-width:0; padding-right:var(--mobile-space-2); }
.app-row__title { font-size:var(--mobile-type-name, 14px); line-height:1.4; font-weight:var(--mobile-font-semibold, 600); color:var(--mobile-workspace-ink); }
.app-row__description { font-size:var(--mobile-type-caption); line-height:1.45; color:var(--mobile-workspace-muted); }
.app-row__title--active { color:var(--mobile-workspace-accent); }
.app-row.app-row--unavailable.mobile-action--disabled { opacity:1; background-color:transparent; }
.app-row__title--unavailable { color:var(--mobile-workspace-muted); }
.app-row__icon--unavailable {
  background-color:var(--mobile-workspace-canvas);
  opacity:.72;
  /* #ifndef APP && VUE3-VAPOR */
  filter:grayscale(1);
  /* #endif */
}
.app-list__state { padding:var(--mobile-space-3) var(--mobile-space-2); }
/* #ifdef H5 */
.app-row__glyph--mask { background:var(--mobile-workspace-accent); mask-repeat:no-repeat; mask-position:center; mask-size:contain; }
.app-row__title, .app-row__description { overflow-wrap:anywhere; }
@media (forced-colors:active) { .app-row--active { outline:1px solid Highlight; } }
/* #endif */
</style>
