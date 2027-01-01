<script setup lang="ts">
import MobileField from '../../forms/MobileField/index.vue'
import { useRegistrationFields } from '../../../composables/forms/registration'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ fieldPrefix: string; authSupport?: boolean; noBottomSpace: boolean }>()
const emit = defineEmits<{ keyboard: [height: number] }>()
const {
  emailControl, email, validatedEmail, passwordControl, password, validatedPassword, passwordHint,
  confirmationControl, confirmation, validatedConfirmation, focusField, sending, submitted, submit
} = useRegistrationFields()
</script>

<template>
  <view class="mobile-registration-fields">
    <MobileField ref="emailControl"
      :surface="authSupport"
      :auth-support="authSupport"
      :no-bottom-space="noBottomSpace"
      v-model="email"
      :field="fieldPrefix + '-email'"
      label="邮箱"
      placeholder="输入用于登录的邮箱"
      inputmode="email"
      autocomplete="email"
      required
      :show-required-mark="false"
      :maxlength="-1"
      :disabled="sending"
      :focus="focusField === 'email'"
      @keyboard="emit('keyboard', $event)"
      :error="submitted ? validatedEmail : ''"
    />
    <MobileField ref="passwordControl"
      :surface="authSupport"
      :auth-support="authSupport"
      :no-bottom-space="noBottomSpace"
      v-model="password"
      :field="fieldPrefix + '-password'"
      label="密码"
      placeholder="设置登录密码"
      autocomplete="new-password"
      required
      password
      allow-password-reveal
      :show-required-mark="false"
      :maxlength="-1"
      :disabled="sending"
      :hint="submitted && validatedPassword ? undefined : passwordHint"
      :focus="focusField === 'password'"
      @keyboard="emit('keyboard', $event)"
      :error="submitted ? validatedPassword : ''"
    />
    <MobileField ref="confirmationControl"
      :surface="authSupport"
      :auth-support="authSupport"
      :no-bottom-space="noBottomSpace"
      v-model="confirmation"
      :field="fieldPrefix + '-confirmation'"
      label="确认密码"
      placeholder="再次输入登录密码"
      autocomplete="new-password"
      required
      password
      allow-password-reveal
      :show-required-mark="false"
      :maxlength="-1"
      :disabled="sending"
      :focus="focusField === 'confirmation'"
      @keyboard="emit('keyboard', $event)"
      :error="submitted ? validatedConfirmation : ''"
      @confirm="submit"
    />
  </view>
</template>

<style scoped>
.mobile-registration-fields {
  display: flex;
  flex-direction: column;
  min-width: 0;
  /* #ifndef APP */
  gap: var(--mobile-space-3);
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  overflow: visible;
  /* #endif */
}
</style>
