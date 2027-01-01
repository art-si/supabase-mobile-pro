<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileField from '../../forms/MobileField/index.vue'
import { nativeFieldOf, type ElementTarget } from '../../../composables/forms/form-focus'
import type { RecoveryValues } from '../../../composables/forms/password-recovery-form'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
const glass = useControlGlass()
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  fieldPrefix: string
  mode: 'send' | 'reset'
  busy: boolean
  rulesBusy: boolean
  passwordHint: string
  canSend: boolean
  invalid?: 'email' | 'password' | 'confirmation'
  error?: string
}>()
const emit = defineEmits<{
  'clear-error': []
  submit: [values: RecoveryValues]
}>()

const email = defineModel<string>('email', { default: '' })
const password = ref('')
const confirmation = ref('')
const emailControl = ref<ElementTarget>()
const passwordControl = ref<ElementTarget>()
const confirmationControl = ref<ElementTarget>()
const submitDisabled = computed(() => props.busy || props.rulesBusy || (props.mode === 'send' && !props.canSend))
const disabledGlass = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return glass.value && submitDisabled.value && !props.busy && !props.rulesBusy
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
let submittedValues: Partial<RecoveryValues> | undefined

function fieldChanged(field: keyof RecoveryValues, value: string) {
  // A deferred Uni H5 model update may be the exact text just validated.
  // Don't erase the corresponding error until the displayed value changes.
  if (submittedValues?.[field] === value) {
    delete submittedValues[field]
    return
  }
  emit('clear-error')
}

function submit() {
  if (submitDisabled.value) return
  const values = { email: email.value, password: password.value, confirmation: confirmation.value }
  // #ifdef H5
  // Enter and password managers can submit before Uni syncs the displayed input.
  values.email = nativeFieldOf(emailControl.value)?.value ?? values.email
  values.password = nativeFieldOf(passwordControl.value)?.value ?? values.password
  values.confirmation = nativeFieldOf(confirmationControl.value)?.value ?? values.confirmation
  // #endif
  // Only retain values whose visible input was ahead of the reactive model.
  submittedValues = {}
  if (email.value !== values.email) submittedValues.email = values.email
  if (password.value !== values.password) submittedValues.password = values.password
  if (confirmation.value !== values.confirmation) submittedValues.confirmation = values.confirmation
  emit('submit', values)
}
</script>

<template>
  <view class="mobile-recovery-form">
    <template v-if="mode === 'send'">
      <MobileField ref="emailControl" surface auth-support v-model="email" :field="fieldPrefix + '-email'" label="平台邮箱"
        placeholder="输入账号绑定的邮箱" inputmode="email" autocomplete="email" :maxlength="-1"
        :focus="invalid === 'email'" :error="invalid === 'email' ? error : ''"
        :disabled="busy || !canSend" no-bottom-space @confirm="submit" @update:model-value="fieldChanged('email', $event)" />
      <text v-if="!canSend" class="recover-notice" role="status">邮件找回暂未开放，请联系平台管理员重置密码。</text>
    </template>
    <template v-else>
      <MobileField ref="passwordControl" surface auth-support v-model="password" :field="fieldPrefix + '-password'" label="新密码"
        :focus="invalid === 'password'" :error="invalid === 'password' ? error : ''"
        :hint="!rulesBusy && invalid !== 'password' ? passwordHint : undefined"
        placeholder="请输入新密码" autocomplete="new-password" password allow-password-reveal :maxlength="-1"
        :disabled="busy" no-bottom-space @update:model-value="fieldChanged('password', $event)" />
      <MobileField ref="confirmationControl" surface auth-support v-model="confirmation" :field="fieldPrefix + '-confirmation'" label="确认新密码"
        :focus="invalid === 'confirmation'" :error="invalid === 'confirmation' ? error : ''"
        placeholder="再次输入新密码" autocomplete="new-password" password allow-password-reveal :maxlength="-1"
        :disabled="busy" no-bottom-space @confirm="submit" @update:model-value="fieldChanged('confirmation', $event)" />
    </template>
    <text v-if="error && !invalid" class="recover-error" role="alert">{{ error }}</text>
    <MobileAction class="recover-submit" tone="primary" block :loading="busy || rulesBusy" :aria-busy="busy || rulesBusy"
      :disabled="submitDisabled" :class="{ 'recover-submit--disabled': submitDisabled, 'recover-submit--frost': disabledGlass }" @click="submit">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <MobileGlassRim v-if="disabledGlass" action field frost />
      <!-- #endif -->
      {{ mode === 'reset' ? '保存新密码' : '发送重置链接' }}
    </MobileAction>
  </view>
</template>

<style scoped>
.mobile-recovery-form {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  /* #ifndef APP */
  gap: var(--mobile-space-3);
  /* #endif */
}
.recover-error, .recover-notice {
  font-size: var(--mobile-type-label);
  line-height: 1.5;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.recover-error { color: var(--tms-red-strong); }
.recover-notice { color: var(--mobile-workspace-muted); }
.recover-submit {
  margin-top: var(--mobile-space-2);
  min-height: var(--mobile-auth-submit-height);
}
/* #ifndef APP && VUE3-VAPOR */
.recover-submit.mobile-action--disabled {
  opacity: 1;
  color: var(--mobile-workspace-muted);
  background-color: var(--mobile-workspace-surface);
  border: var(--mobile-hairline) solid var(--mobile-workspace-line);
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.recover-notice, .recover-error { margin-bottom: var(--mobile-auth-field-gap, 12px); }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.recover-submit { --mobile-inline-label-weight: 700; }
.recover-submit--disabled {
  opacity: .6;
  background-color: var(--mobile-workspace-surface);
  border: 1px solid var(--mobile-workspace-line);
}
.recover-submit--frost {
  opacity: .4;
  border-width: 0;
  background-color: var(--mobile-glass-panel-fill, #fff);
  box-shadow: 0 4px 8px rgba(0,0,0,.066);
}
/* #endif */
</style>
