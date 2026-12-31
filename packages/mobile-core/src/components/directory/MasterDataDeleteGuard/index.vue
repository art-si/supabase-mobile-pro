<script setup lang="ts">
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import MobileLoadingStatus from '../../feedback/MobileLoadingStatus/index.vue'
import MobileToolButton from '../../actions/MobileToolButton/index.vue'
import type {DeleteReference} from '../../../api/directory/master-data-delete'
import { getUserFacingErrorMessage } from '../../../utils/errors/supabase-errors'
defineOptions({options:{virtualHost:true,styleIsolation:'apply-shared'}})
const opened=defineModel<boolean>({required:true})
const props=defineProps<{
  title:string;message:string;target:string;inspect:()=>Promise<DeleteReference[]>
  remove:()=>Promise<void>;confirmText?:string;blockedTitle?:string;blockedHint?:string
}>()
const emit=defineEmits<{done:[];busy:[value:boolean]}>()
const busy=ref(false),checking=ref(false),checked=ref(false),error=ref('')
const records=ref<DeleteReference[]>([])
// Allow for the heading, explanation and fixed footer. The sheet caps long lists at its expanded stop.
const fitHeight=computed(()=>236+Math.max(1,records.value.length)*104+records.value.filter(row=>row.url).length*52)
let revision=0
const blocked=computed(()=>!!error.value||records.value.length>0||!checked.value)
const panel=computed({get:()=>opened.value&&blocked.value,set:(v:boolean)=>{if(!v&&!busy.value)opened.value=false}})
const dialog=computed({get:()=>opened.value&&!blocked.value,set:(v:boolean)=>{if(!v&&!busy.value)opened.value=false}})
async function check(rejection='') {
  const ticket=++revision
  checked.value=false
  checking.value=true
  error.value=''
  records.value=[]
  try {
    const items=await props.inspect()
    if(ticket!==revision)return
    records.value=items
    checked.value=true
    if(!items.length)error.value=rejection
  } catch {if(ticket===revision)error.value='无法核实关联记录。请检查权限或网络后重试。'}
  finally{if(ticket===revision)checking.value=false}
}
watch([opened,()=>props.target],([open])=>{
  ++revision
  checked.value=false
  if(open)void check()
},{immediate:true})
onBeforeUnmount(()=>{++revision})
async function confirm(){
  if(!dialog.value||busy.value)return
  const ticket=revision
  busy.value=true
  emit('busy',true)
  try {
    await props.remove()
    if(ticket!==revision)return
    busy.value=false
    emit('busy',false)
    opened.value=false
    emit('done')
  } catch(e){
    if(ticket===revision)await check(getUserFacingErrorMessage(e,'删除未完成，请刷新核对后重试'))
  } finally{busy.value=false;emit('busy',false)}
}
function visit(row:DeleteReference) {
  if(!row.url||busy.value)return
  opened.value=false
  uni.navigateTo({url:row.url,fail:()=>showMobileNotice({title:'无法打开关联记录，请检查权限',kind:'error'})})
}
</script>
<template>
  <MobileBottomSheet v-if="panel" v-model="panel" :title="checking?'检查关联记录':(blockedTitle||'暂时无法删除')"
    root-portal glass-controls close-label="关闭关联记录检查" :busy="busy" :fit-height="fitHeight" :tall="records.length>2">
    <MobileLoadingStatus v-if="checking" label="正在检查关联记录…" block />
    <view v-else-if="error" class="guard-body">
      <MobileLoadError inline hide-retry :message="error" />
    </view>
    <view v-else class="guard-body">
      <text>{{ blockedHint||'以下记录仍在引用所选数据。请先核对关联关系并保留业务历史。' }}</text>
      <view v-for="(row,i) in records" :key="i" class="guard-row">
        <text>{{ row.name }}</text>
        <text class="guard-meta">{{ [row.summary,row.status].filter(Boolean).join(' · ') }}</text>
        <MobileAction v-if="row.url" variant="link" @click="visit(row)">查看关联记录</MobileAction>
      </view>
    </view>
    <template #footer>
      <MobileToolButton block icon="refresh" tone="accent" :label="error?'重试':'重新检查'"
        :disabled="checking||busy" @click="check()" />
    </template>
  </MobileBottomSheet>
  <MobileConfirmDialog v-model="dialog" :title="title" :message="message" :confirm-text="confirmText||'确认删除'"
    destructive keep-open-on-confirm :busy="busy" @confirm="confirm" />
</template>
<style scoped>
.guard-body {padding:var(--mobile-space-3) var(--mobile-space-4);}
.guard-body,.guard-row {display:flex;flex-direction:column;min-width:0;gap:var(--mobile-space-2);font-size:var(--mobile-type-body);line-height:1.5;color:var(--mobile-workspace-ink);overflow-wrap:anywhere;}
.guard-row {padding:var(--mobile-space-3);border-radius:var(--mobile-workspace-card-radius);background-color:var(--mobile-workspace-surface);}
.guard-meta {font-size:var(--mobile-type-label);color:var(--mobile-workspace-muted);}
</style>
