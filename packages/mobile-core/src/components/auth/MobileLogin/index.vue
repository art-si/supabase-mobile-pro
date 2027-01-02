<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileCheckbox from '../../forms/MobileCheckbox/index.vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import { THEME_PRESETS } from '../../../stores/appearance/theme'
// #ifdef APP && VUE3-VAPOR
import MobileGlassInputLayer from '../../glass/surfaces/MobileGlassInputLayer/index.vue'
import { useAppearancePreference } from '../../../composables/appearance/appearance-preference'
declare const __MOBILE_TMS_SC__: number[] | null
// #endif
// #ifdef H5
import { useEditingViewport } from '../../../composables/layout/visible-viewport'
// #endif
import { nativeFieldOf, syncNativeField, useNativeFieldAttributes } from '../../../composables/forms/form-focus'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { onHide, onShow } from '@dcloudio/uni-app'
import { onScopeDispose } from 'vue'
import { workspaceScrollBodyKey } from '../../../composables/forms/form-focus'
import { getSafeTop } from '../../../composables/layout/system-insets'
// #endif
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
import { wechatPhoneCode, type WechatPhoneEvent } from '../../../api/auth/wechat-phone-login'

defineOptions({ options: { styleIsolation: 'apply-shared' } })

interface LoginBrand {
  name: string
  badge: string
  eyebrow?: string
  title: string
  description: string
  benefits?: readonly string[]
}

const props = withDefaults(defineProps<{
  themeName: string
  themeScope?: 'tms' | 'smis'
  presentation?: 'panel' | 'plain' | 'workbench'
  backdropSrc?: string
  brand: LoginBrand
  accountLabel: string
  accountPlaceholder: string
  accountHint?: string
  rememberKey: string
  resetVersion?: number
  helpText?: string
  forgotPasswordText: string
  forgotPasswordAction?: () => void
  authenticate: (account: string, password: string) => Promise<void>
  explainError: (error: unknown, channel?: 'phone') => string
  validateAccount?: (account: string) => string
  authenticatePhone?: (code: string) => Promise<void>
  notice?: string
}>(), { themeScope: 'tms', presentation: 'panel' })
const glass = useControlGlass()
const isWorkbench = computed(() => props.presentation === 'workbench')
const isPlain = computed(() => props.presentation !== 'panel')
// Native inputs do not inherit the H5 page font. Keep other profiles on their own face.
const loginInputStyle = {
  // #ifdef APP && VUE3-VAPOR
  ...(typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__ ? { fontFamily: 'TmsSC400' } : {})
  // #endif
}
const fieldIconSize = computed(() => isWorkbench.value ? '18px' : '34rpx')
const fieldIconTone = computed<'muted' | undefined>(() => {
  // #ifdef APP-ANDROID || APP-HARMONY
  if (isWorkbench.value) return 'muted'
  // #endif
  return undefined
})
// #ifdef APP-ANDROID || APP-HARMONY
const fieldIconColor = computed(() => isWorkbench.value
  ? 'var(--mobile-workspace-muted, #66738a)' : 'var(--' + props.themeScope + '-muted, #66738a)')
// #endif
const emit = defineEmits<{ success: [] }>()
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
const accountInputStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const family = systemInsets.value['--mobile-display-family']
  if (family) return { fontFamily: family }
  // #endif
  return loginInputStyle
})
const shortWorkbench = computed(() => isWorkbench.value && systemInsets.value['--mobile-auth-short-landscape'] === '1')
// #ifdef APP && VUE3-VAPOR
const workspaceMaterial = computed(() => isWorkbench.value && glass.value && systemInsets.value['--mobile-auth-workspace-material'] === '1')
// #endif

const accountPainted = ref(false)
const passwordPainted = ref(false)
const account = ref('')
const separateAccountClear = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return isWorkbench.value && glass.value && account.value.length > 0
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
const password = ref('')
const passwordVisible = ref(false)
const remember = ref(true)
const loading = ref(false)
const phoneLoading = ref(false)
const phoneError = ref('')
const recoveryVisible = ref(false)
const accountError = ref('')
const passwordError = ref('')
const loginError = ref('')
type LoginField = 'account' | 'password'
const focusField = ref<LoginField | ''>('')
const fieldIds = { account: 'mobile-login-account', password: 'mobile-login-password' }
// #ifdef APP-HARMONY && VUE3-VAPOR
const scrollBody = inject<() => string | undefined>(workspaceScrollBodyKey, () => undefined)
const loginInset = ref(0)
// #endif
function loginKeyboard(event: { detail?: { height?: number } }, field: LoginField) {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  const id = scrollBody()
  if (!isWorkbench.value || !id || (focusField.value && field !== focusField.value)) return
  const height = event.detail?.height ?? 0
  if (!height) {
    loginInset.value = 0
    return
  }
  const native = uni as typeof uni & {
    getElementById?(id: string): {
      getBoundingClientRect(): { top: number; bottom: number; height: number }
      scrollBy(x: number, y: number): void
    } | null
  }
  const form = native.getElementById?.('mobile-login-form')?.getBoundingClientRect()
  const bottom = uni.getWindowInfo().windowHeight - height
  const top = getSafeTop()
  // If the full form won't fit, leave the active input to native panning.
  if (!form || form.bottom <= bottom - 12 || form.height + top + 24 > bottom) return
  let distance = form.bottom - bottom + 12
  // Scroll the entire brand behind the status cover if it would be clipped.
  const brand = native.getElementById?.('mobile-login-brand')?.getBoundingClientRect()
  if (brand && brand.top - distance < top && brand.bottom - distance > top) {
    distance = Math.min(brand.bottom - top + 1, form.top - top - 12)
  }
  loginInset.value = height
  void nextTick(() => {
    if (loginInset.value === height) native.getElementById?.(id)?.scrollBy(0, distance)
  })
  // #endif
}
const accountDescription = computed(() => [(!isPlain.value && props.accountHint || isPlain.value && props.brand.description) && 'mobile-login-hint', accountError.value && 'mobile-login-account-error'].filter(Boolean).join(' ') || undefined)
const passwordDescription = computed(() => passwordError.value ? 'mobile-login-password-error' : undefined)
const accountControl = useNativeFieldAttributes(() => ({
  id: labelTarget('account'),
  name: 'username',
  placeholder: props.accountPlaceholder,
  'aria-label': props.accountLabel,
  'aria-invalid': accountError.value ? 'true' : undefined,
  'aria-required': 'true',
  'aria-describedby': accountDescription.value,
  autocomplete: 'username',
  autocapitalize: 'off',
  spellcheck: 'false'
}))
const passwordPlaceholder = '请输入登录密码'
const passwordControl = useNativeFieldAttributes(() => ({
  id: labelTarget('password'),
  name: 'password',
  placeholder: passwordPlaceholder,
  'aria-label': '登录密码',
  'aria-invalid': passwordError.value ? 'true' : undefined,
  'aria-required': 'true',
  'aria-describedby': passwordDescription.value,
  autocomplete: 'current-password'
}))

