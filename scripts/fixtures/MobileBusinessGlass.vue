<script setup lang="ts">
// Standalone regression page. No application routes, user records or remote calls.
import { ref } from 'vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileToolButton from '@mobile-core/components/MobileToolButton.vue'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileGlassMenu from '@mobile-core/components/MobileGlassMenu.vue'
import MobileGlassDisclosure from '@mobile-core/components/MobileGlassDisclosure.vue'
import MobileNumberField from '@mobile-core/components/MobileNumberField.vue'
import MobileDateField from '@mobile-core/components/MobileDateField.vue'
import MobileTimePicker from '@mobile-core/components/MobileTimePicker.vue'
import MobilePickerTrigger from '@mobile-core/components/MobilePickerTrigger.vue'
import MobileField from '@mobile-core/components/MobileField.vue'
import MobileCityPicker from '@mobile-core/components/MobileCityPicker.vue'
import MobileIconPicker from '@mobile-core/components/MobileIconPicker.vue'
import MobileGlassSwitch from '@mobile-core/components/MobileGlassSwitch.vue'
import MobileGlassCard from '@mobile-core/components/MobileGlassCard.vue'
import MobileEmptyState from '@mobile-core/components/MobileEmptyState.vue'
import MobileLoadError from '@mobile-core/components/MobileLoadError.vue'
import MobileListFooter from '@mobile-core/components/MobileListFooter.vue'
import MobileAuthProviders from '@mobile-core/components/MobileAuthProviders.vue'
import MobileEvidence from '@mobile-core/components/MobileEvidence.vue'
import MobileMediaUploader from '@mobile-core/components/MobileMediaUploader.vue'
import type { MediaUploadEntry } from '@mobile-core/media-upload'
import MobileAssistantShortcuts from '@mobile-core/components/MobileAssistantShortcuts.vue'
import MobileAppearanceMode from '@mobile-core/components/MobileAppearanceMode.vue'
import { useDisplaySettings } from '@mobile-core/display-settings'
import { showMobileNotice } from '@mobile-core/mobile-notice'

const display = useDisplaySettings()
const quantity = ref('1')
const menu = ref(false)
const expanded = ref(false)
const pending = ref(false)
const events = ref(0)
const title = '可展开的详细说明 · 检查长标题换行与点击区域'
function record() {
  events.value++
  showMobileNotice({ title:'已更新列表', kind:'success' })
}

// Mount the media cases on demand so the existing list checks keep their original controls.
const mediaVisible = ref(false)
const inlineSvg = (box: string, shapes: string) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '">' + shapes + '</svg>')
const person = inlineSvg('0 0 24 24', '<circle cx="12" cy="7" r="5"/><path d="M2 22a10 9 0 0 1 20 0Z"/>')
const company = inlineSvg('0 0 24 24', '<path fill-rule="evenodd" d="M3 2h18v20H3zM6 5v4h4V5zm8 0v4h4V5zm-8 7v4h4v-4zm8 0v4h4v-4z"/>')
const providers = [
  { key:'person', label:'单人图标', iconSrc:person },
  { key:'disabled', label:'已停用', iconSrc:company, disabled:true },
  { key:'building', label:'建筑图标', iconSrc:company },
  { key:'fallback', label:'无图标', iconSrc:'' }
]
const providerCount = ref(0)
const providerKey = ref('')
const busyKey = ref('')
function chooseProvider(key: string) {
  providerKey.value = busyKey.value = key
  providerCount.value++
  setTimeout(() => { busyKey.value = '' }, 500)
}
const landscape = (sky: string, ground: string) => inlineSvg('0 0 400 300',
  '<path fill="' + sky + '" d="M0 0h400v300H0z"/><circle cx="306" cy="77" r="43" fill="#fff5cc"/>' +
  '<path fill="' + ground + '" d="M0 211 130 60l99 135 72-59 99 75v89H0z"/>')
