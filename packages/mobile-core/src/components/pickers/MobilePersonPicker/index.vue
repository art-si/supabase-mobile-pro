<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileAvatar from '../../account/MobileAvatar/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import MobileLoadingStatus from '../../feedback/MobileLoadingStatus/index.vue'
import MobilePickerTrigger from '../MobilePickerTrigger/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'

defineOptions({ options:{ virtualHost:true, styleIsolation:'apply-shared' } })

// Only public display values cross the UI boundary. The host resolves the selected id
// and owns all authorization, tenant-scoped queries and private contact data.
type Person = { id:string; name:string; description?:string }
const props = withDefaults(defineProps<{
  field:string; label:string; scope:string; title?:string
  placeholder?:string; searchPlaceholder?:string; selected?:Person; modelValue?:string
  options?:readonly Person[]; find?:(scope:string, keyword:string) => Promise<Person[]>
  disabled?:boolean; clearable?:boolean; emptyText?:string; prompt?:string
}>(), { clearable:true, placeholder:'请选择人员', searchPlaceholder:'搜索姓名或工号', emptyText:'未找到匹配的人员', prompt:'输入关键词查找人员' })
const emit = defineEmits<{
  'update:modelValue':[id:string]; select:[id:string]; clear:[]; invalidate:[]; keyboard:[height:number]
}>()
const visible = ref(false)
const keyword = ref('')
const keyboard = ref(0)
const entries = shallowRef<readonly Person[]>([])
const phase = ref<'idle'|'searching'|'loaded'|'failed'>('idle')
const blocked = computed(() => props.disabled || !props.scope)
const current = computed(() => props.find ? props.selected : props.options?.find(item => item.id === props.modelValue))
const display = (item:Person) => item.description ? item.name + ' · ' + item.description : item.name
const selected = computed(() => current.value && display(current.value))
const clearable = computed(() => Boolean(props.clearable && !blocked.value && current.value))
const dialogId = computed(() => props.field + '-people')
const matches = computed(() => {
  if (!visible.value || blocked.value) return []
  if (props.find) return entries.value
  const query = keyword.value.trim().toLowerCase()
  return (props.options || []).filter(item => !query || display(item).toLowerCase().includes(query))
})
// Match the complete authorized directory before capping rendered rows for mobile.
const rowLimit = 40
const visiblePeople = computed(() => matches.value.slice(0, rowLimit))
let revision = 0
function invalidate() {
  revision++
  entries.value = []
  phase.value = 'idle'
  emit('invalidate')
}
// Invalidate synchronously during typing, not at the end of the debounce window.
watch(keyword, invalidate, { flush:'sync' })
watch(visible, open => {
  if (open) return
  invalidate()
  keyword.value = ''
  keyboard.value = 0
  emit('keyboard',0)
}, { flush:'sync' })
watch(() => [props.scope, blocked.value, props.find], () => { visible.value = false }, { flush:'sync' })
onBeforeUnmount(invalidate)
async function search(text:string) {
  const query = text.trim()
  if (!props.find || !visible.value || blocked.value || !query || query !== keyword.value.trim() || phase.value === 'searching') return
  const token = ++revision
  phase.value = 'searching'
  try {
    const results = await props.find(props.scope, query)
    if (token !== revision) return
    const ids = new Set<string>()
    entries.value = results.map(item => {
      if (!item.id || !item.name.trim() || ids.has(item.id)) throw new Error('Invalid person option')
      ids.add(item.id)
      return { id:item.id, name:item.name, description:item.description }
    })
    phase.value = 'loaded'
  } catch {
    if (token !== revision) return
    entries.value = []
    phase.value = 'failed'
  }
}
function select(id:string) {
  if (!visible.value || blocked.value || (props.find && phase.value !== 'loaded') ||
    !visiblePeople.value.some(person => person.id === id)) return
  emit('update:modelValue',id)
  emit('select',id)
  visible.value = false
}
function clear() {
  if (!clearable.value || visible.value) return
  emit('update:modelValue','')
  emit('select','')
  emit('clear')
  // #ifdef H5
  void nextTick(() => document.getElementById(props.field)?.focus({ preventScroll:true }))
  // #endif
}
</script>

