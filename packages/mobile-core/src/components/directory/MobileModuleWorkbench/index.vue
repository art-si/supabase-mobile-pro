<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// #ifdef MP-WEIXIN
import { useWeixinBackLayer } from '../../../composables/navigation/back/root-back'
// #endif
import type { Lookup, ModuleFeature } from '../../../api/directory/workspace-lookup'
import MobileAction from '../../actions/MobileAction/index.vue'
import type { DirectoryApplication } from '../../../api/directory/application-directory'
import { themePreset, type ThemePresetId } from '../../../stores/appearance/theme'
import { workspaceBackAction } from '../../../utils/navigation/application-navigation'
import MobileRootMenu from '../../overlays/MobileRootMenu/index.vue'
import MobileAccountOverview from '../../account/MobileAccountOverview/index.vue'
import MobileAppearanceSettings from '../../appearance/MobileAppearanceSettings/index.vue'
import MobileBottomNav from '../../navigation/MobileBottomNav/index.vue'
import { useTabPanels } from '../../../composables/layout/native-motion'
import { searchTerms } from '../../../utils/forms/search-terms'
import MobileDirectoryTabs from '../../navigation/MobileDirectoryTabs/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import MobileTopBar from '../../navigation/MobileTopBar/index.vue'
import MobileWorkspace from '../../layouts/MobileWorkspace/index.vue'

