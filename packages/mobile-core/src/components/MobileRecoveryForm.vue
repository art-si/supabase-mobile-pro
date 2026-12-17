<script setup lang="ts">
import { ref } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileField from './MobileField.vue'
import { nativeFieldOf, type ElementTarget } from '../form-focus'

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
  submit: [values: { email: string; password: string; confirmation: string }]
}>()

const email = defineModel<string>('email', { default: '' })
const password = ref('')
const confirmation = ref('')
const emailControl = ref<ElementTarget>()
const passwordControl = ref<ElementTarget>()
const confirmationControl = ref<ElementTarget>()
type RecoveryValues = { email: string; password: string; confirmation: string }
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
  if (props.busy || props.rulesBusy || (props.mode === 'send' && !props.canSend)) return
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
      <MobileField ref="emailControl" surface v-model="email" :field="fieldPrefix + '-email'" label="平台邮箱"
        placeholder="输入账号绑定的邮箱" inputmode="email" autocomplete="email" :maxlength="-1"
        :focus="invalid === 'email'" :error="invalid === 'email' ? error : ''"
        :disabled="busy || !canSend" no-bottom-space @confirm="submit" @update:model-value="fieldChanged('email', $event)" />
      <text v-if="!canSend" class="recover-notice" role="status">邮件找回暂未开放，请联系平台管理员重置密码。</text>
    </template>
    <template v-else>
      <MobileField ref="passwordControl" surface v-model="password" :field="fieldPrefix + '-password'" label="新密码"
        :focus="invalid === 'password'" :error="invalid === 'password' ? error : ''"
        :hint="!rulesBusy && invalid !== 'password' ? passwordHint : undefined"
        placeholder="请输入新密码" autocomplete="new-password" password allow-password-reveal :maxlength="-1"
        :disabled="busy" no-bottom-space @update:model-value="fieldChanged('password', $event)" />
      <MobileField ref="confirmationControl" surface v-model="confirmation" :field="fieldPrefix + '-confirmation'" label="确认新密码"
        :focus="invalid === 'confirmation'" :error="invalid === 'confirmation' ? error : ''"
        placeholder="再次输入新密码" autocomplete="new-password" password allow-password-reveal :maxlength="-1"
        :disabled="busy" no-bottom-space @confirm="submit" @update:model-value="fieldChanged('confirmation', $event)" />
    </template>
    <text v-if="error && !invalid" class="recover-error" role="alert">{{ error }}</text>
    <MobileAction class="recover-submit" tone="primary" block :loading="busy || rulesBusy" :aria-busy="busy || rulesBusy"
      :disabled="busy || rulesBusy || (mode === 'send' && !canSend)" @click="submit">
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
  gap: var(--mobile-space-3);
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
.recover-submit.mobile-action--disabled {
  opacity: 1;
  color: var(--mobile-workspace-muted);
  background-color: var(--mobile-workspace-surface);
  border: var(--mobile-hairline) solid var(--mobile-workspace-line);
}
/* #ifdef APP-HARMONY */
.recover-notice, .recover-error { margin-bottom: 12px; }
.recover-submit.mobile-action--disabled { opacity: .6; }
/* #endif */
</style>
