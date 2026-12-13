<script setup lang="ts">
import { computed,shallowRef,watch } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import { buildMobileTree, filterMobileTree, mobileTreeAncestors, type MobileTreeNode } from '../mobile-tree'

defineOptions({ options: { styleIsolation:'apply-shared' } })
const props=defineProps<{ nodes:readonly MobileTreeNode[]; selectedId?:string; selectedIds?:readonly string[]; query?:string; label:string; readOnly?:boolean; expandableIds?:readonly string[]; unavailableIds?:readonly string[] }>()
const emit=defineEmits<{ select:[id:string]; expand:[id:string] }>()
const expanded=shallowRef(new Set<string>())
const tree=computed(()=>buildMobileTree(props.nodes))
const rows=computed(()=>filterMobileTree(tree.value,expanded.value,props.query))
const searching=computed(()=>Boolean(props.query?.trim()))
const multi=computed(()=>props.selectedIds!==undefined)
const selectedSet=computed(()=>new Set(props.selectedIds ?? (props.selectedId ? [props.selectedId] : [])))
watch([tree,()=>props.selectedId],([model,selected])=>{
  const valid=[...expanded.value].filter(key=>model.byId.has(key))
  expanded.value=new Set([...valid,...(selected?mobileTreeAncestors(model,selected):[])])
},{immediate:true})
function toggle(id:string){
  const next=new Set(expanded.value)
  if(next.has(id))next.delete(id)
  else { next.add(id); emit('expand',id) }
  expanded.value=next
}
function indentation(depth:number){ return 'calc(var(--mobile-space-3, 12px) * '+Math.min(depth,3)+')' }
</script>

<template>
  <view class="mobile-tree" role="group" :aria-label="label">
    <view v-for="row in rows" :key="row.id" class="mobile-tree__row"
      :class="{ 'mobile-tree__row--selected':!readOnly && selectedSet.has(row.id) }">
      <view v-if="row.depth" class="mobile-tree__indent" :style="{width:indentation(row.depth)}" aria-hidden="true" />
      <MobileAction v-if="(row.branch || expandableIds?.includes(row.id)) && !searching" variant="icon" class="mobile-tree__toggle"
        :aria-label="(expanded.has(row.id)?'收起':'展开') + row.label" :aria-expanded="expanded.has(row.id)" @click="toggle(row.id)">
        <view class="mobile-tree__disclosure" :class="{ 'mobile-tree__disclosure--expanded':expanded.has(row.id) }" aria-hidden="true">
          <MobileIcon name="chevron" size="var(--mobile-space-3, 12px)" tone="muted" />
        </view>
      </MobileAction>
      <view v-else class="mobile-tree__spacer" aria-hidden="true" />
      <view v-if="readOnly || unavailableIds?.includes(row.id)" class="mobile-tree__read">
        <view class="mobile-tree__content">
          <text class="mobile-tree__label" :class="{ 'mobile-tree__label--match':row.match }">{{ row.label }}</text>
          <text v-if="row.description" class="mobile-tree__caption">{{ row.description }}</text>
        </view>
        <text v-if="row.badge" class="mobile-tree__badge">{{ row.badge }}</text>
      </view>
      <MobileAction v-else class="mobile-tree__select" variant="row" wrap :aria-label="row.accessibleLabel || row.label"
        :aria-pressed="selectedSet.has(row.id)" :disabled="row.disabled" @click="emit('select',row.id)">
        <view v-if="row.icon" class="mobile-tree__icon" aria-hidden="true">
          <MobileIcon :name="row.icon" size="var(--mobile-space-4, 16px)" tone="accent" color="var(--mobile-workspace-accent)" />
        </view>
        <view class="mobile-tree__content">
          <text class="mobile-tree__label" :class="{ 'mobile-tree__label--match':row.match }">{{ row.label }}</text>
          <text v-if="row.description" class="mobile-tree__caption">{{ row.description }}</text>
        </view>
        <view class="mobile-tree__mark" aria-hidden="true">
          <view v-if="multi" class="mobile-tree__check" :class="{ 'mobile-tree__check--selected':selectedSet.has(row.id) }">
            <MobileIcon v-if="selectedSet.has(row.id)" name="check" size="var(--mobile-space-3,12px)" color="var(--mobile-workspace-on-accent)" />
          </view>
          <MobileIcon v-else-if="selectedSet.has(row.id)" name="check" size="var(--mobile-space-5, 20px)" tone="accent" color="var(--mobile-workspace-accent)" />
        </view>
      </MobileAction>
    </view>
    <slot v-if="!rows.length" name="empty" />
  </view>
