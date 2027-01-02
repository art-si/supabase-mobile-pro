<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileGlassButtonGroup from '../../glass/actions/MobileGlassButtonGroup/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'
import MobilePlaceSummary from '../MobilePlaceSummary/index.vue'
import type { MapProvider } from '../../../utils/map/links/map-links'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const visible = defineModel<boolean>({ required: true })
withDefaults(defineProps<{ place: string; hint?: string; fallback?: boolean; message?: string; title?: string }>(), { title: '在地图中查看' })
const emit = defineEmits<{ open: [provider: MapProvider, webOnly: boolean]; copy: [] }>()
const providers = [{ id: 'amap', label: '高德地图' }, { id: 'baidu', label: '百度地图' }]
const webProviders = [{ id: 'amap', label: '高德网页版' }, { id: 'baidu', label: '百度网页版' }]
function choose(id: string, webOnly: boolean) {
  if (id === 'amap' || id === 'baidu') emit('open', id, webOnly)
}
</script>

<template>
  <MobileBottomSheet v-model="visible" :title="title" close-label="关闭地图选择" :z-index="60"
    root-portal content-insets resizable :fit-height="(fallback ? 428 : message ? 354 : 322) + (place.length > 12 ? 48 : 0)">
    <view class="mobile-map-chooser">
      <MobilePlaceSummary :place="place" :hint="hint" />
      <MobileGlassButtonGroup class="mobile-map-chooser__providers" material="clear" label="选择地图应用"
        :items="providers" @action="choose($event, false)" />
      <text v-if="message" class="mobile-map-chooser__note" role="status" aria-live="polite">{{ message }}</text>
      <MobileGlassButtonGroup v-if="fallback" class="mobile-map-chooser__fallback" material="clear" label="使用网页版"
        :items="webProviders" @action="choose($event, true)" />
    </view>
    <template #footer>
      <MobileAction class="mobile-map-chooser__copy" variant="link" block aria-label="复制地点" @click="emit('copy')">
        <MobileInlineLabel icon="clipboard" :icon-size="17" label="复制地点" label-tone="accent" />
      </MobileAction>
    </template>
  </MobileBottomSheet>
</template>

<style scoped lang="scss">
@use '../../../styles/layout/native-layout.scss' as native-layout;
.mobile-map-chooser { display: flex; flex-direction: column; min-width: 0; @include native-layout.sheet-content-insets(8px, 14px, 20px); }
.mobile-map-chooser__providers, .mobile-map-chooser__fallback { margin-top: 16px; }
.mobile-map-chooser__note {
  margin-top: 12px;
  color: var(--mobile-workspace-muted);
  font-size: var(--mobile-type-label, 13px);
  line-height: 1.5;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-map-chooser__copy { min-height: 44px; justify-content: center; align-items: center; }
</style>
