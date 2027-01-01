<script setup lang="ts">
import { getUserFacingErrorMessage } from '../../../utils/errors/supabase-errors'
import {computed,ref,shallowRef,watch,onBeforeUnmount,nextTick} from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import MobileToolButton from '../../actions/MobileToolButton/index.vue'
// #ifdef H5
import MobileGlassButtonGroup from '../../glass/actions/MobileGlassButtonGroup/index.vue'
// #endif
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileListFooter from '../../feedback/MobileListFooter/index.vue'
import MobileListSkeleton from '../../feedback/MobileListSkeleton/index.vue'
import {filterMobileTree,mobileTreeAncestors} from '../../../utils/data/collections/mobile-tree'
import {dragDestination,indexOrder,moveOrder,orderUpdates,type OrderItem,type OrderPosition,type OrderUpdate} from '../../../utils/data/collections/mobile-order'

defineOptions({options:{virtualHost:true,styleIsolation:'apply-shared'}})
const props=defineProps<{
  title:string
  load:()=>Promise<OrderItem[]>
  save:(changes:OrderUpdate[])=>Promise<void>
  initialId?:string
  batch?:boolean
  disabled?:boolean
  applyLabel?:string
}>()
const open=defineModel<boolean>({required:true})
const emit=defineEmits<{saved:[]}>()
const source=shallowRef<OrderItem[]>([]),working=shallowRef<OrderItem[]>([])
const expanded=shallowRef(new Set<string>())
const tree=computed(()=>indexOrder(working.value))
const nodes=computed(()=>new Map(working.value.map(node=>[node.id,node])))
const query=ref(''),error=ref(''),hint=ref(''),loading=ref(false),saving=ref(false)
const ids=ref<string[]>([]),batch=ref(false),target=ref(''),keyboard=ref(0)
const nested=computed(()=>working.value.some(item=>item.container))
const dirty=computed(()=>working.value!==source.value && JSON.stringify(orderUpdates(working.value))!==JSON.stringify(orderUpdates(source.value)))
const canRestore=computed(()=>dirty.value && !error.value && !loading.value)
const selected=computed(()=>nodes.value.get(ids.value[0]))
const dest=computed(()=>nodes.value.get(target.value))
// #ifdef H5
const placements = computed(() => {
  const buttons = [
    { id:'before', label:'前面', ariaLabel:'放在前面', icon:'arrow-up' },
    { id:'inside', label:'下级', ariaLabel:'移入下级', icon:'arrow-return-right' },
    { id:'after', label:'后面', ariaLabel:'放在后面', icon:'arrow-down' }
  ] as const
  return buttons.filter(item => item.id !== 'inside' || dest.value?.container)
    .map(item => ({ ...item, showLabel:true, disabled:saving.value }))
})
function place(id:string) {
  if (id === 'before' || id === 'inside' || id === 'after') apply(id)
}
// #endif
const all=computed(()=>filterMobileTree(tree.value,expanded.value,query.value))
const size=48
const limit=ref(size),anchor=ref(''),discard=ref(false)
const visible=computed({
  get:()=>open.value,
  set:(value:boolean)=>{
    if(!value&&dirty.value&&!error.value){discard.value=true;return}
    open.value=value
  },
})
const rows=computed(()=>all.value.slice(0,limit.value))
const filtered=computed(()=>Boolean(query.value.trim()))
const expandable=computed(()=>tree.value.rows.some(row=>row.branch))
const savingDisabled=computed(()=>!dirty.value||saving.value||props.disabled||loading.value||!!error.value||!!dragging.value)
const siblings=computed(()=>{
  const row=tree.value.byId.get(ids.value[0])
  return row?tree.value.rows.filter(item=>item.parentId===row.parentId):[]
})
const cursor=computed(()=>siblings.value.findIndex(item=>item.id===ids.value[0]))
const selectionLabel=computed(()=>dest.value?activeLabel.value+' → '+dest.value.label:activeLabel.value)
let rowHeight=64
function more(){
  if(limit.value<all.value.length)limit.value+=size
}
function scrollTo(index:number){
  anchor.value=''
  void nextTick(()=>{if(open.value)anchor.value=index<=0?'order-start':'order-item-'+index})
}
const canDrag=computed(()=>!batch.value&&!query.value.trim()&&!props.disabled&&!loading.value&&!saving.value)
const batchAction=computed(()=>{
  if(!batch.value)return {icon:'ui-checks',label:'多选类型',caption:'多选'} as const
  if(!ids.value.length)return {icon:'close',label:'取消多选',caption:'取消'} as const
  return {icon:'check',label:'选定目标',caption:'选定'} as const
})
const markers={before:'放在前面',after:'放在后面',inside:'移入下级'}
const drop=shallowRef<{target:string;position:OrderPosition}>()
// Keep the caption on the target, but draw an after marker below its entire expanded branch.
const dropLineId=computed(()=>{
  const point=drop.value
  if(!point||point.position==='inside')return ''
  if(point.position==='before')return point.target
  const list=all.value
  let end=list.findIndex(row=>row.id===point.target)
  if(end<0)return ''
  const depth=list[end].depth
  while(end+1<list.length&&list[end+1].depth>depth)end++
  return list[end].id
})
const dragging=ref(''),hadSelection=ref(false)
let startY=0,from=-1,revision=0
const activeLabel=computed(()=>ids.value.length>1?'已选 '+ids.value.length+' 项':selected.value?.label||'')
// A newly opened action bar reduces the scroll viewport. Keep its source/target in view.
function keepVisible(index:number){
  if(index<0)return
  // #ifdef H5
  void nextTick(()=>{
    if(open.value)document.getElementById('order-item-'+index)?.scrollIntoView({block:'nearest',inline:'nearest'})
  })
  // #endif
  // #ifndef H5
  scrollTo(Math.max(0,index-1))
  // #endif
}
function reveal(id:string) {
  expanded.value=new Set([...expanded.value,...mobileTreeAncestors(tree.value,id)])
  const index=all.value.findIndex(row=>row.id===id)
  if(index<0)return
  limit.value=Math.max(limit.value,index+size)
  keepVisible(index)
}
function reset(){
  cancel()
  working.value=source.value
  query.value=target.value=hint.value=''
  ids.value=props.initialId && nodes.value.has(props.initialId)?[props.initialId]:[]
  expanded.value=new Set(tree.value.rows.filter(row=>row.branch && (tree.value.rows.length<90 || row.depth<1)).map(row=>row.id))
  limit.value=size
  scrollTo(0)
  batch.value=false
  if(ids.value.length)reveal(ids.value[0])
}
async function load(){
  if(saving.value || loading.value || props.disabled)return
  const ticket=++revision
  loading.value=true
  error.value=''
  try {
    const list=await props.load()
    if(ticket!==revision)return
    indexOrder(list)
    source.value=list
    reset()
  }catch(cause){if(ticket===revision)error.value=getUserFacingErrorMessage(cause,'目录读取失败，请重新加载')}
  finally{if(ticket===revision)loading.value=false}
}
const refreshing = ref(false)
async function refreshOrder() {
  if (dirty.value || dragging.value || refreshing.value || loading.value || saving.value || props.disabled) return
  refreshing.value = true
  try { await load() } finally { refreshing.value = false }
}
function toggle(id:string){
  if(saving.value||filtered.value)return
  const next=new Set(expanded.value)
  if(next.has(id))next.delete(id)
  else next.add(id)
  expanded.value=next
}
function canPick(id:string){
  const node=nodes.value.get(id)
  return !!node&&!node.disabled&&(!batch.value||!!node.batchable)
}
function pick(id:string){
  if(saving.value||props.disabled||!canPick(id))return
  hint.value=''
  if(batch.value){
    ids.value=ids.value.includes(id)?ids.value.filter(x=>x!==id):[...ids.value,id]
  }else if(!ids.value.length || ids.value.includes(id)){
    ids.value=ids.value.includes(id)?[]:[id]
    target.value=''
  }else target.value=target.value===id?'':id
  if(ids.value.length)keepVisible(rows.value.findIndex(row=>row.id===id))
}
function setExpansion(all:boolean){
  if(filtered.value||saving.value)return
  limit.value=size
  scrollTo(0)
  expanded.value=new Set(all?tree.value.rows.filter(row=>row.branch).map(row=>row.id):[])
}
function toggleBatch(){
  if(saving.value||props.disabled||dragging.value)return
  batch.value=!batch.value
  if(batch.value)ids.value=[]
  hint.value=''
  target.value=''
}
function clearSelection(){
  ids.value=[]
  target.value=hint.value=''
  batch.value=false
}
function apply(position:OrderPosition,to=target.value,repeat=false){
  if(!to||!ids.value.length||props.disabled||saving.value)return
  try {
    working.value=moveOrder(working.value,ids.value,to,position)
    query.value=target.value=''
    reveal(ids.value[0])
    if(!repeat)clearSelection()
    hint.value=''
  }catch(cause){hint.value=getUserFacingErrorMessage(cause,'无法移动到该位置')}
}
function step(delta:number){
  const near=siblings.value[cursor.value+delta]
  if(near)apply(delta<0?'before':'after',near.id,true)
}
function itemIcon(branch:boolean,id:string){
  if(ids.value.includes(id))return 'check-circle-fill'
  if(branch)return expanded.value.has(id)||filtered.value?'folder2-open':'folder2'
  return nodes.value.get(id)?.icon || (nested.value?'document':'layout-three-columns')
}
function begin(i:number,y:number){
  const row=rows.value[i]
  if(!canDrag.value||!Number.isFinite(y)||!row||row.disabled)return
  cancel()
  // #ifdef H5
  rowHeight=document.getElementById('order-item-'+i)?.getBoundingClientRect().height||64
  // #endif
  hadSelection.value=!!ids.value.length
  from=i
  startY=y
  if(!ids.value.includes(row.id))ids.value=[row.id]
  dragging.value=row.id
  target.value=hint.value=''
}
function move(y:number){
  if(!dragging.value)return
  const visible=rows.value.map(row=>nodes.value.get(row.id)!)
  drop.value=dragDestination(from,y-startY,rowHeight,visible)
}
function cancel(){
  dragging.value=''
  drop.value=undefined
  // #ifdef H5
  document.removeEventListener('mousemove',mouseMove)
  document.removeEventListener('mouseup',mouseEnd)
  window.removeEventListener('blur',cancel)
  // #endif
}
function finish(){
  const point=drop.value
  cancel()
  if(point&&canDrag.value)apply(point.position,point.target)
  else if(ids.value.length)keepVisible(from)
}
type Touch={touches:ArrayLike<{clientY:number}>}
function startTouch(i:number,event:Touch){
  if(event.touches.length===1)begin(i,event.touches[0].clientY)
  else cancel()
}
function moveTouch(event:Touch){
  if(event.touches.length===1)move(event.touches[0].clientY)
  else cancel()
}
// #ifdef H5
function mouseMove(e:MouseEvent){move(e.clientY)}
function mouseEnd(e:MouseEvent){move(e.clientY);finish()}
// #endif
function mouseBegin(i:number,event:{button:number;clientY:number}){
  // #ifdef H5
  if(event.button!==0||dragging.value)return
  begin(i,event.clientY)
  if(!dragging.value)return
  document.addEventListener('mousemove',mouseMove)
  document.addEventListener('mouseup',mouseEnd)
  window.addEventListener('blur',cancel)
  // #endif
}
async function submit(){
  if(savingDisabled.value)return
  const ticket=revision
  saving.value=true
  hint.value=''
  try {
    await props.save(orderUpdates(working.value))
    if(ticket!==revision)return
    open.value=false
    emit('saved')
  }catch(cause){
    if(ticket===revision)error.value=getUserFacingErrorMessage(cause,'保存未确认，请重新加载后核对')
  }finally{if(ticket===revision)saving.value=false}
}
watch(query,()=>{limit.value=size;hint.value='';cancel();scrollTo(0)},{flush:'sync'})
watch(open,value=>{
  if(value)void load()
  else {++revision;cancel();loading.value=false;keyboard.value=0;discard.value=false;source.value=working.value=[];clearSelection()}
},{immediate:true})
onBeforeUnmount(()=>{++revision;cancel()})
</script>

