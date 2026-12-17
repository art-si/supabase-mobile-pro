<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Lookup, ModuleFeature } from '../workspace-lookup'
import MobileAction from './MobileAction.vue'
import MobileAppearanceMode from './MobileAppearanceMode.vue'
import MobileBottomNav from './MobileBottomNav.vue'
import MobileDirectoryTabs from './MobileDirectoryTabs.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileIcon from './MobileIcon.vue'
import MobileSearch from './MobileSearch.vue'
import MobileTopBar from './MobileTopBar.vue'
import MobileWorkspace from './MobileWorkspace.vue'

const props = defineProps<{ spec: Lookup; canLookup: boolean; onReturn?: () => void; hostClasses?: string[] }>()
const emit = defineEmits<{ lookup: []; openPage: [path: string] }>()
const nav = [
  { key: 'directory', label: '工作台', icon: 'home' },
  { key: 'settings', label: '设置', icon: 'settings' },
]
const tab = ref('directory')
const group = ref('全部')
const keyword = ref('')
const features = computed(() => props.spec.features || [])
const groups = computed(() => ['全部', ...new Set(features.value.map(item => item.group))])
const visible = computed(() => features.value.filter(item => (group.value === '全部' || group.value === item.group)
  && (item.name + item.group).includes(keyword.value.trim())))
function availability(item: ModuleFeature) {
  if (item.lookup) return props.canLookup ? '' : '需工作台授权'
  return item.page ? '' : '待接入'
}
function open(item: ModuleFeature) {
  if (availability(item)) return
  if (item.lookup) emit('lookup')
  else if (item.page) emit('openPage', item.page)
}
function reset() { keyword.value = ''; group.value = '全部' }
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'mobile-workbench-directory', ...(hostClasses || ['appearance-host', 'appearance-indigo'])]"
    scroll-body-id="module-home-body" reserve-bottom-nav protect-weixin-capsule>
    <template #header>
      <view class="module-frame">
        <MobileTopBar :title="tab === 'directory' ? spec.title : '设置'" capsule="always" :show-back="!!onReturn"
          back-label="返回工作台" :back-action="onReturn" />
      </view>
    </template>
    <view v-if="tab === 'directory'" class="module-frame module-content">
      <view class="search-section">
        <MobileSearch v-model="keyword" liquid live name="module-features" label="搜索应用功能" placeholder="搜索应用功能" />
      </view>
      <MobileDirectoryTabs :items="groups" :selected="group" label="功能分类" controls="module-features"
        @select="group = groups[$event]" />
      <view v-if="visible.length" id="module-features" class="tiles mobile-native-directory-grid" role="region" :aria-label="spec.title + '功能'">
        <MobileAction v-for="item in visible" :key="item.name" class="tile mobile-native-directory-tile" wrap
          :aria-label="availability(item) ? item.name + '，' + availability(item) : item.name"
          :disabled="!!availability(item)" @click="open(item)">
          <view class="tile-icon mobile-native-directory-icon" aria-hidden="true">
            <MobileIcon :name="item.icon" size="22px" :tone="availability(item) ? 'muted' : 'accent'" />
          </view>
          <text class="tile-label mobile-native-directory-tile-label">{{ item.name }}</text>
          <text v-if="availability(item)" class="module-status">{{ availability(item) }}</text>
        </MobileAction>
      </view>
      <MobileEmptyState v-else id="module-features" icon="search" title="没找到匹配的功能" action-label="查看全部功能" @action="reset" />
    </view>
    <view v-else class="module-frame module-content">
      <view class="mobile-group module-appearance"><MobileAppearanceMode /></view>
    </view>
    <template #overlay><MobileBottomNav :active="tab" :items="nav" liquid in-place @navigate="tab = $event" /></template>
  </MobileWorkspace>
</template>

<style scoped lang="scss">
.module-frame { box-sizing: border-box; width: 100%; max-width: var(--mobile-workspace-max-width, 560px); margin: 0 auto; }
.module-content { padding: 8px var(--mobile-workspace-inset, 16px) calc(var(--mobile-nav-height, 74px) + 24px); }
.module-status { display: block; margin-top: 3px; color: var(--mobile-workspace-muted); font-size: var(--mobile-type-caption, 12px); line-height: 1.4; text-align: center; }
.module-appearance { padding: var(--mobile-space-4, 16px); }
</style>
