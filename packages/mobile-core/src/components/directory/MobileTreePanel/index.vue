<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileToolButton from '../../actions/MobileToolButton/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import MobileListSkeleton from '../../feedback/MobileListSkeleton/index.vue'
import MobileTree from '../MobileTree/index.vue'
import type { MobileTreeNode } from '../../../utils/data/collections/mobile-tree'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
const props = defineProps<{
  title:string; nodes:readonly MobileTreeNode[]; selectedId?:string; allLabel?:string
  loading?:boolean; error?:string; keyword:string; disabled?:boolean
}>()
const emit = defineEmits<{select:[id:string]; retry:[]}>()
const expansion = ref(0)
const allExpanded = ref(false)
const branches = computed(() => props.nodes.some(node=>node.parentId))
function toggleAll() {
  const next = Math.abs(expansion.value) + 1
  expansion.value = allExpanded.value ? -next : next
}
</script>

<template>
  <view class="tree-panel">
    <view class="tree-panel__actions">
      <MobileToolButton v-if="allLabel" :icon="selectedId?'folder2':'check-circle-fill'" :label="allLabel"
        :pressed="!selectedId" :disabled="disabled" @click="emit('select','')" />
      <view class="tree-panel__end">
        <MobileToolButton v-if="branches && !keyword.trim()" :icon="allExpanded?'arrows-collapse':'arrows-expand'"
          :label="allExpanded?'全部收起':'全部展开'" @click="toggleAll" />
        <slot name="actions" />
      </view>
    </view>
    <slot />
    <MobileLoadError v-if="error" :title="title+'加载失败'" :message="error" @retry="emit('retry')" />
    <MobileListSkeleton v-else-if="loading" leading="tree" :label="'正在读取'+title" />
    <MobileTree v-else :initial-depth="nodes.length>500?0:1" :nodes="nodes" :selected-id="selectedId" :selection-disabled="disabled" :query="keyword" :label="title" :expansion="expansion" @all-expanded="allExpanded=$event"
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