<template>
  <MobileBottomSheet v-model="visible" :title="title" :close-label="'关闭'+title" :busy="saving" :keyboard-height="keyboard"
    tall fullscreen glass-controls>
    <template #heading>
      <view class="order-head">
        <text class="order-heading" role="heading" aria-level="2">{{ title }}</text>
        <MobileToolButton :icon="canRestore?'arrow-counterclockwise':'refresh'" :label="canRestore?'还原顺序':'重新加载'"
          :disabled="saving||loading||!!dragging||disabled" icon-only tone="muted" @click="canRestore?reset():load()" />
        <MobileAction variant="plain" glass-material="tinted" class="order-save" :class="{'order-save--ready':!savingDisabled||saving}"
          :aria-label="saving?'保存中':applyLabel||'保存排序'" :aria-busy="saving" :disabled="savingDisabled" @click="submit">
          <text class="order-save-text" :class="{'order-save-text--ready':!savingDisabled||saving}">{{ saving?'保存中':applyLabel?'应用':'保存' }}</text>
        </MobileAction>
      </view>
    </template>
    <template #toolbar>
      <MobileSearch v-model="query" name="order-search" label="搜索排序节点" placeholder="搜索名称或编码" liquid fit-keyboard live
        :disabled="loading||saving" @keyboard="keyboard=$event"/>
    </template>
    <scroll-view class="order-scroll" scroll-y direction="vertical" enhanced :show-scrollbar="false" :scroll-into-view="anchor"
      :lower-threshold="120" @scrolltolower="more" :refresher-enabled="!saving && !dirty && !dragging && !disabled"
      :refresher-triggered="refreshing" @refresherrefresh="refreshOrder">
      <view v-if="loading" class="order-body">
        <view class="order-tools"><text class="order-instruction">正在加载目录…</text></view>
        <MobileListSkeleton label="正在加载完整目录" leading="tree" :count="8" />
      </view>
      <MobileLoadError v-else-if="error" title="排序未完成" :message="error" @retry="load" />
      <view v-else class="order-body">
        <view id="order-start" class="order-tools">
          <text v-if="filtered" class="order-instruction">点选搜索结果定位</text>
          <text v-else class="order-instruction">{{ dragging?'松开放到指示位置':batch?'选择要移动的类型':ids.length?(target?'选择放置方式':'点选目标位置'):'拖动排序或点选移动' }}</text>
          <view class="order-commands" v-if="expandable&&!filtered">
            <MobileToolButton icon="arrows-expand" label="全部展开" caption="展开" :disabled="saving" @click="setExpansion(true)" />
            <MobileToolButton icon="arrows-collapse" label="全部收起" caption="收起" :disabled="saving" @click="setExpansion(false)" />
          </view>
          <MobileToolButton v-if="props.batch" :icon="batchAction.icon" :label="batchAction.label"
            :caption="batchAction.caption" :pressed="batch" tone="accent" :disabled="saving||disabled||!!dragging" @click="toggleBatch" />
        </view>
        <MobileEmptyState v-if="!rows.length" :icon="filtered?'search':'folder2'" density="compact" :title="filtered?'没有匹配的项目':'暂无可排序的项目'"
          :show-actions="filtered">
          <MobileAction variant="link" @click="query=''">清空搜索</MobileAction>
        </MobileEmptyState>
        <view v-else class="order-list" role="group" :aria-label="title">
          <view v-for="(row,i) in rows" :key="row.id" :id="'order-item-'+i" class="order-row" :aria-level="row.depth+1"
            :class="{'order-picked':ids.includes(row.id),'order-dest':target===row.id||(drop?.target===row.id&&drop.position==='inside'),
            'order-source':dragging===row.id}">
            <view v-if="row.depth" class="order-indent" :style="{width:Math.min(row.depth,4)*14+'px'}" aria-hidden="true" />
            <MobileAction v-if="row.branch&&!filtered" variant="icon" class="order-chevron" :aria-label="(expanded.has(row.id)?'收起':'展开')+row.label"
              :aria-expanded="expanded.has(row.id)" :disabled="saving" @click="toggle(row.id)">
              <MobileIcon :name="expanded.has(row.id)?'chevron-down':'chevron'" size="14px" tone="muted" color="var(--mobile-workspace-muted)"/>
            </MobileAction>
            <view v-else-if="nested&&!filtered" class="order-spacer" aria-hidden="true" />
            <MobileAction variant="row" class="order-name" :class="{'order-name--flat':!nested||filtered}" :aria-label="'选择位置：'+row.label" :disabled="saving||disabled||!canPick(row.id)"
              :aria-pressed="ids.includes(row.id)" @click="pick(row.id)">
              <view class="order-icon">
                <MobileIcon :name="itemIcon(row.branch,row.id)" size="20px" :color="ids.includes(row.id)||row.branch||row.match||target===row.id?'var(--mobile-workspace-accent)':'var(--mobile-workspace-muted)'" />
              </view>
              <view class="order-copy">
                <text class="order-title" :class="{'order-accent':ids.includes(row.id)||row.match}" :max-lines="1">{{ row.label }}</text>
                <text v-if="drop?.target===row.id||target===row.id" class="order-caption order-accent">{{ drop?markers[drop.position]:'目标位置' }}</text>
                <text v-else-if="row.description" class="order-caption" :max-lines="1">{{ row.description }}</text>
              </view>
            </MobileAction>
            <view v-if="canDrag && !row.disabled" class="order-grip"
              :aria-label="'拖动'+row.label" @touchstart.stop="startTouch(i,$event)" @touchmove.stop.prevent="moveTouch"
              @touchend.stop="finish" @touchcancel.stop="cancel" @mousedown.stop.prevent="mouseBegin(i,$event)">
              <MobileIcon name="grip-vertical" size="22px" :color="dragging===row.id?'var(--mobile-workspace-accent)':'var(--mobile-workspace-muted)'" />
            </view>
            <view v-if="i>0" class="order-divider" aria-hidden="true" />
            <view v-if="drop&&dropLineId===row.id" class="order-drop" :class="{'order-drop--after':drop.position==='after','order-drop--before':drop.position==='before'}">
              <view class="order-dot" />
            </view>
          </view>
        </view>
        <MobileListFooter v-if="rows.length<all.length" :count="rows.length" :total="all.length" can-load-more auto-load :auto-load-key="limit" @more="more" />
      </view>
    </scroll-view>
    <template v-if="!error&&!loading&&(ids.length||hint)&&(!dragging||hadSelection)" #footer>
      <view class="order-footer">
        <text v-if="hint" role="alert" class="order-warning">{{ hint }}</text>
        <view class="order-selected">
          <MobileIcon name="check-circle-fill" tone="accent" color="var(--mobile-workspace-accent)" size="18px" />
          <text class="order-context" role="status" :max-lines="1">{{ selectionLabel }}</text>
          <view v-if="ids.length===1&&!batch&&!dest" class="order-steps">
            <MobileToolButton icon="arrow-up" label="上移" :disabled="saving||cursor<=0||!!dragging" @click="step(-1)" />
            <MobileToolButton icon="arrow-down" label="下移" :disabled="saving||cursor+1>=siblings.length||!!dragging" @click="step(1)" />
          </view>
          <MobileToolButton icon="close" icon-only label="取消选择" tone="muted" :disabled="saving||!!dragging" @click="clearSelection" />
        </view>
        <!-- #ifdef H5 -->
        <MobileGlassButtonGroup v-if="dest" label="放置位置" material="clear" class="order-destinations"
          :items="placements" @action="place" />
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <view v-if="dest" class="order-destinations">
          <MobileAction class="order-choice" variant="link" aria-label="放在前面" :disabled="saving" @click="apply('before')">
            <MobileIcon name="arrow-up" size="17px" tone="accent" color="var(--mobile-workspace-accent)"/><text class="order-choice-text">前面</text>
          </MobileAction>
          <MobileAction v-if="dest.container" class="order-choice" variant="link" aria-label="移入下级" :disabled="saving" @click="apply('inside')">
            <MobileIcon name="arrow-return-right" size="17px" tone="accent" color="var(--mobile-workspace-accent)"/><text class="order-choice-text">下级</text>
          </MobileAction>
          <MobileAction class="order-choice" variant="link" aria-label="放在后面" :disabled="saving" @click="apply('after')">
            <MobileIcon name="arrow-down" size="17px" tone="accent" color="var(--mobile-workspace-accent)"/><text class="order-choice-text">后面</text>
          </MobileAction>
        </view>
        <!-- #endif -->
      </view>
    </template>
    <template #overlay>
      <MobileConfirmDialog v-model="discard" title="放弃排序修改？" message="退出后将恢复上次保存的顺序。" confirm-text="放弃修改"
        cancel-text="继续调整" @confirm="open=false" />
    </template>
  </MobileBottomSheet>
