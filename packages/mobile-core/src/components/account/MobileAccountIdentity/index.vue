<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })

const props = defineProps<{ name: string; detail?: string; initials?: boolean; avatarUrl?: string }>()
const emit = defineEmits<{ 'avatar-error': [url: string] }>()
const loadedAvatarUrl = ref('')
const initial = computed(() => props.initials ? Array.from(props.name.trim())[0] : '')
const avatarReady = computed(() => Boolean(props.avatarUrl && loadedAvatarUrl.value === props.avatarUrl))
// Bind events to the request that rendered this image. A late event from
// an earlier URL must not mark its replacement as loaded or broken.
const avatarSources = computed(() => props.avatarUrl ? [props.avatarUrl] : [])
function avatarResult(url: string, loaded: boolean) {
  if (props.avatarUrl !== url) return
  loadedAvatarUrl.value = loaded ? url : ''
  if (!loaded) emit('avatar-error', url)
}
</script>

<template>
  <view class="mobile-group mobile-account-card">
    <view class="mobile-row mobile-row--static mobile-account-identity">
      <view class="mobile-icon-box mobile-account-identity__avatar" aria-hidden="true">
        <template v-if="!avatarReady">
          <text v-if="initial" class="mobile-account-identity__initial">{{ initial }}</text>
          <MobileIcon v-else name="user" size="22px" tone="accent" />
        </template>
        <image
          v-for="url in avatarSources" :key="url" :src="url" mode="aspectFill"
          class="mobile-account-identity__photo" :class="{ 'mobile-account-identity__photo--ready': avatarReady }"
          @load="avatarResult(url, true)" @error="avatarResult(url, false)"
        />
      </view>
      <view class="mobile-row__body mobile-account-identity__copy">
        <text class="mobile-account-identity__name" role="heading" aria-level="2">{{ name }}</text>
        <text v-if="detail" class="mobile-row__detail mobile-account-identity__detail">{{ detail }}</text>
      </view>
      <slot name="action" />
    </view>
    <slot name="details" />
  </view>
</template>

<style scoped lang="scss">
/* #ifndef APP && VUE3-VAPOR */
.mobile-account-card { width: 100%; box-sizing: border-box; }
.mobile-account-identity.mobile-row { padding-block: 16px; }
.mobile-account-identity__copy { flex: 1; min-width: 0; }
/* #ifndef APP */
.mobile-account-identity.mobile-row { gap: 12px; }
.mobile-account-identity__copy { gap: 4px; }
/* #endif */
/* #endif */

.mobile-account-identity__avatar {
  position: relative;
  width: 48px;
  height: 48px;
  overflow: hidden;
  border-radius: 16px;
  color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  background: var(--tms-primary-soft, var(--smis-primary-soft));
  font-size: var(--mobile-account-avatar-font-size, max(20px, 1.25rem));
  font-weight: 700;
}

.mobile-account-identity__photo {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.mobile-account-identity__photo--ready { opacity: 1; }
.mobile-account-identity__name {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  font-size: var(--mobile-type-title, clamp(1.125rem, 5.2vw, 1.375rem));
  font-weight: 700;
  line-height: 1.35;
}

.mobile-account-identity__detail { font-size: var(--mobile-type-label, max(13px, .8125rem)); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-account-identity {
  padding-top: var(--mobile-account-inset, var(--mobile-identity-inset, 16px));
  padding-bottom: var(--mobile-account-inset, var(--mobile-identity-inset, 16px));
}
.mobile-account-identity__name { font-size: var(--mobile-identity-name-size, var(--mobile-type-title, 20px)); }
.mobile-account-identity__avatar { margin-right: var(--mobile-space-3, 12px); }
.mobile-account-identity__copy { --mobile-row-text-gap: 4px; }
/* #ifdef APP-HARMONY */
.mobile-account-identity {
  padding-left: var(--mobile-account-row-inset, 16px);
  padding-right: var(--mobile-account-row-inset, 16px);
}
.mobile-account-identity__detail {
  margin-top: var(--mobile-account-detail-gap, 0px);
  font-size: var(--mobile-account-detail-size, var(--mobile-type-label, 13px));
}
/* #endif */
.mobile-account-identity__initial { color: var(--mobile-workspace-accent, #127464); font-size: var(--mobile-account-initial-size, 20px); font-weight: 700; }
/* #endif */
</style>