const props = defineProps<{
  spec: Pick<Lookup, 'code' | 'title' | 'features'>
  canLookup: boolean
  onReturn?: () => void
  onWorkspaceLogin?: () => void
  emptyTitle?: string
  hostClasses: string[]
  mark: string
  apps?: DirectoryApplication[]
  loadApps?: () => Promise<DirectoryApplication[]>
  localCodes?: string[]
  account?: { name: string; detail?: string; avatarUrl?: string }
  theme: { preset: ThemePresetId; selectPreset: (preset: ThemePresetId) => boolean }
  onAppearance?: () => void
  onSignOut?: () => void
}>()
const emit = defineEmits<{ lookup: [name: string]; openPage: [path: string]; switch: [code:string]; profile: [] }>()
const nav = [
  { key: 'directory', label: '工作台', icon: 'home' },
  { key: 'mine', label: '我的', icon: 'user' },
]
const tab = ref('directory')
const panels = useTabPanels(() => tab.value, nav.map(item => item.key), { header: true })
const chooser = ref(false)
const returnAction = computed(() => props.onReturn ?? workspaceBackAction())
const appearance = ref(false)
// These tabs share a single document. Remember offsets only while this
// workbench is mounted, without listening for every scroll event.
// #ifdef H5
const positions = new Map<string, number>()
const scene = computed(() => appearance.value ? 'appearance' : tab.value)
watch(scene, (_, previous) => {
  if (previous !== 'appearance') positions.set(previous, window.scrollY)
})
watch(scene, current => window.scrollTo(0, positions.get(current) ?? 0), { flush: 'post' })
// #endif
// #ifdef MP-WEIXIN
useWeixinBackLayer(() => appearance.value, closeSettings)
// #endif
function closeSettings() {
  appearance.value = false
}
function switchApp(code: string) {
  chooser.value = false
  emit('switch', code)
}
const currentTheme = computed(() => themePreset(props.theme.preset))
function openSettings() {
  if (props.onAppearance) return props.onAppearance()
  appearance.value = true
}
function navigate(key: string) {
  tab.value = key
  if (key === 'mine') emit('profile')
}
const group = defineModel<string>('group', { default: '全部' })
const keyword = defineModel<string>('keyword', { default: '' })
const features = computed(() => props.spec.features || [])
const groups = computed(() => ['全部', ...new Set(features.value.map(item => item.group))])
watch(groups, available => {
  if (!available.includes(group.value)) group.value = '全部'
}, { immediate: true })
const needle = computed(() => searchTerms(keyword.value))
const matches = computed(() => {
  const search = needle.value
  return search ? features.value.filter(item => search(item.name, item.group)) : features.value
})
const visible = computed(() => group.value === '全部' ? matches.value : matches.value.filter(item => item.group === group.value))
const canBroaden = computed(() => group.value !== '全部' && !!needle.value && matches.value.length > 0)
function availability(item: ModuleFeature) {
  if (item.lookup) return props.canLookup ? '' : '需工作台授权'
  return item.page ? '' : '待接入'
}
function open(item: ModuleFeature) {
  if (availability(item)) return
  if (item.lookup) emit('lookup', item.name)
  else if (item.page) emit('openPage', item.page)
}
function resetFilters() {
  if (!canBroaden.value) keyword.value = ''
  group.value = '全部'
}
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', tab === 'directory' ? 'mobile-workbench-directory' : 'mobile-business-account', appearance ? 'mobile-business-account--detail' : '', ...hostClasses]"
    :scroll-body-id="appearance ? 'module-appearance-body' : tab === 'mine' ? 'module-account-body' : 'module-home-body'" :reserve-bottom-nav="!appearance" protect-weixin-capsule>
    <template #header>
      <view class="module-frame">
        <MobileTopBar v-if="appearance" title="外观设置" capsule="always" show-back guard-system-back :back-action="closeSettings" />
        <MobileTopBar v-else :title="tab === 'directory' ? spec.title : '我的'" capsule="always" :mark-src="tab === 'directory' ? mark : undefined"
          show-menu menu-icon="menu" :menu-id="'root-menu-' + spec.code"
          :menu-label="returnAction ? '工作台操作' : '切换业务平台'" @menu="chooser = true" />
      </view>
    </template>
    <!-- #ifndef H5 -->
    <view style="position: relative; width: 100%">
    <!-- #endif -->
    <view v-if="!appearance && panels.directory.visible" class="module-frame module-content" role="main"
      :style="panels.directory.style" :aria-hidden="panels.directory.leaving">
      <!-- Keep the shadow in the directory column on ArkUI, as in the workspace. -->
      <!-- #ifndef APP-HARMONY -->
      <view class="search-section">
      <!-- #endif -->
        <MobileSearch v-model="keyword" liquid live name="module-features" label="搜索应用功能" placeholder="搜索应用功能" />
      <!-- #ifndef APP-HARMONY -->
      </view>
      <!-- #endif -->
      <MobileDirectoryTabs v-if="groups.length > 1" :items="groups" :selected="group" :compact="groups.length >= 5" label="功能分类" controls="module-features"
        @select="group = groups[$event]" />
      <view v-if="visible.length" id="module-features" class="tiles mobile-native-directory-grid"
        :class="{ 'tiles--four': visible.length === 4 }" role="region" :aria-label="spec.title + '功能'">
        <MobileAction v-for="item in visible" :key="item.name" class="tile mobile-native-directory-tile" wrap
          :class="{ 'mobile-workbench-entry--unavailable': !!availability(item) }"
          :aria-label="availability(item) ? item.name + '，' + availability(item) : item.name"
          :disabled="!!availability(item)" @click="open(item)">
          <view class="tile-icon mobile-native-directory-icon" aria-hidden="true">
            <MobileIcon :name="item.icon" size="22px" :tone="availability(item) ? 'muted' : 'accent'" />
          </view>
          <text class="tile-label mobile-native-directory-tile-label">{{ item.name }}</text>
          <text v-if="availability(item)" class="module-status">{{ availability(item) }}</text>
        </MobileAction>
      </view>
      <MobileEmptyState v-else-if="features.length" id="module-features" icon="search"
        :title="canBroaden ? '当前分类没有匹配的功能' : '没找到匹配的功能'"
        :action-label="canBroaden ? '在全部分类中搜索' : '查看全部功能'" @action="resetFilters" />
      <MobileEmptyState v-else icon="lock" title="暂无可访问的功能" />
    </view>
    <view v-if="appearance" class="module-frame mobile-content">
      <MobileAppearanceSettings show-mode :show-hint="false" :model-value="theme.preset" :persist-preset="theme.selectPreset" />
    </view>
    <view v-if="!appearance && panels.mine.visible" class="module-frame module-content" role="main"
      :style="panels.mine.style" :aria-hidden="panels.mine.leaving">
      <MobileAccountOverview :name="account?.name || spec.title" :detail="account?.detail" :avatar-url="account?.avatarUrl"
        initials :theme-name="currentTheme.name" :theme-color="currentTheme.color" :can-sign-out="!!onSignOut"
        appearance-label="外观设置" @appearance="openSettings" @sign-out="onSignOut?.()" />
    </view>
    <!-- #ifndef H5 -->
    </view>
    <!-- #endif -->
    <template #overlay>
      <MobileBottomNav v-if="!appearance" :active="tab" :items="nav" liquid in-place @navigate="navigate" />
      <MobileRootMenu v-model="chooser" :apps="apps" :active="spec.code" :load-apps="loadApps"
        :local-codes="localCodes" :on-return="returnAction" :on-appearance="openSettings" :empty-title="emptyTitle"
        :items="!returnAction && onWorkspaceLogin ? [{ id: 'login', label: '打开移动工作台', icon: 'work' }] : undefined"
        @select="id => { if (id === 'login') onWorkspaceLogin?.() }" @switch="switchApp" />
    </template>
  </MobileWorkspace>
</template>

<style scoped lang="scss">
.module-frame { box-sizing: border-box; width: 100%; max-width: var(--mobile-workspace-max-width, 560px); margin: 0 auto; }
.module-content { padding: 0 var(--mobile-workspace-inset, 16px) calc(var(--mobile-nav-height, 74px) + var(--mobile-space-5, 20px)); }
.tile-label { padding: 0 var(--mobile-space-1, 4px); }
/* #ifdef H5 */
.module-content { padding-inline: max(var(--mobile-workspace-inset), var(--mobile-safe-left), var(--mobile-safe-right)); }
.tile-label { text-wrap: balance; }
/* #endif */
.module-status { display: block; margin-top: 3px; color: var(--mobile-workspace-muted); font-size: var(--mobile-type-caption, 12px); line-height: 1.4; text-align: center; }
</style>
