<script setup lang="ts">
import type { useRegistrationPage } from '../../../composables/forms/registration-page'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileCheckbox from '../../forms/MobileCheckbox/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileRegistrationFields from '../MobileRegistrationFields/index.vue'
import MobileSkeleton from '../../feedback/MobileSkeleton/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  form: ReturnType<typeof useRegistrationPage>
  checkedColor: string
}>()
const emit = defineEmits<{ back: [] }>()
// The page owns a single set of refs for the lifetime of this form.
const {
  options, sending, registered, policyError, unavailable, refreshPolicy, submit, accepted, consentError, privacyVisible,
  submitError, prefix, formId, consentId, keyboardInset, onRegistrationKeyboard
} = props.form
</script>

<template>
  <view class="registration">
    <template v-if="registered">
      <text class="registration__summary" role="status">如果账号需要审核，请在管理员启用后登录。</text>
      <MobileAction class="registration__submit" tone="primary" block @click="emit('back')">返回登录</MobileAction>
    </template>

    <MobileSkeleton v-else-if="!options && !policyError" class="registration__skeleton" label="正在读取注册配置" bare :field-heights="[48, 48, 48]" />

    <MobileEmptyState v-else-if="policyError || unavailable" :icon="policyError ? 'warning' : 'lock'"
      :title="policyError ? '注册暂不可用' : '暂不能注册'" :description="policyError || unavailable" announce="alert" show-actions>
      <MobileAction v-if="policyError" class="registration__submit" tone="primary" block @click="refreshPolicy">重新加载</MobileAction>
      <MobileAction v-else variant="link" @click="emit('back')">返回登录</MobileAction>
    </MobileEmptyState>

    <view v-else :id="formId" class="registration__form">
      <MobileRegistrationFields :field-prefix="prefix" auth-support no-bottom-space @keyboard="onRegistrationKeyboard" />

      <view :id="consentId" class="registration__consent">
        <MobileCheckbox
          v-model="accepted"
          :disabled="sending"
          aria-label="我已阅读并同意注册隐私说明"
          shape="circle" :checked-color="checkedColor" unchecked-color="#66738a" indicator-size="20px"
          :aria-invalid="Boolean(consentError)"
          :aria-describedby="consentError ? consentId + '-error' : undefined"
        >
          <text class="registration__consent-text">我已阅读并同意</text>
        </MobileCheckbox>
        <MobileAction class="registration__privacy" variant="link" :disabled="sending" @click="privacyVisible = true">注册隐私说明</MobileAction>
      </view>
      <text v-if="consentError" :id="consentId + '-error'" class="registration__error" role="alert">{{ consentError }}</text>
      <text v-if="submitError" class="registration__error" role="alert">{{ submitError }}</text>
      <MobileAction
        class="registration__submit"
        variant="auth"
        tone="primary"
        block
        :disabled="sending"
        :aria-busy="sending"
        @click="submit"
      ><text class="registration__submit-label">{{ sending ? '正在注册…' : '注册账号' }}</text></MobileAction>
    </view>
    <!-- #ifdef APP-ANDROID && VUE3-VAPOR -->
    <view v-if="keyboardInset > 0" :style="{ height: keyboardInset + 'px', flexShrink: 0 }" />
    <!-- #endif -->
  </view>
</template>

<style scoped>
.registration, .registration__form { display: flex; flex-direction: column; min-width: 0; }
/* #ifndef APP */
.registration, .registration__form { gap: var(--mobile-space-3); }
.registration__consent { column-gap: var(--mobile-space-1, 4px); }
/* #endif */
.registration__summary { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-body); line-height:1.5; }
.registration__consent { display:flex; flex-direction:row; flex-wrap:wrap; align-items:center; }
.registration__consent-text { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-label); line-height:1.5; }
.registration__error { display:block; color:var(--tms-red-strong); font-size:var(--mobile-type-label); line-height:1.5; overflow-wrap:anywhere; }
.registration__submit { margin-top:var(--mobile-space-2); min-height:var(--mobile-auth-submit-height); }
/* #ifdef APP && VUE3-VAPOR */
.registration, .registration__form, .registration__consent { overflow: visible; }
.registration__consent, .registration__summary, .registration__error { margin-bottom:var(--mobile-auth-field-gap, 12px); }
.registration__privacy { margin-left:4px; }
.registration__submit-label { line-height:1.5; }
/* #endif */
.registration__submit-label { color:var(--mobile-workspace-on-accent, #fff); font-size:var(--mobile-type-body, 16px); font-weight:700; }
</style>
