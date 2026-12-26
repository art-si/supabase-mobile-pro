<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import MobileAction from './MobileAction.vue'
import MobileToolButton from './MobileToolButton.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileTree from './MobileTree.vue'
import MobileSearch from './MobileSearch.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import type {MobileTreeNode} from '../mobile-tree'

defineOptions({options:{virtualHost:true,styleIsolation:'apply-shared'}})
const props=defineProps<{nodes:MobileTreeNode[];label:string;action:string;busy:boolean;disabled:boolean}>()
const open=defineModel<boolean>({required:true})
const emit=defineEmits<{review:[ids:string[]]}>()
const ids=ref<string[]>([]),keyword=ref(''),keyboard=ref(0)
watch(open,()=>{ids.value=[];keyword.value='';keyboard.value=0})
watch(()=>props.nodes,()=>{if(!props.busy)open.value=false})
const available=computed(()=>props.nodes.filter(node=>!node.disabled).map(node=>node.id))
const all=computed(()=>available.value.length>0&&ids.value.length===available.value.length)
function selectAll(){
  if(!props.busy&&!props.disabled)ids.value=all.value?[]:[...available.value]
}
function select(key:string){
  if(props.busy||props.disabled)return
  ids.value=ids.value.includes(key)?ids.value.filter(id=>id!==key):[...ids.value,key]
}
function review(){
  if(!props.busy&&!props.disabled&&ids.value.length)emit('review',[...ids.value])
}
</script>
<template>
  <MobileBottomSheet v-model="open" :title="'选择'+label" :busy="busy" :keyboard-height="keyboard" close-label="关闭批量选择" tall root-portal glass-controls>
    <template #toolbar>
      <MobileSearch v-model="keyword" name="batch-search" :label="'搜索'+label" placeholder="在已加载记录中搜索" live liquid fit-keyboard @keyboard="keyboard=$event" />
      <view class="batch-toolbar">
        <text class="batch-total" role="status">已选 {{ ids.length }} / {{ available.length }}</text>
        <MobileToolButton v-if="!keyword.trim()" icon="ui-checks" tone="accent" :disabled="busy||disabled||!available.length" @click="selectAll"
          :label="all?'取消全选':'全选已加载的 '+available.length+' 条'" :caption="all?'取消全选':'全选'" />
      </view>
    </template>
    <view class="batch-list">
      <MobileTree :nodes="nodes" :selected-ids="ids" :initial-depth="1" :query="keyword" :label="'选择'+label" @select="select">
        <template #empty><MobileEmptyState icon="search" density="compact" :title="keyword.trim()?'没有匹配的记录':'暂无可选记录'" /></template>
      </MobileTree>
    </view>
    <template #footer>
      <MobileAction class="batch-review" :class="{'batch-review--active':ids.length&&!busy&&!disabled}" variant="plain" block
        :disabled="!ids.length||busy||disabled" @click="review">
        <text class="batch-label" :class="{'batch-label--active':ids.length&&!busy&&!disabled}">{{ action }}所选（{{ ids.length }}）</text>
      </MobileAction>
    </template>
    <template #overlay><slot name="overlay" /></template>
  </MobileBottomSheet>
</template>
<style scoped>
.batch-toolbar { display:flex; flex-direction:row; align-items:center; justify-content:space-between; min-height:44px; }
.batch-total { font-size:var(--mobile-type-label,13px); color:var(--mobile-workspace-muted); }
.batch-list { padding:var(--mobile-space-3,12px); }
.batch-review.mobile-action { display:flex; justify-content:center; align-items:center; border-radius:var(--mobile-pill-radius,999px); min-height:48px; background-color:var(--mobile-workspace-canvas); }
.batch-review--active.mobile-action { background-color:var(--mobile-workspace-surface); border:var(--mobile-hairline,1px) solid var(--mobile-workspace-line); }
.batch-label { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-body,16px); font-weight:var(--mobile-font-semibold,600); }
.batch-label--active { color:var(--tms-red-strong,var(--mobile-action-danger,#b42331)); }
</style>