const themeTokens = [
  'primary-rgb',
  'primary-soft',
  'bg',
  'primary',
  'primary-bright',
  'text-strong',
  'text-secondary',
  'muted',
  'material-regular',
  'shadow-floating',
  'green-strong',
  'green-soft',
  'line',
  'apple-duration-fast',
  'apple-ease',
  'red-strong',
  'primary-deep',
  'shadow-primary',
  'light',
  'surface',
]
const nativeTheme = computed(() => THEME_PRESETS.find(
  preset => props.themeName.endsWith('-' + preset.id)
) ?? THEME_PRESETS[0])
// Native fields use mutually exclusive frames. Focus and validation apply to both.
const workbenchField = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (glass.value) return false
  // #endif
  return isWorkbench.value
})
const primaryButtonStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  // The submit label uses --mobile-workspace-on-accent in both appearances.
  const accent = isWorkbench.value && systemInsets.value['--mobile-workspace-accent']
  return { backgroundColor: accent || nativeTheme.value.color }
  // #endif
  return {}
})
// #ifdef H5
const keyboardGap = ref(0)
function revealLoginField() {
  if (!focusField.value) return
  const input = nativeFieldOf(focusField.value === 'account' ? accountControl.value : passwordControl.value)
  if (!input || input !== document.activeElement) return
  const viewport = window.visualViewport
  if (viewport && viewport.scale !== 1) return
  const top = viewport?.offsetTop || 0
  const height = viewport?.height ?? window.innerHeight
  const control = input.closest<HTMLElement>('.login-form__control') ?? input
  const form = input.closest<HTMLElement>('.login-form')
  // WebViews that overlay the IME still centre relative to the full page.
  // Bring both inputs and submit into view if they fit, otherwise just the active control.
  const target = form && form.offsetHeight + 24 <= height && (keyboardGap.value || height < 480) ? form : control
  const rect = target.getBoundingClientRect()
  if (rect.top < top + 8 || rect.bottom > top + height - 12) {
    target.style.scrollMarginTop = (top + 12) + 'px'
    target.scrollIntoView({ block: 'start', inline: 'nearest' })
    target.style.removeProperty('scroll-margin-top')
  }
}
const editingViewportHeight = ref(0)
useEditingViewport(() => !!focusField.value, height => {
  const visual = window.visualViewport
  keyboardGap.value = height && visual ? Math.max(0, window.innerHeight - visual.height - visual.offsetTop) : 0
  editingViewportHeight.value = height
})
watch([focusField, editingViewportHeight], ([field, height], [previous], cleanup) => {
  if (!field || (!height && field === previous)) return
  // WebViews can recompute viewport units after the resize event and first paint.
  const frame = requestAnimationFrame(revealLoginField)
  const page = height ? document.activeElement?.closest('.login-page') : null
  const observer = page && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(revealLoginField) : undefined
  if (page && observer) {
    observer.observe(page, { box: 'border-box' })
    const hero = page.querySelector('.login-page__hero')
    if (hero) observer.observe(hero)
  }
  cleanup(() => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
  })
}, { flush: 'post' })
// #endif
// #ifdef APP && VUE3-VAPOR
const authAppearance = isWorkbench.value ? useAppearancePreference() : undefined
// #endif
const lightLoginFields = computed(() => {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  if (workspaceMaterial.value && !authAppearance?.isDark.value) {
    return systemInsets.value['--mobile-glass-track'] !== '#34353b'
  }
  // #endif
  return false
})
// Android clips shadows at the control boundary but still draws its own border.
const androidLoginShadow = computed(() => {
  // #ifdef APP-ANDROID && VUE3-VAPOR
  return workspaceMaterial.value
  // #endif
  return false
})
const themeVariables = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (authAppearance) {
    if (workspaceMaterial.value) return { backgroundColor: 'transparent' }
    const fallback = authAppearance.isDark.value ? '#1c1c1e' : '#eaedf1'
    return { backgroundColor: `var(--mobile-auth-canvas, ${fallback})` }
  }
  return {}
  // #endif
  const styles = Object.fromEntries(themeTokens.map(token => [
    '--login-' + token, 'var(--' + props.themeScope + '-' + token + ')'
  ]))
  // #ifdef MP-WEIXIN
  if (isWorkbench.value && glass.value) styles.backgroundColor = 'transparent'
  // #endif
  // #ifdef H5
  if (keyboardGap.value) styles.paddingBottom = keyboardGap.value + 24 + 'px'
  // #endif
  return styles
})

watch(account, () => { accountError.value = ''; loginError.value = '' })
watch(password, value => {
  if (!value) passwordVisible.value = false
  passwordError.value = ''
  loginError.value = ''
})

function labelTarget(field: LoginField) {
  // #ifdef H5
  return fieldIds[field] + '-input'
  // #endif
  return fieldIds[field]
}

function focusInput(field: LoginField) {
  if (loading.value) return
  focusField.value = field
  // #ifdef H5
  nativeFieldOf(field === 'account' ? accountControl.value : passwordControl.value)?.focus()
  // #endif
}

function fieldFocused(field: LoginField) {
  if (field === 'account') syncNativeField(accountControl.value, account.value)
  else syncNativeField(passwordControl.value, password.value)
  focusField.value = field
}

function blurInput(field: LoginField) {
  if (focusField.value === field) focusField.value = ''
}

// #ifdef APP-HARMONY && VUE3-VAPOR
let accountClearRevision = 0
let accountComposing = false
let loginHidden = false
function cancelAccountFocus() { accountClearRevision++ }
watch([account, focusField, loading, recoveryVisible, isWorkbench, glass], cancelAccountFocus, { flush: 'sync' })
onHide(() => { loginHidden = true; accountComposing = false; cancelAccountFocus() })
onShow(() => { loginHidden = false })
onScopeDispose(cancelAccountFocus)
// #endif

function trackAccountInput(event: { detail: number | { cursor?: number; composing?: boolean } }) {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  if (typeof event.detail === 'number') return
  accountComposing = !!event.detail?.composing
  if (accountComposing) cancelAccountFocus()
  // #endif
}

function clearAccount() {
  if (loading.value) return
  // #ifdef APP-HARMONY && VUE3-VAPOR
  if (separateAccountClear.value) {
    if (loginHidden || recoveryVisible.value) return
    account.value = ''
    if (accountComposing) return
    // On a second tap ArkUI can still report the account as focused. Let
    // the clear button disappear before issuing a fresh false → true edge.
    focusField.value = ''
    const revision = ++accountClearRevision
    void nextTick(() => {
      if (revision === accountClearRevision && !account.value && !focusField.value) focusInput('account')
    })
    return
  }
  // #endif
  // #ifdef APP && VUE3-VAPOR
  if (focusField.value === 'account') {
    account.value = ''
    focusField.value = ''
    void nextTick(() => {
      if (!account.value && !focusField.value && !recoveryVisible.value) focusInput('account')
    })
    return
  }
  // #endif
  focusInput('account')
  account.value = ''
}