</template>

<style scoped>
.mobile-tree { display:flex; flex-direction:column; overflow:hidden; min-width:0; background-color:var(--mobile-workspace-surface); border-radius:var(--mobile-workspace-card-radius); }
.mobile-tree__row { display:flex; flex-direction:row; align-items:center; min-width:0; box-sizing:border-box; border-bottom:var(--mobile-hairline, 1px) solid var(--mobile-workspace-line); }
.mobile-tree__row:last-child { border-bottom:0; }
.mobile-tree__row--selected { background-color:var(--mobile-workspace-accent-surface); }
.mobile-tree__indent { align-self:stretch; flex-shrink:0; border-right:var(--mobile-hairline, 1px) solid var(--mobile-workspace-line); }
.mobile-tree__toggle.mobile-action,.mobile-tree__spacer { width:var(--mobile-touch-min, 44px); min-width:var(--mobile-touch-min, 44px); height:var(--mobile-touch-min, 44px); flex-shrink:0; padding:0; }
.mobile-tree__disclosure { display:flex; flex-direction:row; align-items:center; justify-content:center; }
.mobile-tree__disclosure--expanded { transform:rotate(90deg); }
.mobile-tree__select.mobile-action { flex:1; width:auto; min-width:0; margin:0; min-height:var(--mobile-touch-min, 44px); padding:var(--mobile-space-2, 8px) var(--mobile-space-2, 8px) var(--mobile-space-2, 8px) 0; color:var(--mobile-workspace-ink); text-align:left; }
.mobile-tree__read { display:flex; flex:1; flex-direction:row; align-items:center; min-width:0; min-height:var(--mobile-touch-min,44px); padding:var(--mobile-space-2,8px) var(--mobile-space-3,12px) var(--mobile-space-2,8px) 0; }
.mobile-tree__badge { flex-shrink:0; margin-left:var(--mobile-space-2,8px); padding:var(--mobile-space-1,4px) var(--mobile-space-2,8px); border-radius:var(--mobile-control-radius); color:var(--mobile-workspace-muted); background-color:var(--mobile-workspace-canvas); font-size:var(--mobile-type-caption); line-height:1.4; }
.mobile-tree__icon { display:flex; flex-direction:row; align-items:center; justify-content:center; flex-shrink:0; width:var(--mobile-space-7, 28px); height:var(--mobile-space-7, 28px); margin-right:var(--mobile-space-2, 8px); border-radius:var(--mobile-control-radius); background-color:var(--mobile-workspace-canvas); }
.mobile-tree__row--selected .mobile-tree__icon { background-color:var(--mobile-workspace-surface); }
.mobile-tree__content { display:flex; flex:1; flex-direction:column; min-width:0; }
.mobile-tree__label { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-name); line-height:1.4; font-weight:var(--mobile-font-semibold); overflow-wrap:anywhere; }
.mobile-tree__label--match { color:var(--mobile-workspace-accent); }
.mobile-tree__caption { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-caption); line-height:1.45; overflow-wrap:anywhere; }
.mobile-tree__mark { display:flex; flex-shrink:0; justify-content:center; align-items:center; width:var(--mobile-space-5, 20px); }
.mobile-tree__check {
  display:flex; align-items:center; justify-content:center; box-sizing:border-box; flex:none;
  width:var(--mobile-space-5,20px); height:var(--mobile-space-5,20px); border-radius:50%;
  border:var(--mobile-hairline,1px) solid var(--mobile-workspace-muted);
}
.mobile-tree__check--selected { border-color:var(--mobile-workspace-accent); background-color:var(--mobile-workspace-accent); }
 /* #ifdef H5 */
.mobile-tree__row { position:relative; border-bottom:0; }
.mobile-tree__row:not(:last-child)::after {
  content:'';
  position:absolute;
  inset-inline:var(--mobile-space-3, 12px);
  bottom:0;
  height:var(--mobile-hairline, 1px);
  background:var(--mobile-glass-line, var(--mobile-workspace-line));
  pointer-events:none;
}
.mobile-tree .mobile-action:focus-visible { outline:2px solid var(--mobile-workspace-focus); outline-offset:-3px; }
 /* #endif */
</style>
