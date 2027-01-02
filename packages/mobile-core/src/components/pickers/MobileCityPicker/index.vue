<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileControlRow from '../../forms/MobileControlRow/index.vue'
// #endif
import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
import { computed, getCurrentInstance, nextTick, ref, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobilePickerTrigger from '../MobilePickerTrigger/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import type { MobileCityOption, MobileDistrictOption } from '../../../utils/map/city-options'
import { getUserFacingErrorMessage } from '../../../utils/errors/supabase-errors'
import { UserFacingError } from '../../../utils/errors/user-facing-error'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{
  cities: readonly MobileCityOption[]
  districts?: readonly MobileDistrictOption[]
  depth?: 'city' | 'district'
  allowPartial?: boolean
  label: string
  field?: string
  placeholder?: string
  currentLabel?: string
  compact?: boolean
  clearable?: boolean
  disabled?: boolean
  locate?: () => Promise<string>
  locateLabel?: string
  locatedLabel?: string
}>()
const model = defineModel<string>({ default: '' })
const opened = ref(false), query = ref(''), keyword = ref(''), provinceId = ref(''), cityId = ref(''), locating = ref(false), locationError = ref(''), keyboardHeight = ref(0)
const triggerId = props.field || `mobile-city-${getCurrentInstance()?.uid}`
const listId = triggerId + '-options'
const scrollTarget = ref('')
// Changing level or filtering reuses the same sheet scrollport. Reset it
// after the new rows mount, including two consecutive trips to the top.
watch([provinceId, cityId, keyword], async (_, __, onCleanup) => {
  scrollTarget.value = ''
  if (!opened.value) return
  let current = true
  onCleanup(() => { current = false })
  await nextTick()
  if (current && opened.value) scrollTarget.value = listId
})
const districtMode = computed(() => props.depth === 'district')
const provinces = computed(() => [...new Map(props.cities.map(city => [city.provinceId,{ id: city.provinceId, name: city.province }])).values()])
// #ifdef APP && VUE3-VAPOR
const nativeProvinceRows = computed(() => provinces.value.filter((_, index) => index % 2 === 0).map((first, index) => ({ first, second: provinces.value[index * 2 + 1] })))
// #endif
const selected = computed(() => (districtMode.value ? props.districts?.find(item=>item.id===model.value) : undefined) || props.cities.find(city => city.id === model.value) || (props.allowPartial ? provinces.value.find(item=>`province-${item.id}`===model.value) : undefined))
const province = computed(() => provinces.value.find(item => item.id === provinceId.value))
const city = computed(() => props.cities.find(item=>item.id===cityId.value))
const matches = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  if (!term) return districtMode.value && cityId.value ? (props.districts||[]).filter(item=>item.cityId===cityId.value) : props.cities.filter(item => item.provinceId === provinceId.value)
  const cities=props.cities.filter(item => `${item.name} ${item.province}`.toLowerCase().includes(term))
  const districts=districtMode.value ? (props.districts||[]).filter(item=>item.name.toLowerCase().includes(term)) : []
  return [...new Map([...cities,...districts].map(item=>[item.id,item])).values()].sort((a,b) => Number(b.name.startsWith(term)) - Number(a.name.startsWith(term)))
})
const choices = computed(() => matches.value.slice(0,60))
let request = 0
watch(opened, open => {
  request++; locating.value = false; locationError.value = ''
  if (open) { query.value = ''; keyword.value = ''; provinceId.value = ''; cityId.value=''; keyboardHeight.value = 0 }
})
watch(keyword, () => { if (locating.value) { request++; locating.value = false } })
onHide(() => { opened.value = false })
function choose(id: string) { request++; model.value = id; opened.value = false }
function chooseOption(item:MobileCityOption){
 if(!districtMode.value || 'cityId' in item){choose(item.id);return}
 const children=(props.districts||[]).filter(district=>district.cityId===item.id)
 if(!children.length || children.length===1 && children[0]?.id===item.id){choose(item.id);return}
 request++;locating.value=false;provinceId.value=item.provinceId;cityId.value=item.id;query.value='';keyword.value=''
}
function back(){if(cityId.value)cityId.value='';else provinceId.value=''}
function browse(id: string) {
  request++; locating.value = false
  const cities = props.cities.filter(city => city.provinceId === id)
  if (cities.length === 1 && cities[0]) chooseOption(cities[0])
  else provinceId.value = id
}
async function locateCurrent() {
  if (!props.locate || locating.value) return
  const current = ++request
  locating.value = true; locationError.value = ''
  try {
    const id = await props.locate()
    if (current !== request || !opened.value) return
    if (!props.cities.some(city => city.id === id) && !props.districts?.some(item=>item.id===id)) throw new UserFacingError('无法识别所在地区，请手动选择。')
    choose(id)
  } catch (error) {
    if (current === request && opened.value) locationError.value = getUserFacingErrorMessage(error, '定位失败，请手动选择城市。')
  } finally { if (current === request) locating.value = false }
}
</script>
<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view class="mobile-city-picker" :class="{ 'is-compact': compact }">
    <MobilePickerTrigger :id="triggerId" :value="districtMode ? currentLabel || selected?.name : selected?.name || currentLabel" :placeholder="placeholder || (districtMode ? '选择省、市、区县' : '选择城市')" :compact="compact" :label="label" :expanded="opened" :disabled="(disabled) || undefined" :aria-controls="opened ? `${triggerId}-dialog` : undefined" @click="opened = true" />
    <MobileBottomSheet picker content-insets glass-controls :initial-snap="0.75" v-model="opened" :title="label" :close-label="districtMode ? '关闭地区选择' : '关闭城市选择'" :trigger-id="triggerId" :dialog-id="`${triggerId}-dialog`" :keyboard-height="keyboardHeight" :body-height="380" :body-scroll-target="scrollTarget" root-portal :z-index="180">
      <template #toolbar><MobileSearch liquid v-model="query" :name="`${triggerId}-search`" :label="districtMode ? '搜索地区' : '搜索城市'" :placeholder="districtMode ? '搜索省、市或区县' : '搜索城市或省份'" live :debounce="0" fit-keyboard :clear-focus-active="opened && !disabled" @search="keyword = $event" @keyboard="keyboardHeight = $event" /></template>
      <view :id="listId" class="mobile-city-picker__body">
        <MobileAction v-if="props.locate" class="mobile-action mobile-city-picker__locate" :disabled="(locating) || undefined" :aria-label="locating ? (districtMode ? '正在定位地区…' : '正在定位城市…') : locateLabel || (districtMode ? '定位当前地区' : '定位当前城市')" @click="locateCurrent" role="button" :tabindex="(locating) ? -1 : 0" :aria-disabled="!!((locating))" hover-class="mobile-action--pressed"><MobileIcon name="locate" size="20px" color="var(--mobile-workspace-accent, var(--tms-primary, #126f64))" /><view class="mobile-city-picker__name mobile-city-picker__name--locate"><text class="mobile-city-picker__label mobile-city-picker__label--locate">{{ locating ? (districtMode ? '正在定位地区…' : '正在定位城市…') : locateLabel || (districtMode ? '定位当前地区' : '定位当前城市') }}</text><text v-if="locatedLabel" class="mobile-city-picker__caption mobile-city-picker__caption--secondary">{{ locatedLabel }}</text></view></MobileAction>
        <text v-if="locationError" class="mobile-city-picker__message" role="alert">{{ locationError }}</text>
        <template v-if="!keyword.trim() && !provinceId">
          <view v-if="selected" class="mobile-city-picker__current"><text class="mobile-city-picker__caption mobile-city-picker__caption--current">当前选择</text><MobileAction class="mobile-action mobile-city-picker__city is-selected" :aria-label="`选择${selected.name}`" @click="choose(model)" role="button" tabindex="0" hover-class="mobile-action--pressed"><text class="mobile-city-picker__label mobile-city-picker__label--selected">{{ districtMode ? currentLabel || selected.name : selected.name }}</text><view class="mobile-city-picker__indicator"><MobileIcon name="check" size="20px" color="var(--mobile-workspace-accent, var(--tms-primary, #126f64))" /></view></MobileAction></view>
          <text class="mobile-city-picker__caption mobile-city-picker__caption--section">按省份选择</text>
          <view class="mobile-city-picker__provinces"><view v-for="(row, index) in nativeProvinceRows" :key="row.first.id" :class="{ 'mobile-city-picker__province-row--separated': index < nativeProvinceRows.length - 1 }"><MobileControlRow :has-action="!!row.second" :field-basis="128" :action-basis="128" :field-grow="1" :action-grow="1" :gap="8" :row-gap="4" stretch><MobileAction class="mobile-city-picker__province" @click="browse(row.first.id)"><text class="mobile-city-picker__label">{{ row.first.name }}</text></MobileAction><template #action><MobileAction class="mobile-city-picker__province" @click="row.second && browse(row.second.id)"><text class="mobile-city-picker__label">{{ row.second?.name }}</text></MobileAction></template></MobileControlRow></view></view>
        </template>
        <template v-else>
          <MobileAction v-if="!keyword.trim()" class="mobile-action mobile-city-picker__back" @click="back" role="button" tabindex="0" hover-class="mobile-action--pressed"><view class="mobile-city-picker__back-icon"><MobileIcon name="back" size="18px" color="var(--mobile-workspace-accent, var(--tms-primary, #126f64))" /></view><text class="mobile-city-picker__label mobile-city-picker__label--back">{{ city?.name || province?.name }} · {{ cityId ? '返回城市' : '返回省份' }}</text></MobileAction>
          <MobileAction v-if="districtMode && !keyword.trim() && (cityId || allowPartial && provinceId)" class="mobile-action mobile-city-picker__city" @click="choose(cityId || `province-${provinceId}`)" role="button" tabindex="0" hover-class="mobile-action--pressed"><text class="mobile-city-picker__label">只选择{{ city?.name || province?.name }}</text></MobileAction>
          <MobileAction v-for="item in choices" :key="item.id" class="mobile-action mobile-city-picker__city" :class="{ 'is-selected': item.id === model }" :aria-label="`选择${item.name}`" :aria-pressed="item.id === model" @click="chooseOption(item)" role="button" tabindex="0" hover-class="mobile-action--pressed"><view class="mobile-city-picker__name"><text class="mobile-city-picker__label" :class="{ 'mobile-city-picker__label--selected': item.id === model }">{{ item.name }}</text><text v-if="keyword.trim()" class="mobile-city-picker__caption mobile-city-picker__caption--secondary">{{ item.province }}{{ 'city' in item ? ' · '+item.city : '' }}</text></view><view v-if="item.id === model" class="mobile-city-picker__indicator"><MobileIcon name="check" size="20px" color="var(--mobile-workspace-accent, var(--tms-primary, #126f64))" /></view></MobileAction>
          <text v-if="!choices.length" class="mobile-city-picker__message" role="status">没有找到匹配地区，请换个名称。</text>
          <text v-if="matches.length > choices.length" class="mobile-city-picker__message" role="status">匹配城市较多，请补充城市名称。</text>
        </template>
      </view>
      <template v-if="clearable && (model || currentLabel)" #footer>
        <MobileAction variant="link" class="mobile-city-picker__clear" block @click="choose('')">
          <text class="mobile-city-picker__label mobile-city-picker__label--clear">清空城市</text>
        </MobileAction>
      </template>
    </MobileBottomSheet>
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <view class="mobile-city-picker" :class="{ 'is-compact': compact }">
    <MobilePickerTrigger :id="triggerId" :value="districtMode ? currentLabel || selected?.name : selected?.name || currentLabel" :placeholder="placeholder || (districtMode ? '选择省、市、区县' : '选择城市')" :compact="compact" :label="label" :expanded="opened" :disabled="(disabled) || undefined" :aria-controls="opened ? `${triggerId}-dialog` : undefined" @click="opened = true" />
    <MobileBottomSheet picker v-model="opened" :title="label" :close-label="districtMode ? '关闭地区选择' : '关闭城市选择'" :trigger-id="triggerId" :dialog-id="`${triggerId}-dialog`" :keyboard-height="keyboardHeight" :body-height="380" :body-scroll-target="scrollTarget" root-portal :z-index="180">
      <template #toolbar><MobileSearch liquid v-model="query" :name="`${triggerId}-search`" :label="districtMode ? '搜索地区' : '搜索城市'" :placeholder="districtMode ? '搜索省、市或区县' : '搜索城市或省份'" live :debounce="0" fit-keyboard @search="keyword = $event" @keyboard="keyboardHeight = $event" /></template>
      <view :id="listId" class="mobile-city-picker__body">
        <MobileAction variant="link" v-if="props.locate" class="mobile-action mobile-city-picker__locate" :disabled="(locating) || undefined" :aria-label="locating ? (districtMode ? '正在定位地区…' : '正在定位城市…') : locateLabel || (districtMode ? '定位当前地区' : '定位当前城市')" @click="locateCurrent"><MobileIcon name="locate" size="20px" /><view class="mobile-city-picker__name"><text class="mobile-city-picker__label mobile-city-picker__label--locate">{{ locating ? (districtMode ? '正在定位地区…' : '正在定位城市…') : locateLabel || (districtMode ? '定位当前地区' : '定位当前城市') }}</text><text v-if="locatedLabel" class="mobile-city-picker__caption">{{ locatedLabel }}</text></view></MobileAction>
        <text v-if="locationError" class="mobile-city-picker__message" role="alert">{{ locationError }}</text>
        <template v-if="!keyword.trim() && !provinceId">
          <view v-if="selected" class="mobile-city-picker__current"><text class="mobile-city-picker__caption mobile-city-picker__caption--current">当前选择</text><button class="mobile-action mobile-city-picker__city is-selected" :aria-label="`选择${selected.name}`" @click="choose(model)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><text class="mobile-city-picker__label mobile-city-picker__label--selected">{{ districtMode ? currentLabel || selected.name : selected.name }}</text><MobileIcon name="check" size="20px" /></button></view>
          <text class="mobile-city-picker__caption mobile-city-picker__caption--section">按省份选择</text>
          <view class="mobile-city-picker__provinces"><button v-for="item in provinces" :key="item.id" class="mobile-action mobile-city-picker__province" @click="browse(item.id)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><text class="mobile-city-picker__label">{{ item.name }}</text></button></view>
        </template>
        <template v-else>
          <button v-if="!keyword.trim()" class="mobile-action mobile-city-picker__back" @click="back" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="back" size="18px" /><text class="mobile-city-picker__label mobile-city-picker__label--back">{{ city?.name || province?.name }} · {{ cityId ? '返回城市' : '返回省份' }}</text></button>
          <button v-if="districtMode && !keyword.trim() && (cityId || allowPartial && provinceId)" class="mobile-action mobile-city-picker__city" @click="choose(cityId || `province-${provinceId}`)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><text class="mobile-city-picker__label">只选择{{ city?.name || province?.name }}</text></button>
          <button v-for="item in choices" :key="item.id" class="mobile-action mobile-city-picker__city" :class="{ 'is-selected': item.id === model }" :aria-label="`选择${item.name}`" :aria-pressed="item.id === model" @click="chooseOption(item)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><view class="mobile-city-picker__name"><text class="mobile-city-picker__label" :class="{ 'mobile-city-picker__label--selected': item.id === model }">{{ item.name }}</text><text v-if="keyword.trim()" class="mobile-city-picker__caption">{{ item.province }}{{ 'city' in item ? ' · '+item.city : '' }}</text></view><MobileIcon v-if="item.id === model" name="check" size="20px" /></button>
          <text v-if="!choices.length" class="mobile-city-picker__message" role="status">没有找到匹配地区，请换个名称。</text>
          <text v-if="matches.length > choices.length" class="mobile-city-picker__message" role="status">匹配城市较多，请补充城市名称。</text>
        </template>
      </view>
      <template v-if="clearable && (model || currentLabel)" #footer>
        <MobileAction variant="link" class="mobile-city-picker__clear" block @click="choose('')">
          <text class="mobile-city-picker__label mobile-city-picker__label--clear">清空城市</text>
        </MobileAction>
      </template>
    </MobileBottomSheet>
  </view>
  <!-- #endif -->
