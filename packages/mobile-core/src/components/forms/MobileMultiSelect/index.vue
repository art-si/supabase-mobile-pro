<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobilePickerTrigger from '../../pickers/MobilePickerTrigger/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import MobileTree from '../../directory/MobileTree/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileListFooter from '../../feedback/MobileListFooter/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import { useLocalList } from '../../../composables/lists/local-list'
import { useOptionReload } from '../../../composables/lists/option-reload'
import { searchTerms } from '../../../utils/forms/search-terms'

const props=defineProps<{
  options:readonly {id:string;name:string}[]
  label:string
  field:string
  disabled?:boolean
  reloadOptions?:()=>Promise<void>
}>()
const model=defineModel<string[]>({required:true})
const opened=ref(false), query=ref(''), keyboard=ref(0)
const { reloading, reloadError, reload } = useOptionReload(opened, props)
const { rows, more, append, autoKey } = useLocalList(() => {
  if (!opened.value) return []
  const match = searchTerms(query.value)
  return match ? props.options.filter(item => match(item.name)) : props.options
}, 32)
const nodes=computed(()=>rows.value.map(item=>({id:item.id,label:item.name})))
const caption=computed(()=>props.options.filter(o=>model.value.includes(o.id)).map(o=>o.name).join('、'))
function toggle(id:string){
  if(!props.disabled)model.value=model.value.includes(id)?model.value.filter(key=>key!==id):[...model.value,id]
}
watch(opened,open=>{if(!open){query.value='';keyboard.value=0}})
</script>
<template>
  <MobilePickerTrigger :id="field" :value="caption" :label="label" :placeholder="'请选择'+label" :expanded="opened" :disabled="disabled" @click="opened=true" />
  <MobileBottomSheet picker v-model="opened" :title="label" :close-label="'关闭'+label" :trigger-id="field" :keyboard-height="keyboard"
    root-portal :tall="options.length>7" :body-height="options.length>7 || reloadError ? undefined : Math.max(options.length,1)*56 + 4" glass-controls
    :refreshable="!!reloadOptions" :refreshing="reloading" @refresh="reload" @reach-bottom="append">
    <template #toolbar>
      <MobileSearch v-model="query" :name="field+'-search'" :label="'搜索'+label" :placeholder="'搜索'+label" liquid live fit-keyboard @keyboard="keyboard=$event" />
    </template>
    <MobileLoadError v-if="reloadError" inline title="选项未能刷新" message="请重试。" @retry="reload" />
    <MobileTree :nodes="nodes" :label="label" :selected-ids="model" :query="query" @select="toggle">
      <template #empty><MobileEmptyState icon="search" title="没有匹配的选项" density="compact" /></template>
    </MobileTree>
    <MobileListFooter v-if="more" auto-load can-load-more :count="rows.length" :auto-load-key="autoKey" @more="append" />
    <template #footer>
      <view class="mobile-multi-select__actions">
        <MobileAction variant="link" :disabled="disabled||!model.length" @click="model=[]">清空</MobileAction>
        <MobileAction class="mobile-multi-select__done" tone="primary" @click="opened=false">完成（{{ model.length }}）</MobileAction>
      </view>
    </template>
  </MobileBottomSheet>
</template>
<style scoped>
.mobile-multi-select__actions { display:flex; flex-direction:row; align-items:center; --mobile-action-primary-radius:24px; }
.mobile-multi-select__done { flex:1; margin-left:12px; }
</style>
