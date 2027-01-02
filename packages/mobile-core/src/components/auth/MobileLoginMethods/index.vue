<script setup lang="ts">
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import { providerIcon } from '../../../utils/account/login/provider-icon'
import { huaweiAccountIcon } from '../../../assets/icons/huawei-account-icon'
import { getUserFacingErrorMessage } from '../../../utils/errors/supabase-errors'
import { onMounted, onUnmounted, ref } from 'vue'
import type { OAuthLoginMethods, OAuthLoginRow } from '../../../api/auth/mobile-oauth'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileLoadError from '../../feedback/MobileLoadError/index.vue'
import MobileSkeleton from '../../feedback/MobileSkeleton/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{ methods: OAuthLoginMethods | null; icons?: Readonly<Record<string, string>> }>()
const rows = ref<OAuthLoginRow[]>([])
const loading = ref(true)
const error = ref('')
const busy = ref('')
const selected = ref<OAuthLoginRow>()
const confirm = ref(false)
let active = true
onUnmounted(() => { active = false })
onMounted(() => { void reload() })

function glyph(name: string) {
  // #ifdef H5
  if (name === 'simple-icons:huawei') return huaweiAccountIcon
  return providerIcon(name, props.icons)
  // #endif
  // #ifndef H5
  return ''
  // #endif
}
function message(reason: unknown) { return getUserFacingErrorMessage(reason, '登录方式暂不可用，请稍后再试') }
async function reload() {
  if (!props.methods) return
  error.value = ''
  loading.value = true
  try {
    const fresh = await props.methods.read()
    if (active) rows.value = fresh
  } catch (reason) {
    if (active) error.value = message(reason)
  } finally { if (active) loading.value = false }
}
function choose(row: OAuthLoginRow) {
  if (busy.value || loading.value || row.disabled) return
  if (row.identity) { selected.value = row; confirm.value = true }
  else void update(row)
}
async function update(row?: OAuthLoginRow) {
  if (!props.methods || !row || busy.value || row.disabled || !active) return
  busy.value = row.channel.key
  try {
    if (row.identity) {
      await props.methods.unlink(row, () => active)
      if (active) showMobileNotice({ title: row.channel.label + '已解绑', icon: 'none' })
    } else {
      const result = await props.methods.link(row, () => active)
      if (result !== 'linked') return
      if (active) showMobileNotice({ title: row.channel.label + '已绑定', icon: 'none' })
    }
  } catch (reason) {
    if (active) showMobileNotice({ title: message(reason), icon: 'none' })
  } finally {
    if (active) busy.value = ''
  }
  if (active) await reload()
}
</script>

<template>
  <MobileEmptyState v-if="!methods" icon="shield" title="暂未开放第三方登录绑定" description="请使用平台账号和密码登录。需要绑定其他登录方式时，请联系平台管理员。" />
  <MobileSkeleton v-else-if="loading" label="正在读取登录方式" row="text" />
  <MobileLoadError v-else-if="error" title="未能读取登录方式" :message="error" @retry="reload" />
  <MobileEmptyState v-else-if="!rows.length" icon="shield" title="暂无其他登录方式" />
  <view v-else class="mobile-group">
    <view v-for="row in rows" :key="row.identity?.id || row.channel.key" class="mobile-row mobile-row--static mobile-business-account__row">
      <view class="mobile-row__icon" :class="{ 'login-method__icon--idle': row.disabled && !row.identity }" aria-hidden="true">
        <view v-if="glyph(row.channel.icon)" class="login-method__glyph" :style="{ maskImage: 'url(' + glyph(row.channel.icon) + ')' }" />
        <MobileIcon v-else name="user" size="var(--mobile-control-icon-size)" :tone="row.disabled && !row.identity ? 'muted' : 'accent'" />
      </view>
      <view class="mobile-row__body">
        <text class="mobile-row__label">{{ row.channel.label }}</text>
        <text v-if="row.identity" class="mobile-row__detail login-method__bound">已绑定</text>
      </view>
      <text v-if="row.identity && row.disabled" class="mobile-row__detail login-method__protected">暂不可解绑</text>
      <MobileAction v-else variant="link" :tone="row.identity ? 'danger' : undefined" class="login-method__action"
        :disabled="Boolean(busy) || row.disabled" :aria-busy="busy === row.channel.key"
        :aria-label="(row.identity ? '解绑' : '绑定') + row.channel.label" @click="choose(row)">
        <text class="login-method__face"
          :class="{ 'login-method__face--idle': row.disabled || (busy && busy !== row.channel.key), 'login-method__face--danger': row.identity }">
          {{ row.disabled ? '暂不可用' : busy === row.channel.key ? '处理中' : row.identity ? '解绑' : '绑定' }}
        </text>
      </MobileAction>
    </view>
  </view>
  <MobileConfirmDialog v-model="confirm" :title="'解绑' + (selected?.channel.label || '') + '登录？'"
    message="解绑后不能再用这种方式登录当前账号。" confirm-text="确认解绑" destructive
    @confirm="update(selected)" />
</template>

<style scoped>
.mobile-row__detail.login-method__bound { color: var(--mobile-status-success-color); }
/* #ifndef APP && VUE3-VAPOR */
.login-method__protected { max-width: 42%; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.login-method__protected { max-width: 112px; flex-shrink: 1; }
/* #endif */
.mobile-row__icon.login-method__icon--idle {
  background-color: var(--mobile-directory-segment-track);
  color: var(--mobile-workspace-muted);
}

/* Keep the hit area separate from the compact face. In particular, uni-button
   would otherwise paint a bright disabled rectangle even in dark appearance. */
.login-method__action.mobile-action,
.login-method__action.mobile-action.mobile-action--disabled {
  --mobile-action-link-padding: 0;
  --mobile-action-link-min-width: var(--mobile-touch-min);
  /* #ifndef APP && VUE3-VAPOR */
  --mobile-action-link-height: var(--mobile-touch-min);
  /* #endif */
  flex-shrink: 0;
  background-color: transparent;
  opacity: 1;
}
.login-method__face {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: var(--mobile-touch-min, 44px);
  font-size: var(--mobile-type-label, 13px);
  font-weight: var(--mobile-font-semibold);
  line-height: 1.4;
  color: var(--mobile-workspace-accent);
}
.login-method__face--danger {
  color: var(--tms-red-strong);
}
.login-method__face.login-method__face--idle {
  color: var(--mobile-workspace-muted);
  font-weight: var(--mobile-font-medium);
}
/* #ifdef H5 */
.login-method__glyph {
  width: var(--mobile-control-icon-size); height: var(--mobile-control-icon-size);
  mask-repeat: no-repeat; mask-position: center; mask-size: contain;
  background-color: currentColor;
}
.login-method__action.mobile-action:focus-visible {
  outline: 2px solid var(--mobile-workspace-focus);
  outline-offset: var(--mobile-hairline);
}
@media (prefers-contrast: more), (forced-colors: active) {
  .login-method__face:not(.login-method__face--idle) { text-decoration: underline; }
}
@media (forced-colors: active) {
  .login-method__face--idle { color: GrayText; }
  .login-method__action.mobile-action:focus-visible { outline-color: Highlight; }
}
/* #endif */
</style>