</template>
<style scoped>
.mobile-city-picker { min-width: 0; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-city-picker.is-compact { width: fit-content; max-width: 100%; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-city-picker.is-compact { align-self: flex-start; flex-shrink: 1; }
/* #endif */
.mobile-city-picker__body { padding: 0 16px 16px; color: var(--mobile-workspace-ink,var(--tms-text)); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-city-picker__body {
  padding-left: var(--sheet-left, 16px);
  padding-right: var(--sheet-right, 16px);
}
/* #endif */
.mobile-city-picker__locate.mobile-action { display: flex; align-items: center;
/* #ifndef APP && VUE3-VAPOR */
--mobile-action-link-height: 52px;
gap: 10px;
/* #endif */
 min-height: 52px; width: 100%; padding: 10px 12px; color: var(--mobile-workspace-accent,var(--tms-primary)); text-align: left; font-size: var(--mobile-type-action, 1rem); }
.mobile-city-picker__caption { display: block; color: var(--mobile-workspace-muted,var(--tms-muted)); font-size: var(--mobile-type-label, .8125rem); line-height: 1.5; }
.mobile-city-picker__caption--section { padding: 12px; }
.mobile-city-picker__current { padding: 8px 0; }
.mobile-city-picker__caption--current { padding: 0 12px 8px; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-city-picker__provinces { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,8rem),1fr));
/* #ifndef APP && VUE3-VAPOR */
gap: 4px 8px;
/* #endif */
 }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-city-picker__provinces { display: flex; flex-direction: column; }
.mobile-city-picker__province-row--separated { margin-bottom: 4px; }
/* #endif */
.mobile-city-picker__province.mobile-action { display: flex; align-items: center; justify-content: flex-start; width: 100%; min-height: 48px; padding: 10px 12px; text-align: left; font-size: var(--mobile-type-body, 1rem); line-height: 1.5; }
.mobile-city-picker__city.mobile-action { display: flex; align-items: center; justify-content: space-between;
/* #ifndef APP && VUE3-VAPOR */
gap: 12px;
/* #endif */
 min-height: 52px; width: 100%; padding: 10px 12px; border-bottom: 1px solid var(--mobile-workspace-line,var(--tms-line)); text-align: left; font-size: var(--mobile-type-body, 1rem); line-height: 1.45; }
.mobile-city-picker__city.is-selected { border-radius: 10px; color: var(--mobile-workspace-accent,var(--tms-primary)); background: var(--tms-primary-soft); font-weight: 600; }
.mobile-city-picker__name { display: flex; flex-direction: column;
/* #ifndef APP && VUE3-VAPOR */
gap: 2px;
/* #endif */
 min-width: 0;
/* #ifndef APP && VUE3-VAPOR */
overflow-wrap: anywhere;
/* #endif */
 }
.mobile-city-picker__back.mobile-action { display: flex; align-items: center;
/* #ifndef APP && VUE3-VAPOR */
gap: 8px;
/* #endif */
 min-height: 48px; width: 100%; padding: 8px 12px; color: var(--mobile-workspace-accent,var(--tms-primary)); text-align: left; font-size: var(--mobile-type-label, .875rem); }
.mobile-city-picker__message { display: block; padding: 8px 12px; color: var(--mobile-workspace-muted,var(--tms-muted)); font-size: var(--mobile-type-label, .875rem); line-height: 1.5;
/* #ifndef APP && VUE3-VAPOR */
overflow-wrap: anywhere;
/* #endif */
 }
.mobile-city-picker__clear.mobile-action { min-height: 48px; width: 100%; color: var(--mobile-workspace-accent,var(--tms-primary)); font-size: var(--mobile-type-action, 1rem); }
/* #ifndef APP && VUE3-VAPOR */
.mobile-city-picker__clear.mobile-action { --mobile-action-link-height: 48px; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-city-picker__locate, .mobile-city-picker__city, .mobile-city-picker__back, .mobile-city-picker__province { flex-direction: row; }
.mobile-city-picker__locate.mobile-action { min-height: 32px; justify-content: center; }
.mobile-city-picker__city.mobile-action { min-height: 31px; }
.mobile-city-picker__province.mobile-action { min-height: 28px; }
.mobile-city-picker__back.mobile-action { min-height: 32px; }
.mobile-city-picker__clear.mobile-action { align-items: center; justify-content: center; min-height: 48px; padding: 0; }
.mobile-city-picker__city .mobile-city-picker__name { flex: 1; }
.mobile-city-picker__name--locate { flex-shrink: 1; margin-left: 10px; }
.mobile-city-picker__name--locate .mobile-city-picker__caption { font-weight: 700; }
.mobile-city-picker__caption--secondary { margin-top: 2px; }
.mobile-city-picker__indicator { width: 20px; height: 20px; flex-shrink: 0; margin-left: 12px; align-items: center; justify-content: center; }
.mobile-city-picker__back-icon { width: 18px; height: 18px; flex-shrink: 0; margin-right: 8px; align-items: center; justify-content: center; }
.mobile-city-picker__label { flex-shrink: 1; font-size: var(--mobile-type-body, 16px); color: var(--mobile-workspace-ink, var(--tms-text, #172033)); line-height: 1.45; }
.mobile-city-picker__label--selected { font-weight: 600; color: var(--mobile-workspace-accent, var(--tms-primary, #126f64)); }
.mobile-city-picker__label--locate, .mobile-city-picker__label--clear { font-size: var(--mobile-type-action, 16px); color: var(--mobile-workspace-accent, var(--tms-primary, #126f64)); }
.mobile-city-picker__label--locate, .mobile-city-picker__label--clear { font-weight: 700; line-height: 1.25; }
.mobile-city-picker__label--back { font-size: var(--mobile-type-label, 14px); color: var(--mobile-workspace-accent, var(--tms-primary, #126f64)); }
.mobile-city-picker__caption, .mobile-city-picker__message { font-size: var(--mobile-type-label, 13px); line-height: 1.5; color: var(--mobile-workspace-muted, #66738a); }
/* #endif */
</style>
