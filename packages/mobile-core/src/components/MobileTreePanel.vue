<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileToolButton from './MobileToolButton.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileLoadError from './MobileLoadError.vue'
import MobileListSkeleton from './MobileListSkeleton.vue'
import MobileTree from './MobileTree.vue'
import type { MobileTreeNode } from '../mobile-tree'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
const props = defineProps<{
  title:string; nodes:readonly MobileTreeNode[]; selectedId?:string; allLabel?:string
  loading?:boolean; error?:string; keyword:string; disabled?:boolean
}>()
const emit = defineEmits<{select:[id:string]; retry:[]}>()
const expansion = ref(0)
const branches = computed(() => props.nodes.some(node=>node.parentId))
function toggleAll() {
  expansion.value = expansion.value > 0 ? -expansion.value : 1 - expansion.value
}
</script>

<template>
  <view class="tree-panel">
    <view class="tree-panel__actions">
      <MobileToolButton v-if="allLabel" :icon="selectedId?'folder2':'check-circle-fill'" :label="allLabel"
        :pressed="!selectedId" :disabled="disabled" @click="emit('select','')" />
      <view class="tree-panel__end">
        <MobileToolButton v-if="branches && !keyword.trim()" :icon="expansion>0?'arrows-collapse':'arrows-expand'"
          :label="expansion>0?'全部收起':'全部展开'" @click="toggleAll" />
        <slot name="actions" />
      </view>
    </view>
    <slot />
    <MobileLoadError v-if="error" :title="title+'加载失败'" :message="error" @retry="emit('retry')" />
    <MobileListSkeleton v-else-if="loading" leading="tree" :label="'正在读取'+title" />
    <MobileTree v-else :initial-depth="nodes.length>500?0:1" :nodes="nodes" :selected-id="selectedId" :query="keyword" :label="title" :expansion="expansion"
      @select="emit('select',$event)">
      <template #empty><MobileEmptyState icon="search" density="compact" :title="keyword.trim()?'没有匹配的节点':'暂无可选节点'" /></template>
    </MobileTree>
  </view>
</template>

<style scoped>
.tree-panel { display:flex; flex-direction:column; min-width:0; padding:0 var(--mobile-space-3,12px) var(--mobile-space-3,12px); }
.tree-panel__actions { display:flex; flex-direction:row; align-items:center; justify-content:space-between; flex-wrap:wrap; }
.tree-panel__end { display:flex; flex-direction:row; align-items:center; }
</style>