function togglePassword() {
  if (loading.value) return
  syncNativeField(accountControl.value, account.value)
  syncNativeField(passwordControl.value, password.value)
  passwordVisible.value = !passwordVisible.value
}

function restoreAccount() {
  try {
    const cached: unknown = uni.getStorageSync(props.rememberKey)
    if (typeof cached === 'string') account.value = cached
  } catch {
    // The login form remains usable when the device disables local storage.
  }
}

onMounted(restoreAccount)
// #ifdef APP-ANDROID && VUE3-VAPOR
watch(() => props.resetVersion, () => {
  password.value = ''
  passwordVisible.value = false
  focusField.value = ''
  recoveryVisible.value = false
  accountError.value = passwordError.value = loginError.value = phoneError.value = ''
  remember.value = true
  account.value = ''
  restoreAccount()
}, { flush: 'sync' })
// #endif

function saveAccount(value: string) {
  try {
    if (remember.value) uni.setStorageSync(props.rememberKey, value)
    else uni.removeStorageSync(props.rememberKey)
  } catch {
    showMobileNotice({ title: '当前设备无法保存账号', kind: 'warning' })
  }
}

async function submit() {
  if (loading.value || phoneLoading.value) return
  let identifier = account.value
  let secret = password.value
  // #ifdef H5
  // Uni's H5 input sync is throttled. Use the visible text on immediate submit/autofill.
  identifier = nativeFieldOf(accountControl.value)?.value ?? identifier
  secret = nativeFieldOf(passwordControl.value)?.value ?? secret
  // #endif
  const value = identifier.trim()
  accountError.value = value ? (props.validateAccount?.(value) ?? '') : '请输入' + props.accountLabel
  passwordError.value = secret ? '' : passwordPlaceholder
  loginError.value = ''
  focusField.value = ''
  if (accountError.value || passwordError.value) {
    await nextTick()
    focusInput(accountError.value ? 'account' : 'password')
    return
  }
  // Never leave a revealed password on screen while the request is pending.
  passwordVisible.value = false
  loading.value = true
  try {
    await props.authenticate(value, secret)
    saveAccount(value)
    password.value = ''
    passwordVisible.value = false
    emit('success')
  } catch (error) {
    loginError.value = props.explainError(error)
  } finally {
    loading.value = false
  }
}

// #ifdef MP-WEIXIN
async function phoneLogin(event?: WechatPhoneEvent) {
  if (!props.authenticatePhone || phoneLoading.value || loading.value) return
  const code = wechatPhoneCode(event)
  if (!code) {
    phoneError.value = '未取得手机号授权，可以重试或用账号密码登录。'
    return
  }
  phoneError.value = ''
  phoneLoading.value = true
  try {
    await props.authenticatePhone(code)
    password.value = ''
    passwordVisible.value = false
    emit('success')
  } catch (error) {
    phoneError.value = props.explainError(error, 'phone')
  } finally {
    phoneLoading.value = false
  }
}
// #endif

function forgotPassword() {
  if (loading.value || phoneLoading.value) return
  if (props.forgotPasswordAction) { props.forgotPasswordAction(); return }
  if (isPlain.value) {
    recoveryVisible.value = true
    return
  }
  showMobileNotice({ title: props.forgotPasswordText })
}
</script>