<template>
  <view class="person-picker">
    <MobilePickerTrigger :id="field" :label="label" :value="selected" :placeholder="placeholder"
      :disabled="blocked" :trailing-action="clearable" :expanded="visible" :aria-controls="visible ? dialogId : undefined"
      @click="visible = !blocked" />
    <MobileAction v-if="clearable" :id="field + '-clear'" variant="icon" class="person-picker__clear"
      :aria-label="'清除' + label" @click="clear">
      <MobileIcon name="close" size="16px" tone="muted" />
    </MobileAction>
    <MobileBottomSheet picker v-model="visible" :title="title || label" :close-label="'关闭' + label"
      :trigger-id="field" :dialog-id="dialogId" root-portal compact-title material="glass" glass-controls
      :z-index="180" :keyboard-height="keyboard" :body-height="Math.min(360, Math.max(144,matches.length * 64 + 16))">
      <template #toolbar>
        <MobileSearch v-model="keyword" :name="field + '-search'" :label="'搜索' + label"
          :placeholder="searchPlaceholder" :maxlength="64" :disabled="blocked" :loading="phase === 'searching'"
          live liquid fit-keyboard :debounce="320"
          @keyboard="keyboard = $event" @search="search" />
      </template>
      <view class="person-picker__body">
        <MobileLoadingStatus v-if="phase === 'searching' || (find && keyword.trim() && phase === 'idle')" block label="正在查询…" />
        <MobileLoadError v-else-if="phase === 'failed'" inline title="暂时无法查询"
          message="请核对权限或稍后重试" @retry="search(keyword)" />
        <MobileEmptyState v-else-if="find && !keyword.trim()" icon="person-card" :title="prompt" density="compact" />
        <MobileEmptyState v-else-if="!matches.length && (!find || phase === 'loaded')" icon="search"
          :title="emptyText" density="compact" />
        <template v-else>
        <text v-if="matches.length > rowLimit" class="person-picker__limit" role="status">仅显示前 {{ rowLimit }} 人，请输入更完整的关键词</text>
        <MobileAction v-for="item in visiblePeople" :key="item.id" class="person-picker__person" variant="row"
          :aria-label="display(item)" :aria-pressed="item.id === current?.id" @click="select(item.id)">
          <MobileAvatar :name="item.name" :size="36" />
          <view class="person-picker__copy">
            <text class="person-picker__name">{{ item.name }}</text>
            <text v-if="item.description" class="person-picker__detail">{{ item.description }}</text>
          </view>
          <MobileIcon v-if="item.id === current?.id" name="check" size="18px" tone="accent" />
        </MobileAction>
        </template>
      </view>
    </MobileBottomSheet>
  </view>
</template>

<style scoped>
.person-picker { position:relative; min-width:0; }
.person-picker__clear.mobile-action {
  position:absolute; top:0; right:0; bottom:0; margin:0; padding:0;
  width:var(--mobile-touch-min,44px); min-height:var(--mobile-touch-min,44px);
  border-radius:var(--mobile-control-radius,12px);
}
.person-picker__body { padding:var(--mobile-space-2,8px) var(--mobile-space-4,16px); }
.person-picker__person.mobile-action {
  display:flex; flex-direction:row; align-items:center; min-height:var(--mobile-touch-min,44px);
  padding:var(--mobile-space-2,8px) 0; margin:0; text-align:left;
}
.person-picker__copy { display:flex; flex-direction:column; min-width:0; flex:1; margin:0 var(--mobile-space-2,8px); }
.person-picker__name,.person-picker__detail { line-height:1.4; white-space:normal; overflow-wrap:anywhere; }
.person-picker__name { font-size:var(--mobile-type-body,16px); color:var(--mobile-workspace-ink); font-weight:var(--mobile-font-semibold,650); }
.person-picker__limit { display:flex; font-size:var(--mobile-type-label,13px); color:var(--mobile-workspace-muted); line-height:1.4; padding:var(--mobile-space-2,8px) 0; }
.person-picker__detail { font-size:var(--mobile-type-label,13px); color:var(--mobile-workspace-muted); margin-top:var(--mobile-space-1,4px); }
/* #ifdef H5 */
.person-picker__clear.mobile-action:focus-visible,.person-picker__person.mobile-action:focus-visible { outline-offset:-3px; }
/* #endif */
</style>
