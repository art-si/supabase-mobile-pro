<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ sent: boolean }>()
const emit = defineEmits<{ login: []; retry: [] }>()
</script>

<template>
  <view class="mobile-recovery-result">
    <text v-if="sent" class="mobile-recovery-result__notice" role="status">如果邮箱已注册，请在当前浏览器打开邮件里的重置链接。</text>
    <MobileAction class="mobile-recovery-result__login" tone="primary" block @click="emit('login')">返回登录</MobileAction>
    <MobileAction v-if="sent" variant="link" @click="emit('retry')">更换邮箱</MobileAction>
  </view>
</template>

<style scoped>
.mobile-recovery-result {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  gap: var(--mobile-space-3);
}
.mobile-recovery-result__notice {
  color: var(--mobile-workspace-muted);
  font-size: var(--mobile-type-label);
  line-height: 1.5;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-recovery-result__login {
  margin-top: var(--mobile-space-2);
  min-height: var(--mobile-auth-submit-height);
}
/* #ifdef APP-HARMONY */
.mobile-recovery-result__notice { margin-bottom: 12px; }
.mobile-recovery-result__login { margin-bottom: 12px; --mobile-inline-label-weight: 700; }
/* #endif */
</style>