<template>
<wd-config-provider :theme="themeName">
  <view class="login-page page" :class="['login-page--' + nativeTheme.id, { 'login-page--plain': isPlain, 'login-page--workbench': isWorkbench }]" :style="[themeVariables, systemInsets]">
    <image v-if="isPlain && backdropSrc && !shortWorkbench" class="login-page__backdrop" :class="{ 'login-wb-backdrop': isWorkbench }" :src="backdropSrc" :mode="isWorkbench ? 'scaleToFill' : 'aspectFill'" aria-hidden="true" alt="" />
    <template v-if="!isPlain">
      <view class="login-page__orb login-page__orb--one" />
      <view class="login-page__orb login-page__orb--two" />
      <view class="login-page__grid" />
    </template>

    <view class="login-page__hero" :class="{ 'login-page__hero--plain': isPlain, 'login-wb-hero': isWorkbench, 'login-wb-hero--short': shortWorkbench }">
      <view id="mobile-login-brand" class="login-page__brand" :class="{ 'login-wb-brand': isWorkbench, 'login-wb-brand--short': shortWorkbench }">
        <slot name="logo">
          <view class="login-page__mark" aria-hidden="true">
            <view class="login-page__mark-main" />
            <view class="login-page__mark-dots">
              <text class="login-page__mark-dot login-page__mark-dot--left" />
              <text class="login-page__mark-dot login-page__mark-dot--top" />
              <text class="login-page__mark-dot login-page__mark-dot--bottom" />
            </view>
          </view>
        </slot>
        <text class="login-page__name" :class="{ 'login-page__name--plain': isPlain, 'login-wb-name': isWorkbench }">{{ brand.name }}</text>
        <text v-if="brand.badge" class="login-page__badge" :class="{ 'login-page__badge--plain': isPlain, 'login-wb-badge': isWorkbench }">{{ brand.badge }}</text>
      </view>
      <text v-if="brand.eyebrow" class="login-page__eyebrow">{{ brand.eyebrow }}</text>
      <text class="login-page__title" :class="{ 'login-page__title--plain': isPlain, 'login-wb-title': isWorkbench, 'login-wb-title--short': shortWorkbench }" role="heading" aria-level="1">{{ brand.title }}</text>
      <text v-if="brand.description" :id="isPlain ? 'mobile-login-hint' : undefined" class="login-page__description" :class="{ 'login-page__description--plain': isPlain }">{{ brand.description }}</text>
      <view v-if="brand.benefits && brand.benefits.length" class="login-page__trust">
        <view v-for="benefit in brand.benefits" :key="benefit" class="login-page__trust-item">
          <view class="login-page__trust-dot" />
          <text class="login-page__trust-label">{{ benefit }}</text>
        </view>
      </view>
    </view>

    <view id="mobile-login-form" class="login-form" :class="[isPlain ? 'login-form--plain' : 'login-form--panel', { 'login-wb-form': isWorkbench, 'login-wb-shadow-host': lightLoginFields || androidLoginShadow }]" role="form" :aria-label="brand.badge + '账号登录'">
      <view v-if="!isPlain" class="login-form__head">
        <view class="login-form__head-copy">
          <text class="login-form__title" role="heading" aria-level="2">账号登录</text>
          <text id="mobile-login-hint" class="login-form__hint">{{ accountHint }}</text>
        </view>
        <text class="login-form__secure">安全登录</text>
      </view>
      <view class="login-form__control" :class="{ 'login-form__control--error': accountError, 'login-wb-shadow-room': lightLoginFields || androidLoginShadow }">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <text class="login-form__label" :class="{ 'login-form__label--plain': isPlain, 'login-wb-label': isWorkbench }" @click="focusInput('account')">{{ accountLabel }}</text>
        <!-- #endif -->
        <!-- #ifndef APP -->
        <label class="login-form__label" :class="{ 'login-form__label--plain': isPlain, 'login-wb-label': isWorkbench }" :for="labelTarget('account')" @click="focusInput('account')">{{ accountLabel }}</label>
        <!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view class="login-account-row">
          <!-- The fallback button takes 1.25 diameters of flex space until
               paint. Keep both lenses on the full row throughout that swap. -->
          <view v-if="workspaceMaterial" class="login-account-lenses" aria-hidden="true">
            <MobileGlassInputLayer raised :apart="separateAccountClear" @paint="accountPainted = $event" />
          </view>
        <!-- #endif -->
        <view class="login-form__field login-account-field" :class="{ 'login-form__field--plain': isPlain, 'login-form__field--focused': focusField === 'account', 'login-form__field--error': accountError, 'login-wb-field': workbenchField, 'login-wb-lens': isWorkbench && glass, 'login-wb-field-focused': isWorkbench && focusField === 'account', 'login-wb-lens-resting': lightLoginFields && focusField !== 'account' && !accountError, 'login-wb-field-error': isWorkbench && accountError, 'login-wb-lens-painted': accountPainted }">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view v-if="isWorkbench && glass && accountError" class="login-form__error-outline" aria-hidden="true"
            :class="{ 'login-form__error-outline--split': accountPainted && separateAccountClear }" />
          <!-- #endif -->
            <MobileIcon name="user" :size="fieldIconSize" :tone="fieldIconTone" />
          <input
            :id="fieldIds.account"
            ref="accountControl"
            class="login-form__input"
            :class="{ 'login-form__input--plain': isPlain, 'login-wb-input': isWorkbench, 'login-account-input--split': separateAccountClear, 'login-account-input--drop': separateAccountClear && accountPainted }"
            :style="accountInputStyle"
            v-model="account"
            name="username"
            :aria-label="accountLabel"
            :aria-invalid="accountError ? true : undefined"
            aria-required="true"
            :aria-describedby="accountDescription"
            :focus="focusField === 'account'"
            :placeholder="account ? '' : accountPlaceholder"
            :placeholder-style="isWorkbench ? 'color: var(--mobile-workspace-muted)' : 'color: var(--login-muted)'"
            autocomplete="username"
            type="text"
            :cursor-spacing="16" confirm-type="next"
            :maxlength="-1"
            :disabled="loading"
            @input="trackAccountInput"
            @focus="fieldFocused('account')"
            @keyboardheightchange="loginKeyboard($event, 'account')"
            @blur="blurInput('account')"
            @confirm="focusInput('password')"
          />
          <!-- #ifdef H5 -->
          <Transition name="glass-cross">
          <!-- #endif -->
          <MobileAction
            v-if="account && !separateAccountClear"
            class="login-form__affordance" :class="{ 'login-wb-affordance': isWorkbench }"
            variant="icon"
            :disabled="loading"
            aria-label="清除账号"
            @mousedown.prevent
            @click="clearAccount"
          >
            <!-- #ifdef APP && VUE3-VAPOR -->
            <!-- #ifdef APP-ANDROID || APP-HARMONY -->
            <wd-icon :name="glass ? 'close' : 'close-circle'" :size="fieldIconSize" :color="fieldIconColor" aria-hidden="true" />
            <!-- #endif -->
            <!-- #ifndef APP-ANDROID || APP-HARMONY -->
            <MobileIcon name="close" :size="fieldIconSize" color="#66738a" />
            <!-- #endif -->
            <!-- #endif -->
            <!-- #ifndef APP -->
            <wd-icon :name="glass ? 'close' : 'close-circle'" :size="fieldIconSize" aria-hidden="true" />
            <!-- #endif -->
          </MobileAction>
          <!-- #ifdef H5 -->
          </Transition>
          <!-- #endif -->
        </view>
        <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileAction v-if="separateAccountClear" class="login-account-clear"
            :class="{ 'login-account-clear--painted': accountPainted }"
            :variant="accountPainted || lightLoginFields ? 'plain' : 'icon'" :glass-material="accountPainted ? undefined : 'clear'"
            :disabled="loading" aria-label="清除账号" @click="clearAccount">
            <wd-icon v-if="!accountPainted" name="close" :size="fieldIconSize" :color="fieldIconColor" aria-hidden="true" />
          </MobileAction>
        </view>
        <!-- #endif -->
        <text v-if="accountError" id="mobile-login-account-error" class="login-form__error" role="alert">{{ accountError }}</text>
      </view>
      <view class="login-form__control login-form__control--password" :class="{ 'login-form__control--plain-password': isPlain, 'login-wb-password': isWorkbench, 'login-form__control--error': passwordError, 'login-wb-shadow-room': lightLoginFields || androidLoginShadow }">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <text class="login-form__label" :class="{ 'login-form__label--plain': isPlain, 'login-wb-label': isWorkbench }" @click="focusInput('password')">登录密码</text>
        <!-- #endif -->
        <!-- #ifndef APP -->
        <label class="login-form__label" :class="{ 'login-form__label--plain': isPlain, 'login-wb-label': isWorkbench }" :for="labelTarget('password')" @click="focusInput('password')">登录密码</label>
        <!-- #endif -->
        <view class="login-form__field" :class="{ 'login-form__field--plain': isPlain, 'login-form__field--focused': focusField === 'password', 'login-form__field--error': passwordError, 'login-wb-field': workbenchField, 'login-wb-lens': isWorkbench && glass, 'login-wb-field-focused': isWorkbench && focusField === 'password', 'login-wb-lens-resting': lightLoginFields && focusField !== 'password' && !passwordError, 'login-wb-field-error': isWorkbench && passwordError, 'login-wb-lens-painted': passwordPainted }">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileGlassInputLayer v-if="workspaceMaterial" raised @paint="passwordPainted = $event" />
          <!-- #endif -->
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view v-if="isWorkbench && glass && passwordError" class="login-form__error-outline" aria-hidden="true" />
          <!-- #endif -->
            <MobileIcon name="lock" :size="fieldIconSize" :tone="fieldIconTone" />
          <input
            :id="fieldIds.password"
            ref="passwordControl"
            class="login-form__input"
            :class="{ 'login-form__input--plain': isPlain, 'login-wb-input': isWorkbench }"
            :style="loginInputStyle"
            v-model="password"
            name="password"
            aria-label="登录密码"
            :aria-invalid="passwordError ? true : undefined"
            aria-required="true"
            :aria-describedby="passwordDescription"
            :focus="focusField === 'password'"
            :placeholder="password ? '' : passwordPlaceholder"
            :placeholder-style="isWorkbench ? 'color: var(--mobile-workspace-muted)' : 'color: var(--login-muted)'"
            autocomplete="current-password"
            type="text"
            :password="!passwordVisible"
            :cursor-spacing="16" confirm-type="done"
            :maxlength="-1"
            :disabled="loading"
            @focus="fieldFocused('password')"
            @keyboardheightchange="loginKeyboard($event, 'password')"
            @blur="blurInput('password')"
            @confirm="submit"
          />
          <MobileAction
            class="login-form__affordance" :class="{ 'login-wb-affordance': isWorkbench }"
            variant="icon"
            :disabled="loading"
            :aria-label="passwordVisible ? '隐藏密码' : '显示密码'"
            :aria-pressed="passwordVisible"
            @mousedown.prevent
            @click="togglePassword"
          >
            <!-- #ifdef APP && VUE3-VAPOR -->
            <!-- #ifdef APP-ANDROID || APP-HARMONY -->
            <wd-icon :name="passwordVisible ? 'eye' : 'eye-invisible'" :size="fieldIconSize" :color="fieldIconColor" aria-hidden="true" />
            <!-- #endif -->
            <!-- #ifndef APP-ANDROID || APP-HARMONY -->
            <view class="login-form__eye">
              <MobileIcon name="eye" :size="fieldIconSize" color="#66738a" />
              <view v-if="!passwordVisible" class="login-form__eye-slash" />
            </view>
            <!-- #endif -->
            <!-- #endif -->
            <!-- #ifndef APP -->
            <wd-icon :name="passwordVisible ? 'eye' : 'eye-invisible'" :size="fieldIconSize" aria-hidden="true" />
            <!-- #endif -->
          </MobileAction>
        </view>
        <text v-if="passwordError" id="mobile-login-password-error" class="login-form__error" role="alert">{{ passwordError }}</text>
      </view>
      <text v-if="loginError" class="login-form__error login-form__error--server" role="alert" aria-live="polite">{{ loginError }}</text>

      <view class="login-form__options" :class="{ 'login-form__options--plain': isPlain, 'login-wb-options': isWorkbench }">
        <view class="login-form__remember" :class="{ 'login-wb-remember': isWorkbench }">
          <MobileCheckbox
            v-model="remember"
            shape="circle"
            :workbench="isWorkbench"
            indicator-size="20px"
            :checked-color="nativeTheme.color"
            unchecked-color="#66738a"
            :disabled="loading"
          >
            <text class="login-form__remember-label" :class="{ 'login-wb-remember-label': isWorkbench }">{{ isPlain ? '记住账号' : '记住我' }}</text>
          </MobileCheckbox>
        </view>
        <MobileAction variant="link" :disabled="loading || phoneLoading" @click="forgotPassword">
          <text class="login-form__link-label" :class="{ 'login-form__recover-label': isPlain, 'login-wb-recover': isWorkbench }">忘记密码？</text>
        </MobileAction>
      </view>

      <text v-if="notice && !loginError" class="login-form__notice">{{ notice }}</text>
      <view class="login-form__button" :class="{ 'login-form__button--plain': isPlain, 'login-wb-button': isWorkbench, 'login-wb-button-room': androidLoginShadow }">
        <MobileAction v-if="isWorkbench" class="login-form__workbench-submit" variant="auth" tone="primary" block
          :style="primaryButtonStyle"
          :disabled="loading || phoneLoading" :aria-busy="loading" @click="submit">
          <text class="login-form__workbench-submit-label">{{ loading ? '登录中…' : '登录' }}</text>
        </MobileAction>
        <!-- #ifdef APP && VUE3-VAPOR || H5 -->
        <MobileAction v-if="!isWorkbench"
          class="login-form__native-submit"
          :class="{ 'login-form__native-submit--plain': isPlain }"
          :style="primaryButtonStyle"
          tone="primary"
          block
          :disabled="loading || phoneLoading"
          :aria-busy="loading"
          :aria-label="loading ? '登录中' : '登录'"
          @click="submit"
        ><text class="login-form__submit-label">{{ loading ? '登录中…' : '登录' }}</text></MobileAction>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR || H5 -->
        <wd-button v-if="!isWorkbench"
          :custom-class="themeScope + '-primary-action'"
          custom-style="--tms-control-height:var(--login-control-height);--smis-control-height:var(--login-control-height);"
          aria-label="登录"
          type="primary"
          size="large"
          block
          :round="false"
          :loading="loading"
          :disabled="loading"
          :aria-busy="loading"
          :aria-disabled="loading || phoneLoading"
          role="button"
          :tabindex="loading || phoneLoading ? -1 : 0"
          @click="submit"
          @keydown.enter.prevent="submit"
          @keydown.space.prevent="submit"
        >
          登录
        </wd-button>
        <!-- #endif -->
      </view>
    </view>

    <!-- #ifdef MP-WEIXIN -->
    <view v-if="!!authenticatePhone" class="login-page__phone-wrap">
      <button
        class="mobile-action login-page__phone-button"
        open-type="getPhoneNumber"
        :disabled="loading || phoneLoading"
        :aria-busy="phoneLoading || undefined"
        hover-class="mobile-action--pressed"
        @getphonenumber="phoneLogin"
      >
        <view class="mobile-icon-box login-page__phone-icon" aria-hidden="true">
          <wd-loading v-if="phoneLoading" type="circular" color="#ffffff" size="34rpx" />
          <MobileIcon v-else name="mobile" size="44rpx" />
        </view>
        <text>{{ phoneLoading ? '正在登录…' : '手机一键登录' }}</text>
      </button>
      <text v-if="phoneError" class="login-page__phone-error" role="alert">{{ phoneError }}</text>
    </view>
    <!-- #endif -->
    <slot name="login-options" />
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view v-if="loginInset" :style="{ height: loginInset + 'px', flexShrink: 0 }" aria-hidden="true" />
    <!-- #endif -->
    <text v-if="helpText" class="login-page__agreement" :class="{ 'login-page__agreement--plain': isPlain }">
      {{ helpText }}
    </text>
    <MobileConfirmDialog v-if="isPlain" v-model="recoveryVisible" title="账号帮助" :message="forgotPasswordText"
      confirm-text="知道了" :show-cancel="false" :destructive="false" />
  </view>