</template>
<style scoped>
.order-head,.order-tools,.order-commands,.order-row,.order-name,.order-selected,.order-grip,.order-icon,.order-steps,.order-destinations,.order-choice {
  display:flex;flex-direction:row;align-items:center;min-width:0;
}
.order-head {width:100%;}
.order-heading {flex:1;min-width:0;font-size:var(--mobile-type-title,20px);font-weight:var(--mobile-font-bold,700);color:var(--mobile-workspace-ink);line-height:1.3;}
.order-save.mobile-action {
  display:flex;align-items:center;justify-content:center;min-height:44px;min-width:64px;
  padding:0 var(--mobile-space-3,12px);margin:0;flex-shrink:0;
  background-color:var(--mobile-workspace-canvas);border-radius:var(--mobile-pill-radius,999px);
}
.order-save-text {font-size:var(--mobile-type-body,16px);font-weight:var(--mobile-font-semibold,600);color:var(--mobile-workspace-muted);}
.order-save--ready.mobile-action {background-color:var(--mobile-workspace-accent);}
.order-save-text--ready {color:var(--mobile-workspace-on-accent);}
.order-scroll {height:100%;width:100%;}
.order-body,.order-copy,.order-list,.order-footer {display:flex;flex-direction:column;min-width:0;box-sizing:border-box;}
.order-body {width:100%;padding:0 var(--mobile-space-3,12px) var(--mobile-space-4,16px);}
.order-tools {min-height:48px;flex-wrap:wrap;padding-left:var(--mobile-space-1,4px);}
.order-instruction {flex:1;min-width:72px;color:var(--mobile-workspace-muted);font-size:var(--mobile-type-label,13px);line-height:1.45;}
.order-commands {flex-shrink:0;}
.order-list {border-radius:var(--mobile-workspace-card-radius,18px);overflow:hidden;background-color:var(--mobile-workspace-surface);}
.order-row {position:relative;height:64px;box-sizing:border-box;}
.order-chevron.mobile-action,.order-spacer,.order-grip {flex-shrink:0;width:44px;height:48px;margin:0;padding:0;justify-content:center;}
.order-icon {width:24px;justify-content:center;flex-shrink:0;margin-right:var(--mobile-space-2,8px);}
.order-indent {align-self:stretch;flex-shrink:0;border-right:var(--mobile-hairline,1px) solid var(--mobile-workspace-line);opacity:.52;}
.order-name.mobile-action {flex:1;width:auto;min-width:0;height:100%;margin:0;padding:0;text-align:left;}
.order-name--flat.mobile-action {padding-left:var(--mobile-space-3,12px);}
.order-copy {flex:1;padding-right:var(--mobile-space-1,4px);}
.order-title,.order-caption,.order-context {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.4;}
.order-title {font-weight:var(--mobile-font-medium,500);font-size:var(--mobile-type-name,16px);color:var(--mobile-workspace-ink);}
.order-caption {margin-top:2px;color:var(--mobile-workspace-muted);font-size:var(--mobile-type-label,13px);}
.order-accent {color:var(--mobile-workspace-accent);}
.order-picked,.order-dest {background-color:var(--mobile-workspace-accent-surface);}
.order-source {opacity:.68;}
.order-divider {opacity:.56;position:absolute;left:var(--mobile-space-4,16px);right:var(--mobile-space-4,16px);top:0;height:var(--mobile-hairline,1px);background-color:var(--mobile-workspace-line);}
.order-drop {position:absolute;left:12px;right:8px;height:3px;background-color:var(--mobile-workspace-accent);border-radius:2px;}
.order-drop--before {top:1px;}
.order-drop--after {bottom:1px;}
.order-dot {position:absolute;top:-2px;left:-2px;width:7px;height:7px;border-radius:4px;background-color:var(--mobile-workspace-accent);}
.order-footer {width:100%;}
.order-selected {min-height:44px;}
.order-warning {color:var(--tms-red-strong,var(--mobile-action-danger,#b42331));font-size:var(--mobile-type-label,13px);line-height:1.5;}
.order-context {flex:1;min-width:0;font-size:var(--mobile-type-body,16px);font-weight:var(--mobile-font-semibold,600);color:var(--mobile-workspace-ink);margin:0 var(--mobile-space-2,8px);}
.order-steps,.order-destinations {border-radius:var(--mobile-pill-radius,999px);justify-content:center;}
/* #ifndef H5 */
.order-steps,.order-destinations {background-color:var(--mobile-workspace-canvas);}
/* #endif */
.order-steps {flex-shrink:0;}
.order-destinations {padding:var(--mobile-space-1,4px);margin-top:var(--mobile-space-1,4px);}
.order-choice.mobile-action {flex:1;min-height:44px;justify-content:center;margin:0 2px;padding:0;}
.order-choice-text {color:var(--mobile-workspace-accent);margin-left:var(--mobile-space-1,4px);font-size:var(--mobile-type-label,13px);font-weight:var(--mobile-font-semibold,600);}
/* #ifdef H5 */
.order-destinations.glass-buttons { padding:0; }
.order-destinations :deep(.glass-buttons__item) { gap:4px; }
.order-destinations :deep(.glass-buttons__text) { overflow-wrap:anywhere; }
.order-row {height:max(64px,calc(var(--mobile-type-body,16px) * 1.45 + var(--mobile-type-label,13px) * 1.45 + 14px));}
.order-save.mobile-action[aria-disabled="true"] {--mobile-glass-disabled-opacity:1;opacity:1;background:var(--mobile-workspace-canvas);}
.order-save--ready.mobile-action[aria-disabled="true"] {background:var(--mobile-workspace-accent);}
.order-save--ready.mobile-action {box-shadow:0 1px 4px var(--mobile-glass-line),inset 0 1px 1px rgba(255,255,255,.2);}
.order-name.mobile-action,.order-grip {user-select:none;}
.order-name.mobile-action {gap:0;}
.order-grip {opacity:.8;touch-action:none;cursor:grab;}
.order-grip:active {cursor:grabbing;}
.order-divider,.order-drop {pointer-events:none;}
.order-heading {overflow-wrap:anywhere;}
.order-row .mobile-action:focus-visible,.order-choice.mobile-action:focus-visible {outline:2px solid var(--mobile-workspace-accent);outline-offset:-3px;}
@media (max-height:460px) {
  .order-tools {min-height:44px;}
  .order-destinations {margin-top:0;padding:0;}
}
@media (max-height:460px) and (min-width:540px) {
  .order-footer {flex-flow:row wrap;align-items:center;}
  .order-warning {width:100%;}
  .order-selected {flex:1;}
  .order-destinations {flex:1;}
}
@media (prefers-contrast:more),(forced-colors:active) {
  .order-picked,.order-dest,.order-steps,.order-destinations {outline:2px solid currentColor;outline-offset:-2px;}
}
/* #endif */
</style>
