<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { buildMobileTree, mobileTreeAncestors, type MobileTreeNode } from '../../../utils/data/collections/mobile-tree'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import type { MobileIconName } from '../../../assets/icons/icons'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import MobileTreePanel from '../MobileTreePanel/index.vue'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
const props=defineProps<{
  title?:string; icon?:MobileIconName; nodes:readonly MobileTreeNode[]; selectedId?:string; allLabel?:string
  loading?:boolean; error?:string; disabled?:boolean; placeholder?:string; keepOpenIds?:readonly string[]
}>()
const emit=defineEmits<{select:[id:string];request:[]}>()
const wide=ref(false)
const panelHeight=ref('400px')
const opened=ref(false)
const keyboard=ref(0)
const keyword=ref('')
const split=computed(()=>Boolean(props.title && wide.value))
const path=computed(()=>{
  if (!props.selectedId) return props.allLabel || ''
  const tree=buildMobileTree(props.nodes)
  return [...mobileTreeAncestors(tree,props.selectedId).reverse(),props.selectedId]
    .map(id=>tree.byId.get(id)?.label).filter(Boolean).join(' / ')
})
function measure() {
  const { windowWidth, windowHeight } = uni.getWindowInfo()
  panelHeight.value=Math.round(windowHeight*0.70)+'px'
  wide.value=windowWidth>=760 && windowHeight>=500
}
onMounted(()=>{measure(); uni.onWindowResize?.(measure)})
onBeforeUnmount(()=>uni.offWindowResize?.(measure))
watch([split,()=>props.title],()=>{
  opened.value=false
  keyword.value=''
  if(split.value)emit('request')
})
watch(opened,value=>{ if(!value){keyboard.value=0;keyword.value=''} })
function show(){
  if(props.disabled)return
  opened.value=true
  emit('request')
}
function pick(id:string) {
  if(props.disabled)return
  if(!props.keepOpenIds?.includes(id))opened.value=false
  emit('select',id)
}
defineExpose({ close:()=>{opened.value=false}, show })
</script>

<template>
  <view class="tree-workspace" :class="{'tree-workspace--split':split}">
    <view v-if="title" class="tree-workspace__side" :class="{'tree-workspace__side--wide':split}">
      <template v-if="split">
        <text class="tree-workspace__heading" role="heading" aria-level="2">{{ title }}</text>
        <view class="tree-workspace__search">
          <MobileSearch v-model="keyword" name="tree-panel-search" :label="'搜索'+title" :placeholder="placeholder || '搜索'+title" liquid live fit-keyboard />
        </view>
        <scroll-view scroll-y direction="vertical" class="tree-workspace__scroll" :style="{height:panelHeight}">
          <MobileTreePanel :title="title" :nodes="nodes" :selected-id="selectedId" :all-label="allLabel" :loading="loading"
            :error="error" :disabled="disabled" :keyword="keyword" @select="pick" @retry="emit('request')">
            <template #actions><slot name="actions" /></template>
            <template #default><slot name="tools" /></template>
          </MobileTreePanel>
        </scroll-view>
      </template>
      <MobileAction v-else id="tree-workspace-open" variant="row" glass-material="clear" class="tree-workspace__open" wrap
        :disabled="disabled" :aria-label="title" :aria-expanded="opened" @click="show">
        <MobileIcon :name="icon||'folder2'" size="19px" tone="accent" color="var(--mobile-workspace-accent)" />
        <text class="tree-workspace__title">{{ title }}</text>
        <text class="tree-workspace__path">{{ path }}</text>
        <MobileIcon name="chevron-down" size="14px" tone="muted" color="var(--mobile-workspace-muted)" />
      </MobileAction>
    </view>
    <view class="tree-workspace__main" :class="{'tree-workspace__main--split':split}">
      <slot />
    </view>
    <MobileBottomSheet v-if="title && !split" v-model="opened" :title="title" :close-label="'关闭'+title" trigger-id="tree-workspace-open"
      :keyboard-height="keyboard" root-portal tall glass-controls>
      <template #toolbar>
        <MobileSearch v-model="keyword" name="tree-panel-search" :label="'搜索'+title" :placeholder="placeholder || '搜索'+title"
          liquid live fit-keyboard @keyboard="keyboard=$event" />
      </template>
      <MobileTreePanel v-if="opened" :title="title" :nodes="nodes" :selected-id="selectedId" :all-label="allLabel"
        :loading="loading" :error="error" :disabled="disabled" :keyword="keyword"
        @select="pick" @retry="emit('request')">
        <template #actions><slot name="actions" /></template>
        <template #default><slot name="tools" /></template>
      </MobileTreePanel>
    </MobileBottomSheet>
  </view>
</template>

<style scoped lang="scss">
@use '../../../styles/layout/native-layout' as native-layout;
.tree-workspace,.tree-workspace__side,.tree-workspace__main { display:flex; flex-direction:column; min-width:0; box-sizing:border-box; }
.tree-workspace { width:100%; }
.tree-workspace--split { flex-direction:row; align-items:flex-start; }
.tree-workspace__side { background-color:var(--mobile-workspace-surface); border-radius:var(--mobile-workspace-card-radius); margin-bottom:var(--mobile-space-3); }
.tree-workspace__side--wide { width:32%; margin-right:var(--mobile-space-4); }
.tree-workspace__main--split { flex:1; }
.tree-workspace__heading,.tree-workspace__title { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-body); font-weight:var(--mobile-font-semibold); line-height:1.45; }
.tree-workspace__search { padding:var(--mobile-space-2) var(--mobile-space-3) 0; }
.tree-workspace__heading { padding:var(--mobile-space-3) var(--mobile-space-4) 0; }
.tree-workspace__open.mobile-action { display:flex; flex-direction:row; align-items:center; width:100%; min-height:var(--mobile-touch-min,44px); padding:var(--mobile-space-3); border-radius:var(--mobile-workspace-card-radius, 24px); }
/* #ifdef APP && VUE3-VAPOR */
// The trigger owns 12px above and below its label on every platform.
.tree-workspace__open.mobile-action {
  min-height: native-layout.inset-minimum(44px, 24px);
}
/* #endif */
.tree-workspace__title { margin-left:var(--mobile-space-2); }
.tree-workspace__path { flex:1; min-width:0; margin:0 var(--mobile-space-2); color:var(--mobile-workspace-muted); text-align:right; font-size:var(--mobile-type-label); line-height:1.45; overflow-wrap:anywhere; }
/* #ifdef H5 */
.tree-workspace__open.mobile-action[aria-disabled="true"] {
  --mobile-glass-disabled-opacity: 1;
  background-color:transparent;
  color:var(--mobile-workspace-muted);
}
.tree-workspace__open[aria-disabled="true"] .tree-workspace__title { color:var(--mobile-workspace-muted); }
.tree-workspace__side--wide { position:sticky; top:var(--mobile-space-2); }
/* #endif */
</style>