</wd-config-provider>
</template>

<style scoped lang="scss">
@use '../../../styles/base/presets.scss' as presets;
@use '../../../styles/workbench/workbench-auth.scss' as auth;
@use '../../../styles/controls/form.scss' as form;

/* #ifdef H5 */
.login-form__native-submit.mobile-action {
  min-height: var(--login-control-height);
  width: 100%;
  color: var(--mobile-workspace-on-accent, #fff);
  background-color: var(--mobile-workspace-accent, var(--login-primary));
  font-size: var(--mobile-type-action, 15px);
  font-weight: 600;
}
/* #endif */

/* #ifndef APP */
.login-page {
  --login-control-height: max(44px, 98rpx);
  --mobile-action-link-padding: 0 4rpx 0 18rpx;
  --mobile-action-link-active-color: var(--login-primary-deep);
  --mobile-action-link-active-background: rgba(var(--login-primary-rgb), 0.06);

  position: relative;
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
  padding: calc(70rpx + var(--mobile-safe-top, 0px))
    max(34rpx, var(--mobile-safe-right, 0px))
    calc(32rpx + var(--mobile-safe-bottom, 0px))
    max(34rpx, var(--mobile-safe-left, 0px));
  overflow-x: hidden;
  background:
    radial-gradient(circle at 92% 2%, rgba(var(--login-primary-rgb), 0.12), transparent 360rpx),
    linear-gradient(180deg, var(--login-primary-soft) 0%, var(--login-bg) 52%, var(--login-bg) 100%);
  display: flex;
  flex-direction: column;
}

.login-page__orb {
  position: absolute;
  z-index: 0;
  border-radius: 50%;
  pointer-events: none;
}

.login-page__orb--one {
  top: -220rpx;
  right: -220rpx;
  width: 540rpx;
  height: 540rpx;
  border: 1rpx solid rgba(var(--login-primary-rgb), 0.12);
  box-shadow:
    0 0 0 74rpx rgba(var(--login-primary-rgb), 0.025),
    0 0 0 148rpx rgba(var(--login-primary-rgb), 0.018);
}

.login-page__orb--two {
  left: -120rpx;
  bottom: 120rpx;
  width: 260rpx;
  height: 260rpx;
  background: rgba(56, 189, 248, 0.05);
  filter: blur(8rpx);
}

.login-page__grid {
  position: absolute;
  inset: 0 0 auto;
  height: 620rpx;
  opacity: 0.08;
  background-image:
    linear-gradient(rgba(var(--login-primary-rgb), 0.08) 1rpx, transparent 1rpx),
    linear-gradient(90deg, rgba(var(--login-primary-rgb), 0.08) 1rpx, transparent 1rpx);
  background-size: 82rpx 82rpx;
  mask-image: linear-gradient(to bottom, #000, transparent);
  pointer-events: none;
}

.login-page__hero,
.login-form,
.login-page__phone-wrap,
.login-page__agreement {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
}

.login-page__hero {
  padding: 0 14rpx;
}

.login-page__hero,
.login-form {
  flex-shrink: 0;
}

.login-page__brand {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.login-page__mark {
  position: relative;
  width: 72rpx;
  height: 72rpx;
}

.login-page__mark-main {
  position: absolute;
  left: 5rpx;
  top: 14rpx;
  width: 48rpx;
  height: 48rpx;
  background: linear-gradient(135deg, var(--login-primary), var(--login-primary-bright));
  border-radius: 14rpx;
  box-shadow: 0 12rpx 22rpx rgba(var(--login-primary-rgb), 0.22);
  transform: rotate(45deg);
}

.login-page__mark-dots {
  position: absolute;
  right: 0;
  top: 20rpx;
  width: 38rpx;
  height: 42rpx;
}

.login-page__mark-dot {
  position: absolute;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #f59e0b;
}

.login-page__mark-dot--left {
  left: 0;
  top: 14rpx;
}

.login-page__mark-dot--top {
  left: 16rpx;
  top: 0;
}

.login-page__mark-dot--bottom {
  right: 0;
  bottom: 0;
}

.login-page__name {
  color: #172033;
  font-size: 50rpx;
  font-weight: 700;
  letter-spacing: 0;
}

.login-page__badge {
  height: 42rpx;
  padding: 0 14rpx;
  border-radius: 10rpx;
  background: var(--login-primary);
  color: #fff;
  font-size: max(23rpx, 12px);
  font-weight: 700;
  display: flex;
  align-items: center;
}

.login-page__eyebrow {
  display: block;
  margin-top: 64rpx;
  color: var(--login-primary);
  font-size: max(19rpx, 12px);
  font-weight: 700;
}

.login-page__title {
  display: block;
  margin-top: 18rpx;
  color: var(--login-text-strong);
  font-size: 46rpx;
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -1.2rpx;
  font-optical-sizing: auto;
}

.login-page__description {
  display: block;
  max-width: 590rpx;
  margin-top: 18rpx;
  color: var(--login-text-secondary);
  font-size: max(25rpx, 12px);
  font-weight: 500;
  line-height: 1.65;
}

.login-page__trust {
  margin-top: 28rpx;
  display: flex;
  align-items: center;
  gap: 12rpx 28rpx;
  flex-wrap: wrap;
  color: var(--login-muted);
  font-size: max(21rpx, 12px);
  font-weight: 600;
}

.login-page__trust-item {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.login-page__trust-dot {
  width: 9rpx;
  height: 9rpx;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 5rpx rgba(16, 185, 129, 0.1);
}

.login-form--panel {
  margin-top: 54rpx;
  padding: 32rpx;
  background: var(--login-material-regular);
  border: 1rpx solid rgba(255, 255, 255, 0.76);
  border-radius: 30rpx;
  box-shadow: var(--login-shadow-floating);
  backdrop-filter: blur(26rpx) saturate(145%);
  -webkit-backdrop-filter: blur(26rpx) saturate(145%);
}

.login-form__head {
  margin-bottom: 28rpx;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18rpx;
}

.login-form__title,
.login-form__hint {
  display: block;
}

.login-form__title {
  color: var(--login-text-strong);
  font-size: 30rpx;
  font-weight: 700;
}

.login-form__hint {
  margin-top: 8rpx;
  color: var(--login-text-secondary);
  font-size: var(--mobile-type-label, 13px);
}

.login-form__secure {
  padding: 8rpx 14rpx;
  border-radius: 999rpx;
  color: var(--login-green-strong);
  background: var(--login-green-soft);
  font-size: max(20rpx, 12px);
  font-weight: 700;
}

.login-form__field {
  /* #ifdef H5 */
  // Keep the square uni-input surface within the rounded field.
  overflow: hidden;
  /* #endif */
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 14rpx;
  height: var(--login-control-height);
  padding-left: 24rpx;
  border: 1rpx solid var(--login-field-border, var(--login-line));
  border-radius: 18rpx;
  background: var(--login-field-bg, rgba(118, 118, 128, 0.08));
  transition:
    border-color var(--login-apple-duration-fast) var(--login-apple-ease),
    box-shadow var(--login-apple-duration-fast) var(--login-apple-ease),
    background-color var(--login-apple-duration-fast) var(--login-apple-ease);
}

.login-form__input {
  flex: 1;
  align-self: stretch;
  min-width: 0;
  height: auto;
  color: var(--login-text-strong);
  font-size: max(28rpx, 14px);
}
/* #ifdef H5 */
.login-form__input :deep(.uni-input-input::placeholder) {
  color: var(--login-muted);
  font-weight: 400;
  opacity: 1;
}
.login-wb-input :deep(.uni-input-input::placeholder) { color: var(--mobile-workspace-muted); }
/* #endif */

.mobile-action.login-form__affordance {
  border-radius: 8px;
  color: var(--login-muted);
}

.login-form__control + .login-form__control {
  margin-top: 18rpx;
}

.login-form__label {
  display: block;
  margin-bottom: 10rpx;
  color: var(--login-text-secondary);
  font-size: max(25rpx, 14px);
  font-weight: 600;
}

.login-form__control--error .login-form__field {
  border-color: #e5484d;
}


.login-form__error {
  display: block;
  margin-top: var(--mobile-space-1, 4px);
  color: var(--login-red-strong);
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.4;
}

.login-form__error--server {
  margin-top: var(--mobile-space-2, 8px);
}

.login-form__options {
  margin-top: 20rpx;
  min-height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  color: var(--login-text-strong);
  font-size: max(26rpx, 12px);
}

.login-form__remember {
  --mobile-checkbox-gap: 8px;
  --mobile-checkbox-min-height: max(44px, 88rpx);
  min-height: 88rpx;
  display: flex;
  align-items: center;
  font-size: max(24rpx, 12px);
}

.login-form__remember-label {
  color: var(--login-text-strong);
  font-size: var(--mobile-type-name, 14px);
}
.login-form__link-label { font-size: var(--mobile-type-name, 14px); }
.login-form__remember-label, .login-form__recover-label { white-space: nowrap; }

.login-form__button {
  margin-top: 24rpx;
}

@media screen and (max-height: 700px) {
  .login-page {
    padding-top: calc(38rpx + var(--mobile-safe-top, 0px));
  }

  .login-page__eyebrow {
    margin-top: 34rpx;
  }

  .login-form--panel {
    margin-top: 38rpx;
  }
}

/* #ifdef MP-WEIXIN */
.login-page {
  padding-top: max(var(--mobile-capsule-top, 0px), calc(48px + var(--mobile-safe-top, 0px)));
}
/* #endif */

.login-page__phone-wrap {
  margin-top: 24rpx;
  flex-shrink: 0;
  display: grid;
  justify-items: center;
  gap: 4px;
}

.mobile-action.login-page__phone-button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: max(220rpx, 110px);
  min-height: max(130rpx, 65px);
  padding: 6px 12px;
  gap: 10rpx;
  border-radius: 12px;
  color: var(--login-text-strong);
  font-size: max(24rpx, 12px);
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
}

.login-page__phone-icon {
  width: 74rpx;
  height: 74rpx;
  border-radius: 50%;
  color: #fff;
  background: var(--login-primary);
  box-shadow: var(--login-shadow-primary);
}

.login-page__phone-error {
  color: var(--login-red-strong);
  font-size: var(--mobile-type-label, 13px);
  line-height: 1.45;
  text-align: center;
  overflow-wrap: anywhere;
}

.login-page__agreement {
  margin-top: auto;
  padding-top: 30rpx;
  color: var(--login-text-secondary);
  font-size: var(--mobile-type-label, 13px);
  line-height: 1.6;
  text-align: center;
}

@media (prefers-reduced-transparency: reduce) {
  .login-form--panel {
    background: var(--login-surface);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}

.login-form__notice {
  display: block;
  color: var(--login-text-secondary);
  font-size: max(22rpx, 12px);
}

/* #endif */

/* #ifdef H5 && VUE3-VAPOR */
.login-form__native-submit { color: #ffffff; width: 100%; height: 46px; border-radius: 10px; }
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
@include presets.native-login();

.login-page {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  min-height: var(--mobile-window-height, 0px);
  padding: 44px 34rpx 18px;
  overflow: hidden;
  background-color: #f5f5f7;
  background-image: var(--login-native-background);
}
.login-page__orb {
  position: absolute;
  border-radius: 50%;
}
.login-page__orb--one {
  top: -220rpx;
  right: -220rpx;
  width: 540rpx;
  height: 540rpx;
  border-width: 1px;
  border-style: solid;
  border-color: var(--login-native-ring);
  background-color: var(--login-native-focus);
}
.login-page__orb--two {
  left: -120rpx;
  bottom: 120rpx;
  width: 260rpx;
  height: 260rpx;
  background-color: #edf4f7;
}
.login-page__hero, .login-form, .login-page__agreement {
  position: relative;
  flex-shrink: 0;
}
.login-page__hero { padding: 0 14rpx; }
.login-page__brand, .login-page__trust, .login-page__trust-item,
.login-form__head, .login-form__field, .login-form__options {
  display: flex;
  flex-direction: row;
  align-items: center;
}
.login-page__mark { position: relative; width: 72rpx; height: 72rpx; flex-shrink: 0; }
.login-page__mark-main {
  position: absolute;
  left: 5rpx;
  top: 14rpx;
  width: 48rpx;
  height: 48rpx;
  border-radius: 14rpx;
  background-color: var(--login-primary);
  box-shadow: var(--login-native-shadow);
  transform: rotate(45deg);
}
.login-page__mark-dots { position: absolute; right: 0; top: 20rpx; width: 38rpx; height: 42rpx; }
.login-page__mark-dot {
  position: absolute;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background-color: #f59e0b;
}
.login-page__mark-dot--left { left: 0; top: 14rpx; }
.login-page__mark-dot--top { left: 16rpx; top: 0; }
.login-page__mark-dot--bottom { right: 0; bottom: 0; }
.login-page__name { margin-left: 16rpx; color: #172033; font-size: 50rpx; font-weight: 700; }
.login-page__badge {
  margin-left: 16rpx;
  padding: 4rpx 14rpx;
  border-radius: 10rpx;
  background-color: var(--login-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
}
.login-page__eyebrow { margin-top: 64rpx; color: var(--login-primary); font-size: 12px; font-weight: 700; }
.login-page__title { margin-top: 18rpx; color: #172033; font-size: 46rpx; line-height: 1.18; font-weight: 700; }
.login-page__description { max-width: 590rpx; margin-top: 18rpx; color: var(--login-text-secondary, #566174); font-size: 13px; line-height: 1.65; font-weight: 500; }
.login-page__trust { margin-top: 28rpx; flex-wrap: wrap; }
.login-page__trust-item { margin-right: 28rpx; margin-bottom: 6rpx; }
.login-page__trust-label { margin-left: 10rpx; color: #66738a; font-size: 12px; font-weight: 600; }
.login-page__trust-dot { width: 9rpx; height: 9rpx; border-radius: 50%; background-color: #10b981; }

.login-form--panel {
  margin-top: 48rpx;
  padding: 32rpx;
  border-radius: 30rpx;
  background-color: #ffffff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
}
.login-form__head { align-items: flex-start; margin-bottom: 28rpx; }
.login-form__head-copy { flex: 1; min-width: 0; }
.login-form__title { color: #172033; font-size: 30rpx; font-weight: 700; }
.login-form__hint { margin-top: 8rpx; color: var(--login-text-secondary, #566174); font-size: 13px; }
.login-form__secure {
  flex-shrink: 0;
  margin-left: 18rpx;
  padding: 8rpx 14rpx;
  border-radius: 50px;
  background-color: #ecfdf5;
  color: #059669;
  font-size: 12px;
  font-weight: 700;
}
.login-form__control--password { margin-top: 18rpx; }
.login-form__label { margin-bottom: 10rpx; color: #66738a; font-size: 14px; font-weight: 600; }
.login-form__field {
  height: 98rpx;
  min-height: 44px;
  padding-left: 24rpx;
  border-radius: 18rpx;
  border-width: 1px;
  border-style: solid;
  border-color: var(--login-field-border, #d4d4da);
  background-color: var(--login-field-bg, #f2f2f4);
}
.login-form__field--error { border-color: #e5484d; }
.login-form__input { flex: 1; min-width: 0; height: 44px; margin-left: 14rpx; color: #172033; font-size: 14px; }
.login-form__affordance {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  background-color: transparent;
  border-width: 0;
}
/* #ifndef APP-ANDROID || APP-HARMONY */
.login-form__eye { position: relative; align-items: center; justify-content: center; }
.login-form__eye-slash { position: absolute; width: 16px; height: 1px; background-color: #66738a; transform: rotate(45deg); }
/* #endif */
.login-form__options { min-height: 44px; margin-top: 20rpx; justify-content: space-between; }
.login-form__remember { --mobile-checkbox-gap: 8px; --mobile-checkbox-min-height: 44px; }
.login-form__remember-label { color: #172033; font-size: 14px; }
.login-form__link-label { color: var(--mobile-auth-link, var(--login-primary)); font-size: 14px; font-weight: 700; }
.login-form__button { margin-top: 24rpx; }
.login-form__native-submit {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 88rpx;
  min-height: 44px;
  padding: 0;
  border-width: 0;
  border-radius: 18rpx;
  box-shadow: none;
}
.login-form__submit-label { color: #ffffff; font-size: 15px; font-weight: 700; }
.login-form__error { margin-top: var(--mobile-space-1, 4px); color: var(--mobile-field-error, #c52228); font-size: var(--mobile-type-caption, 12px); line-height: 1.4; }
.login-form__error--server { margin-top: var(--mobile-space-2, 8px); }
.login-form__notice { color: var(--login-text-secondary, #566174); font-size: 13px; }
.login-page__agreement { margin-top: auto; padding-top: 30rpx; color: var(--login-text-secondary, #566174); font-size: 13px; line-height: 1.6; text-align: center; }
/* #endif */

// Opt-in only: the same fields, accessibility and session actions without a surrounding panel.
// Absolute decorative art must never reserve a hit target or carry required information.
.login-page__backdrop {
  position: absolute;
  top: 0;
  right: 0;
  width: 100%;
  height: 186px;
}
.login-page__hero--plain { padding: 0; }
.login-page__name--plain { font-size: 20px; }
.login-page__badge--plain {
  height: auto;
  padding: 0;
  border-radius: 0;
  background-color: transparent;
  color: var(--login-text-secondary, #526472);
  font-size: 13px;
  font-weight: 600;
}
.login-page__title--plain {
  margin-top: 40px;
  font-size: 30px;
  line-height: 1.25;
  letter-spacing: -0.5px;
}
.login-page__description--plain {
  margin-top: 8px;
  font-size: 15px;
  line-height: 1.5;
}
.login-page--plain {
  --login-field-border: #7f8b97;
  --login-field-bg: var(--login-surface, #ffffff);
}
.login-form--plain { margin-top: 24px; }
.login-form__label--plain { margin-bottom: 8px; line-height: 1.4; }
.login-form__recover-label {
  color: var(--login-primary-deep, #0f635e);
  font-weight: 600;
  line-height: 1.4;
}
.login-page__agreement--plain { padding-top: 24px; }
/* #ifndef APP */
.login-page--plain {
  --login-control-height: max(50px, calc(var(--mobile-type-input, 16px) + 20px));
  padding: calc(28px + var(--mobile-safe-top, 0px)) max(24px, var(--mobile-safe-right, 0px)) calc(20px + var(--mobile-safe-bottom, 0px)) max(24px, var(--mobile-safe-left, 0px));
  background: var(--login-bg);
}
.login-page--workbench { --login-control-height: var(--mobile-auth-submit-height); }
.login-page__backdrop { max-width: 690px; pointer-events: none; }
.login-page--plain .login-page__hero,
.login-page--plain .login-form,
.login-page--plain .login-page__phone-wrap {
  width: 100%;
  max-width: 356px;
  margin-left: auto;
  margin-right: auto;
  box-sizing: border-box;
}
.login-form__input--plain { min-height: 48px; font-size: var(--mobile-type-input, 16px); }
.login-form__control--plain-password { margin-top: 18px; }
.login-form__options--plain { margin-top: 8px; }
.login-form__button--plain { margin-top: 8px; }
@media (min-width: 700px) {
  .login-page--plain { padding-top: calc(64px + var(--mobile-safe-top, 0px)); }
  .login-page__backdrop { height: 256px; }
}
@media (max-height: 600px) {
  .login-page--plain { padding-top: calc(18px + var(--mobile-safe-top, 0px)); }
  .login-page__backdrop { height: 124px; }
  .login-page__title--plain { margin-top: 24px; }
  .login-form--plain { margin-top: 20px; }
}
/* #ifdef MP-WEIXIN */
.login-page--plain { padding-top: max(var(--mobile-capsule-top, 0px), calc(44px + var(--mobile-safe-top, 0px))); }
/* #endif */
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.login-page--plain {
  padding: calc(24px + var(--mobile-safe-top, 0px)) 24px calc(20px + var(--mobile-safe-bottom, 0px));
  background-image: linear-gradient(to bottom, #f5f5f7, #f5f5f7);
}
.login-form__field--plain { height: 50px; }
.login-form__input--plain { font-size: 16px; }
.login-form__control--plain-password { margin-top: 18px; }
.login-form__options--plain { margin-top: 8px; }
.login-form__button--plain { margin-top: 8px; }
.login-form__native-submit--plain { height: 50px; min-height: 50px; }
/* #endif */

/* #ifndef APP && VUE3-VAPOR */
@include auth.login();
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.login-wb-lens {
  @include form.native-glass-frame();
  height: auth.$submit-height;
  padding-left: 16px;
}
@include auth.native-login();
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.login-wb-lens.login-wb-field-error { position: relative; overflow: visible; border-color: transparent; }
.login-form__error-outline { @include form.native-glass-error-outline; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
// Match the two H5 lenses: a circle the height of the field's inner surface
// and a gap of one quarter of its diameter. The field already has a 1px rim.
$clear-size: auth.$submit-height - 2px;
// A validation message must not unmount the glass layer or include the droplet.
.login-form__error-outline--split { right: $clear-size * 1.25 - 3px; }
.login-account-row {
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  overflow: visible;
}
.login-account-lenses {
  position: absolute;
  left: 1px;
  top: 1px;
  right: 1px;
  bottom: 1px;
  overflow: visible;
  pointer-events: none;
}
.login-account-field { flex: 1; min-width: 0; }
.login-account-input--split { margin-right: 12px; }
.login-account-input--drop { margin-right: 68px; }
.login-wb-lens-painted {
  position: relative;
  overflow: visible;
  background-color: transparent;
  border-color: transparent;
  box-shadow: none;
}
.login-account-clear {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: $clear-size;
  height: $clear-size;
  border-radius: $clear-size * .5;
  margin-left: $clear-size * .25 - 1px;
  margin-right: 1px;
  background-color: var(--mobile-glass-field-fill, var(--mobile-workspace-surface, #fff));
}
.login-account-clear--painted {
  position: absolute;
  top: 0;
  right: 0;
  margin-left: 0;
  margin-right: 0;
  width: 48px;
  height: 48px;
  border-width: 0;
  background-color: transparent;
  box-shadow: none;
}
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.login-form__native-submit { min-height: auth.$submit-height; }
/* #endif */
</style>
