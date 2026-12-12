<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { OAuthLoginMethods, OAuthLoginRow } from '../mobile-oauth'
import MobileAction from './MobileAction.vue'
import MobileConfirmDialog from './MobileConfirmDialog.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileIcon from './MobileIcon.vue'
import MobileLoadError from './MobileLoadError.vue'
import MobileSkeleton from './MobileSkeleton.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{ methods: OAuthLoginMethods; icons: Readonly<Record<string, string>> }>()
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
  if (Object.prototype.hasOwnProperty.call(props.icons, name)) {
    const file = 'static/auth-icons/' + props.icons[name] + '.png'
    return new URL((import.meta.env.BASE_URL || './').replace(/\/?$/, '/') + file, document.baseURI).href
  }
  // #endif
  return ''
}
function message(reason: unknown) { return reason instanceof Error ? reason.message : '请稍后再试' }
async function reload() {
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
  if (!row || busy.value || row.disabled || !active) return
  busy.value = row.channel.key
  try {
    if (row.identity) {
      await props.methods.unlink(row, () => active)
      if (active) uni.showToast({ title: row.channel.label + '已解绑', icon: 'none' })
    } else {
      await props.methods.link(row, () => active)
      return
    }
  } catch (reason) {
    if (active) uni.showToast({ title: message(reason), icon: 'none' })
  } finally {
    if (active) busy.value = ''
  }
  if (active) await reload()
}
</script>

<template>
  <MobileSkeleton v-if="loading" label="正在读取登录方式" row="text" />
  <MobileLoadError v-else-if="error" title="未能读取登录方式" :message="error" @retry="reload" />
  <MobileEmptyState v-else-if="!rows.length" icon="shield" title="暂无其他登录方式" />
  <view v-else class="mobile-group">
    <view v-for="row in rows" :key="row.identity?.id || row.channel.key" class="mobile-row mobile-business-account__row">
      <view class="mobile-row__icon" aria-hidden="true">
        <view v-if="glyph(row.channel.icon)" class="login-method__glyph" :style="{ maskImage: 'url(' + glyph(row.channel.icon) + ')' }" />
        <MobileIcon v-else name="user" size="17px" />
      </view>
      <view class="mobile-row__body">
        <text class="mobile-row__label">{{ row.channel.label }}</text>
        <text v-if="row.identity" class="mobile-row__detail">已绑定</text>
      </view>
      <text v-if="row.identity && row.disabled" class="mobile-row__detail">需密码登录解绑</text>
      <MobileAction v-else variant="link" :tone="row.identity ? 'danger' : undefined" class="login-method__action" :disabled="Boolean(busy) || row.disabled"
        :aria-label="(row.identity ? '解绑' : '绑定') + row.channel.label" :loading="busy === row.channel.key"
        @click="choose(row)">{{ row.identity ? '解绑' : '绑定' }}</MobileAction>
    </view>
  </view>
  <MobileConfirmDialog v-model="confirm" :title="'解绑' + (selected?.channel.label || '') + '登录？'"
    message="解绑后不能再用这种方式登录当前账号。" confirm-text="确认解绑" destructive
    @confirm="update(selected)" />
</template>

<style scoped>
.login-method__action {
  --mobile-action-link-min-width: var(--mobile-touch-min);
  --mobile-action-link-height: var(--mobile-touch-min);
  --mobile-action-link-font-size: var(--mobile-type-body);
}
/* #ifdef H5 */
.login-method__glyph {
  width: var(--mobile-control-icon-size); height: var(--mobile-control-icon-size);
  mask-repeat: no-repeat; mask-position: center; mask-size: contain;
  background-color: var(--mobile-workspace-accent);
}
/* #endif */
</style>
