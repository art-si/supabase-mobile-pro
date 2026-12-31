<script setup lang="ts">
import { computed,shallowRef,watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileSelectionMark from '../../forms/MobileSelectionMark/index.vue'
import MobileStatusTag from '../../feedback/MobileStatusTag/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import { buildMobileTree, filterMobileTree, mobileTreeAncestors, type MobileTreeNode } from '../../../utils/data/collections/mobile-tree'

defineOptions({ options: { styleIsolation:'apply-shared' } })
const props=defineProps<{ nodes:readonly MobileTreeNode[]; selectedId?:string; selectedIds?:readonly string[]; query?:string; label:string; readOnly?:boolean; navigable?:boolean; selectionDisabled?:boolean; initialDepth?:number; expansion?:number; expandableIds?:readonly string[]; unavailableIds?:readonly string[] }>()
const emit=defineEmits<{ select:[id:string]; expand:[id:string]; allExpanded:[value:boolean] }>()
const expanded=shallowRef(new Set<string>())
const tree=computed(()=>buildMobileTree(props.nodes))
const rows=computed(()=>filterMobileTree(tree.value,expanded.value,props.query))
const searching=computed(()=>Boolean(props.query?.trim()))
const showDisclosure=computed(()=>!searching.value && (props.expandableIds?.length || tree.value.rows.some(row=>row.branch)))
const multi=computed(()=>props.selectedIds!==undefined)
const selectedSet=computed(()=>new Set(props.selectedIds ?? (props.selectedId ? [props.selectedId] : [])))
watch([tree,()=>props.selectedId],([model,selected],previous)=>{
  const valid=[...expanded.value].filter(key=>model.byId.has(key))
  if (props.initialDepth) {
    // Apply the initial depth to new branches without reopening ones the user collapsed.
    const before=previous?.[0]?.byId
    for (const row of model.rows) {
      if (row.branch && row.depth < props.initialDepth && !before?.get(row.id)?.branch) valid.push(row.id)
    }
  }
  expanded.value=new Set([...valid,...(selected?mobileTreeAncestors(model,selected):[])])
},{immediate:true})
watch(()=>props.expansion,value=>{
  if(value)expanded.value=new Set(value>0 ? tree.value.rows.filter(row=>row.branch).map(row=>row.id) : [])
},{immediate:true})
// A panel can start expanded or change through an individual disclosure.
watch(() => props.expansion !== undefined && tree.value.rows.every(row=>!row.branch || expanded.value.has(row.id)),
  value=>{ if(props.expansion !== undefined)emit('allExpanded',value) }, {immediate:true})
function toggle(id:string){
  const next=new Set(expanded.value)
  if(next.has(id))next.delete(id)
  else { next.add(id); emit('expand',id) }
  expanded.value=next
}
function stackBadge(row:{badge?:string;depth:number}){
  return !!row.badge && (row.badge.length>4 || (row.depth>1 && row.badge.length>2))
}
function indentation(depth:number){ return 'calc(var(--mobile-space-3, 12px) * '+Math.min(depth,3)+')' }
</script>

<template>
  <view class="mobile-tree" :class="{ 'mobile-tree--multi':multi }" role="group" :aria-label="label">
    <view v-for="(row,index) in rows" :key="row.id" class="mobile-tree__row"
      :class="{ 'mobile-tree__row--multi':multi, 'mobile-tree__row--flat':!showDisclosure, 'mobile-tree__row--last':index===rows.length-1, 'mobile-tree__row--selected':!readOnly && selectedSet.has(row.id) }">
      <view v-if="row.depth" class="mobile-tree__indent" :class="{ 'mobile-tree__indent--flat': !showDisclosure }" :style="{width:indentation(row.depth)}" aria-hidden="true" />
      <MobileAction v-if="(row.branch || expandableIds?.includes(row.id)) && !searching" variant="icon" class="mobile-tree__toggle"
        :aria-label="(expanded.has(row.id)?'收起':'展开') + row.label" :aria-expanded="expanded.has(row.id)" @click="toggle(row.id)">
        <view class="mobile-tree__disclosure" :class="{ 'mobile-tree__disclosure--expanded':expanded.has(row.id) }" aria-hidden="true">
          <MobileIcon name="chevron" size="14px" tone="muted" color="var(--mobile-workspace-muted)" />
        </view>
      </MobileAction>
      <view v-else-if="showDisclosure" class="mobile-tree__spacer" aria-hidden="true" />
      <view v-if="readOnly || unavailableIds?.includes(row.id)" class="mobile-tree__read">
        <view class="mobile-tree__content">
          <text class="mobile-tree__label" :class="{ 'mobile-tree__label--match':row.match }">{{ row.label }}</text>
          <text v-if="row.description" class="mobile-tree__caption">{{ row.description }}</text>
          <MobileStatusTag v-if="row.badge && row.badgeTone && stackBadge(row)" class="mobile-tree__badge--stacked" :label="row.badge" :tone="row.badgeTone" />
          <text v-else-if="stackBadge(row)" class="mobile-tree__badge mobile-tree__badge--stacked">{{ row.badge }}</text>
        </view>
        <MobileStatusTag v-if="row.badge && row.badgeTone && !stackBadge(row)" class="mobile-tree__status" :label="row.badge" :tone="row.badgeTone" />
        <text v-else-if="row.badge&&!stackBadge(row)" class="mobile-tree__badge">{{ row.badge }}</text>
      </view>
      <MobileAction v-else class="mobile-tree__select" :class="{ 'mobile-tree__select--multi':multi }" variant="row" wrap :aria-label="row.accessibleLabel || row.label"
        :aria-pressed="navigable ? undefined : selectedSet.has(row.id)" :disabled="selectionDisabled || row.disabled" @click="emit('select',row.id)">
        <view v-if="row.icon" class="mobile-tree__icon" :class="{'mobile-tree__icon--selected':selectedSet.has(row.id)}" aria-hidden="true">
          <slot name="icon" :node="row"><MobileIcon :name="row.icon" size="var(--mobile-space-4, 16px)" tone="accent" color="var(--mobile-workspace-accent)" /></slot>
        </view>
        <view class="mobile-tree__content">
          <text class="mobile-tree__label" :class="{ 'mobile-tree__label--match':row.match }">{{ row.label }}</text>
          <text v-if="row.description" class="mobile-tree__caption">{{ row.description }}</text>
          <MobileStatusTag v-if="row.badge && row.badgeTone && stackBadge(row)" class="mobile-tree__badge--stacked" :label="row.badge" :tone="row.badgeTone" />
          <text v-else-if="stackBadge(row)" class="mobile-tree__badge mobile-tree__badge--stacked">{{ row.badge }}</text>
        </view>
        <MobileStatusTag v-if="row.badge && row.badgeTone && !stackBadge(row)" class="mobile-tree__status" :label="row.badge" :tone="row.badgeTone" />
        <text v-else-if="row.badge&&!stackBadge(row)" class="mobile-tree__badge">{{ row.badge }}</text>
        <MobileSelectionMark v-if="multi || selectedId !== undefined" :selected="selectedSet.has(row.id)" :multiple="multi" />
        <view v-else-if="navigable && !selectionDisabled && !row.disabled" class="mobile-tree__accessory" aria-hidden="true">
          <MobileIcon name="chevron" size="14px" tone="muted" />
        </view>
      </MobileAction>
    </view>
    <slot v-if="!rows.length" name="empty" />
  </view>
</template>

<style scoped>
.mobile-tree { display:flex; flex-direction:column; overflow:hidden; min-width:0; background-color:var(--mobile-workspace-surface); border-radius:var(--mobile-workspace-card-radius); }
.mobile-tree__row { display:flex; flex-direction:row; align-items:center; min-width:0; box-sizing:border-box; border-bottom:var(--mobile-hairline, 1px) solid var(--mobile-workspace-line); }
.mobile-tree__row--flat { padding-left:var(--mobile-space-3,12px); }
.mobile-tree__row--last { border-bottom:0; }
.mobile-tree__row--selected { background-color:var(--mobile-workspace-accent-surface); }
.mobile-tree--multi { padding:4px 12px 0; background-color:transparent; }
.mobile-tree__row--multi { border-bottom-width:0; border-radius:16px; margin-bottom:4px; }
.mobile-tree__row--multi.mobile-tree__row--selected { background-color:var(--glass-option-highlight,var(--mobile-workspace-accent-surface)); }
.mobile-tree__indent { align-self:stretch; flex-shrink:0; border-right:var(--mobile-hairline, 1px) solid var(--mobile-workspace-line); }
.mobile-tree__toggle.mobile-action,.mobile-tree__spacer { width:var(--mobile-touch-min, 44px); min-width:var(--mobile-touch-min, 44px); height:var(--mobile-touch-min, 44px); flex-shrink:0; padding:0; }
.mobile-tree__indent--flat,
.mobile-tree__toggle.mobile-action,
.mobile-tree__spacer { margin-right:var(--mobile-space-2, 8px); }
.mobile-tree__disclosure { display:flex; flex-direction:row; align-items:center; justify-content:center; }
.mobile-tree__disclosure--expanded { transform:rotate(90deg); }
.mobile-tree__select.mobile-action { flex:1; width:auto; min-width:0; margin:0; min-height:var(--mobile-touch-min, 44px); padding:var(--mobile-space-2, 8px) var(--mobile-space-2, 8px) var(--mobile-space-2, 8px) 0; color:var(--mobile-workspace-ink); text-align:left; }
.mobile-tree__select--multi.mobile-action { min-height:52px; padding-right:16px; box-sizing:border-box; }
.mobile-tree__read { display:flex; flex:1; flex-direction:row; align-items:center; min-width:0; min-height:var(--mobile-touch-min,44px); padding:var(--mobile-space-2,8px) var(--mobile-space-3,12px) var(--mobile-space-2,8px) 0; }
.mobile-tree__badge { flex-shrink:0; margin-left:var(--mobile-space-2,8px); padding:var(--mobile-space-1,4px) var(--mobile-space-2,8px); border-radius:var(--mobile-control-radius); color:var(--mobile-workspace-muted); background-color:var(--mobile-workspace-canvas); font-size:var(--mobile-type-caption); line-height:1.4; }
.mobile-tree__badge--stacked { align-self:flex-start; margin:var(--mobile-space-1,4px) 0 0; box-sizing:border-box; overflow-wrap:anywhere; }
.mobile-tree__status { flex-shrink:0; margin-left:var(--mobile-space-2,8px); }
.mobile-tree__accessory { display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-left:var(--mobile-space-2,8px); }
.mobile-tree__icon { display:flex; flex-direction:row; align-items:center; justify-content:center; flex-shrink:0; width:var(--mobile-space-7, 28px); height:var(--mobile-space-7, 28px); margin-right:var(--mobile-space-2, 8px); border-radius:var(--mobile-control-radius); background-color:var(--mobile-workspace-canvas); }
.mobile-tree__icon--selected { background-color:var(--mobile-workspace-surface); }
.mobile-tree__content { display:flex; flex:1; flex-direction:column; min-width:0; }
.mobile-tree__label { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-name); line-height:1.4; font-weight:var(--mobile-font-semibold); overflow-wrap:anywhere; }
.mobile-tree__label--match { color:var(--mobile-workspace-accent); }
.mobile-tree__caption { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-caption); line-height:1.45; overflow-wrap:anywhere; }
 /* #ifdef H5 */
.mobile-tree__badge--stacked { max-width:100%; }
.mobile-tree__row { position:relative; border-bottom:0; }
.mobile-tree:not(.mobile-tree--multi) .mobile-tree__row:not(:last-child)::after {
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
