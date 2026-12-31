<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileField from '../MobileField/index.vue'
// #ifdef H5
import MobileGlassButtonGroup from '../../glass/actions/MobileGlassButtonGroup/index.vue'
// #endif

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })

const props = withDefaults(defineProps<{
  field:string
  label:string
  min?:number
  max?:number
  step?:number
  placeholder?:string
  required?:boolean
  disabled?:boolean
  error?:string
}>(), { min:0, max:Number.MAX_SAFE_INTEGER, step:1 })
const emit = defineEmits<{ keyboard:[height:number]; confirm:[] }>()
// Keep an editable string: an empty optional field is not zero, and invalid input
// must never be truncated or silently clamped before the host validates the form.
const model = defineModel<string>({ required:true })
const touched = ref(false)
const editVersion = ref(0)
const configured = computed(() => Number.isSafeInteger(props.min) && Number.isSafeInteger(props.max) &&
  Number.isSafeInteger(props.step) && props.step > 0 && props.min <= props.max)
const value = computed(() => /^-?\d+$/.test(model.value) ? Number(model.value) : NaN)
const message = computed(() => {
  if (props.error) return props.error
  if (!configured.value) return '数值范围或步长无效'
  if (model.value === '') return touched.value && props.required ? '请填写' + props.label : ''
  if (!Number.isSafeInteger(value.value)) return '请输入有效整数'
  if (value.value < props.min || value.value > props.max) return '请输入 ' + props.min + ' 至 ' + props.max + ' 的整数'
  return ''
})
function next(direction:number) {
  if (props.disabled || !configured.value) return undefined
  if (model.value === '') {
    if (direction < 0 && props.min >= 0 || direction > 0 && props.max < 0) return undefined
    return Math.min(props.max, Math.max(props.min, direction * props.step))
  }
  const current = value.value
  if (!Number.isSafeInteger(current) || current < props.min || current > props.max) return undefined
  const result = Math.min(props.max, Math.max(props.min, current + direction * props.step))
  return result === current ? undefined : result
}
const decreaseDisabled = computed(() => next(-1) === undefined)
const increaseDisabled = computed(() => next(1) === undefined)
// #ifdef H5
const steps = computed(() => [
  { id:'decrease', label:'−', ariaLabel:'减少'+props.label, disabled:decreaseDisabled.value },
  { id:'increase', label:'＋', ariaLabel:'增加'+props.label, disabled:increaseDisabled.value }
])
// #endif
function update(raw:string) {
  if (props.disabled) return
  touched.value = true
  model.value = raw
}
function adjust(direction:number) {
  const result = next(direction)
  if (result === undefined) return
  update(String(result))
  // #ifdef H5
  // MobileField commits the last typed value on blur. Retire the old Uni
  // input so its throttled update cannot overwrite this subsequent step.
  editVersion.value++
  // #endif
}
function confirm() {
  touched.value = true
  if (!props.disabled && !message.value) emit('confirm')
}
</script>

<template>
  <MobileField :field="field" :label="label" :required="required" no-bottom-space>
    <view class="mobile-number">
      <view class="mobile-number__input">
        <MobileField :model-value="model" :edit-version="editVersion" :field="field" :label="label" :show-label="false" no-bottom-space
          :required="required" :error="message" :disabled="disabled" :placeholder="placeholder || '请输入整数'"
          inputmode="numeric" @update:model-value="update" @keyboard="emit('keyboard',$event)" @confirm="confirm" />
      </view>
      <!-- #ifdef H5 -->
      <MobileGlassButtonGroup class="mobile-number__group" material="clear" :label="'调整'+label"
        :items="steps" @action="adjust($event === 'decrease' ? -1 : 1)" />
      <!-- #endif -->
      <!-- #ifndef H5 -->
      <view class="mobile-number__stepper">
        <MobileAction variant="icon" class="mobile-number__button" :aria-label="'减少'+label" :disabled="decreaseDisabled" @click="adjust(-1)">
          <view class="mobile-number__bar" :class="{ 'mobile-number__bar--muted':decreaseDisabled }" aria-hidden="true" />
        </MobileAction>
        <view class="mobile-number__divider" aria-hidden="true" />
        <MobileAction variant="icon" class="mobile-number__button" :aria-label="'增加'+label" :disabled="increaseDisabled" @click="adjust(1)">
          <view class="mobile-number__bar" :class="{ 'mobile-number__bar--muted':increaseDisabled }" aria-hidden="true">
            <view class="mobile-number__cross" :class="{ 'mobile-number__bar--muted':increaseDisabled }" />
          </view>
        </MobileAction>
      </view>
      <!-- #endif -->
    </view>
  </MobileField>
</template>

<style scoped>
.mobile-number, .mobile-number__stepper { display:flex; flex-direction:row; align-items:flex-start; min-width:0; }
.mobile-number__input { min-width:0; flex:1; }
.mobile-number__stepper {
  align-items:center; flex-shrink:0; margin-left:var(--mobile-space-2,8px);
  background-color:var(--mobile-workspace-canvas,var(--tms-surface-soft,#f2f2f7));
  border-radius:var(--mobile-control-radius,var(--tms-control-radius,12px));
}
.mobile-number__button {
  display:flex; align-items:center; justify-content:center; width:var(--mobile-touch-min,44px);
  min-width:44px; min-height:44px; height:var(--tms-control-height,44px); flex-shrink:0;
  /* #ifndef APP */
  /* Match MobileField's expanded line box, not the validation text below it. */
  height:max(var(--tms-control-height,var(--smis-control-height,44px)),calc(1.4 * var(--mobile-type-input,16px) + 12px));
  /* #endif */
}
.mobile-number__button.mobile-action--disabled { opacity:1; background:transparent; box-shadow:none; }
.mobile-number__divider { width:var(--mobile-hairline,1px); height:var(--mobile-space-5,20px); background-color:var(--mobile-workspace-line,#d1d1d6); }
.mobile-number__bar, .mobile-number__cross {
  width:var(--mobile-space-4,16px); height:2px; border-radius:1px;
  background-color:var(--mobile-workspace-accent,var(--tms-primary,#0f766e));
}
.mobile-number__bar { position:relative; }
.mobile-number__cross { position:absolute; top:0; left:0; transform:rotate(90deg); }
.mobile-number__bar--muted { background-color:var(--mobile-workspace-muted,#566174); }
/* #ifdef H5 */
.mobile-number__group {
  box-sizing: border-box;
  flex: 0 0 92px;
  margin-left: var(--mobile-space-2,8px);
}
.mobile-number__group :deep(.glass-buttons__text) {
  font-size: max(18px,var(--mobile-type-body,16px));
  line-height: 1;
  font-weight: 500;
}
.mobile-number__button:focus-visible { outline:2px solid var(--mobile-workspace-focus); outline-offset:-2px; border-radius:var(--mobile-control-radius); }
@media (forced-colors:active) {
  .mobile-number__bar,.mobile-number__cross { forced-color-adjust:none; background-color:ButtonText; }
  .mobile-number__bar--muted { background-color:GrayText; }
}
/* #endif */
</style>