const morning = landscape('#b5dcef', '#236e69')
const evening = landscape('#efa670', '#493d74')
const gallery = ref([morning, evening, 'data:image/png;base64,AA=='])
const uploads = ref<MediaUploadEntry[]>([
  { key:'retry', path:morning, error:'连接已断开', busy:false, retryable:true },
  { key:'login', path:evening, error:'登录已过期', busy:false, needsLogin:true }
])
const uploadCount = ref(0)
const loginCount = ref(0)
async function uploadLocally(path: string) {
  uploadCount.value++
  return { id:'local-image', path, width:400, height:300 }
}
function localError() { return '上传未完成' }

// ?pickers=1 adds only the launcher. Other previews keep the same controls and scroll range.
const pickerTest = new URLSearchParams(window.location.search).get('pickers') === '1'
const pickerVisible = ref(false)
const selectedDay = ref('')
const selectedTime = ref('')
const timeVisible = ref(false)
const city = ref('')
const cities = [
  { id:'wuhan', name:'武汉市', provinceId:'hb', province:'湖北省' },
  { id:'shiyan', name:'十堰市', provinceId:'hb', province:'湖北省' },
  { id:'changsha', name:'长沙市', provinceId:'hn', province:'湖南省' }
]
const locationRequests = ref(0)
async function selectFirstCity() {
  locationRequests.value++
  // Let the control test release the pending selection after dismissal.
  if (new URLSearchParams(window.location.search).has('holdLocation')) {
    await new Promise<void>(resolve => {
      window.addEventListener('fixture-location-reply', () => resolve(), { once: true })
    })
  } else {
    await new Promise(resolve => setTimeout(resolve, 650))
  }
  return cities[0].id
}
// Keep the icon field out of the picker, media and list regression layouts.
const iconFieldTest = new URLSearchParams(window.location.search).get('iconField') === '1'
const iconLabel = '为常用快捷入口选择一个图标，长标题需要在窄屏和大字号下保持可读'
const selectedIcon = ref('home')
const iconOptions = [
  { id:'home', name:'首页' },
  { id:'search', name:'搜索' },
  { id:'location', name:'定位' },
  { id:'message', name:'消息' },
  { id:'box', name:'带有较长文字说明的盒子图标，用于检查选项换行和点击范围' },
]
const iconSelections = ref(0)
const iconClears = ref(0)
const alertsEnabled = ref(false)
const switchChanges = ref(0)
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page','appearance-host','appearance-indigo']"
    scroll-body-id="business-glass-preview" workbench-preset="indigo">
    <view class="controls">
      <view v-if="iconFieldTest" id="icon-case">
        <MobileField field="picker-icon" :label="iconLabel">
          <MobileIconPicker v-model="selectedIcon" field="picker-icon" :label="iconLabel" :page-size="4"
            :options="iconOptions" clearable @select="iconSelections++" @clear="iconClears++" />
        </MobileField>
        <text id="icon-result" role="status">{{ selectedIcon || '未选图标' }} / {{ iconSelections }} / {{ iconClears }}</text>
      </view>
      <view class="row">
        <MobileToolButton icon="refresh" label="刷新" :loading="pending" @click="record" />
        <MobileToolButton icon="menu" label="列表操作" icon-only :expanded="menu" @click="menu=true" />
        <MobileAction glass-material="clear" variant="link" tone="danger" @click="pending=!pending">停用</MobileAction>
        <MobileAction glass-material="clear" variant="link" @click="display?.update({glass:display.settings.glass === '无' ? '标准' : '无'})">切换玻璃</MobileAction>
      </view>
      <MobileNumberField v-model="quantity" field="qty" label="数量" :min="0" :max="2" />
      <text id="result" role="status">{{ quantity }} / {{ events }}</text>
      <MobileGlassDisclosure v-model="expanded" :title="title">
        <template #heading>
          <view class="heading"><text>{{ title }}</text><text>{{ expanded ? '已展开' : '已收起' }}</text></view>
        </template>
        <text>详细说明已展开</text>
      </MobileGlassDisclosure>
      <MobileGlassDisclosure title="控件信息" subtitle="查看交互方式"><text>点击标题可以展开或收起</text></MobileGlassDisclosure>
      <MobileAssistantShortcuts :items="[{key:'a',icon:'home',label:'首页'},{key:'b',icon:'search',label:'查找'}]" @select="record" />
      <MobileGlassCard framed>
        <MobileEmptyState title="未找到匹配记录" action-label="清除筛选" @action="record" />
      </MobileGlassCard>
      <MobileLoadError message="读取失败，请检查网络连接。" @retry="record" />
      <MobileListFooter :can-load-more="true" :count="2" @more="record" />
      <MobileAction v-if="!mediaVisible" id="open-media" glass-material="clear" variant="link" :loading="pending" @click="mediaVisible=true">查看授权与附件</MobileAction>
      <view v-else id="media-cases">
        <MobileAuthProviders :items="providers" :busy-key="busyKey" @select="chooseProvider" />
        <text id="media-auth-result" role="status">授权 {{ providerCount }} {{ providerKey }}</text>
        <view id="media-gallery">
          <MobileEvidence :images="gallery" label="凭证" hide-add-button @remove="gallery.splice($event, 1)" />
        </view>
        <view id="media-upload">
          <MobileMediaUploader v-model="uploads" scope="control-preview" hide-add-button :upload-image="uploadLocally"
            :error-text="localError" @login="loginCount++" />
        </view>
        <text id="media-upload-result" role="status">重试 {{ uploadCount }} · 登录 {{ loginCount }}</text>
      </view>
      <template v-if="pickerTest">
        <MobileAction id="open-pickers" glass-material="clear" variant="link" :aria-expanded="pickerVisible"
          :aria-controls="pickerVisible ? 'picker-cases' : undefined" @click="pickerVisible=!pickerVisible">
          {{ pickerVisible ? '收起选择器' : '展开选择器' }}
        </MobileAction>
        <view v-if="pickerVisible" id="picker-cases">
          <MobileDateField v-model="selectedDay" field="picker-day" label="日期" clearable />
          <MobileField field="picker-time" label="时间">
            <MobilePickerTrigger id="picker-time" label="时间" indicator="time" :value="selectedTime"
              :expanded="timeVisible" :aria-controls="timeVisible ? 'picker-time-dialog' : undefined" @click="timeVisible = true" />
          </MobileField>
          <MobileTimePicker v-model="selectedTime" v-model:visible="timeVisible" title="时间" trigger-id="picker-time" />
          <MobileField field="picker-city" label="城市">
            <MobileCityPicker v-model="city" field="picker-city" label="城市" :cities="cities" :locate="selectFirstCity"
              locate-label="选中列表首项" located-label="控件预览，不读取设备位置" clearable />
          </MobileField>
          <MobileGlassSwitch v-model="alertsEnabled" label="提醒" @update:model-value="switchChanges++" />
          <text id="picker-result" role="status">{{ selectedDay || '未选日期' }} / {{ city || '未选城市' }} / {{ locationRequests }}</text>
          <text id="switch-result" role="status">{{ alertsEnabled ? '开启' : '关闭' }} / {{ switchChanges }}</text>
        </view>
      </template>
    </view>
    <template #overlay>
      <MobileGlassMenu v-model="menu" trigger-id="list-menu" mode="sheet" label="列表操作"
        :items="[{id:'refresh',label:'刷新列表',icon:'refresh'}]" @select="record">
        <MobileAppearanceMode />
      </MobileGlassMenu>
    </template>
  </MobileWorkspace>
</template>

<style scoped>
.controls { display:flex; flex-direction:column; gap:16px; padding:16px 16px 40px; }
.row { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
.heading { display:flex; flex-direction:column; min-width:0; overflow-wrap:anywhere; text-align:left; }
#media-cases { display:flex; flex-direction:column; min-width:0; gap:16px; }
#picker-cases { display:flex; flex-direction:column; min-width:0; gap:12px; }
</style>
