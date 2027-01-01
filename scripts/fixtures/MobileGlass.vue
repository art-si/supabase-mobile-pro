<script setup lang="ts">
import { onMounted, nextTick, provide } from 'vue'
onMounted(() => uni.setNavigationBarTitle({ title:'液态玻璃 · React 与 Vue 组件示例' }))
import MobileAppearanceMode from '@mobile-core/components/MobileAppearanceMode.vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileGlassGallery from '@mobile-core/components/MobileGlassGallery.vue'
import MobileGlassExamples from '@mobile-core/components/MobileGlassExamples.vue'
import MobileGlassSetting from '@mobile-core/components/MobileGlassSetting.vue'
import ReactDemo from '@mobile-core/components/WebGlassReactDemo.vue'
import { glassExamples } from '@mobile-core/web-glass-examples'
import { reactExampleContentKey } from '@mobile-core/web-glass-react-content'
import { reactExampleContent as documentation } from './glass/react-documentation'

const query = new URLSearchParams(location.search)
const reactExampleContent = query.has('local') ? undefined : documentation
provide(reactExampleContentKey, reactExampleContent)
const releaseOnly = query.has('releaseOnly')
const loop = query.has('loop')
const launcher = query.has('launcher')
const example = query.get('example') || ''
const paired = glassExamples.some(item => item.id === example)
// Reuse the embedded workspace sizing in the isolated comparison iframe.
// The standalone preview has no workspace session to install this class.
if (paired && window.parent !== window) document.documentElement.classList.add('mobile-workspace-embedded')
// H5 preview only. Deep links let the reference viewer open the corresponding
// group in the actual Vue gallery. The production apps never load this fixture.
const targets:Record<string,[number,string]> = {
  button:[2,'.glass-examples__primary'], dialog:[2,'.glass-examples__primary'],
  'action-button':[0,'.glass-action'], 'button-group':[0,'.glass-buttons'],
  badge:[0,'.glass-badge'], card:[0,'.glass-card'], 'slide-to-confirm':[0,'.slide-confirm__track'],
  switch:[1,'[role=switch]'], checkbox:[1,'.mobile-checkbox'], 'range-slider':[1,'.glass-range'],
  input:[1,'#glass-name'], select:[1,'#glass-city'], search:[1,'.glass-search'], 'date-reel':[1,'.glass-reel'],
  'dropdown-menu':[2,'#glass-drop'], popover:[2,'#glass-pop'], menu:[2,'#glass-menu'],
  toast:[2,'.glass-examples__primary'], accordion:[3,'.glass-fold'], tiles:[3,'.glass-fold--tiles'],
  sweep:[3,'#glass-turn'], carousel:[3,'.glass-carousel'], counter:[0,'.glass-counter'], tabs:[0,'.glass-counter'],
}
onMounted(async () => {
  const id = query.get('component')
  if (paired || !id || !Object.prototype.hasOwnProperty.call(targets,id)) return
  const [group, selector] = targets[id]
  await nextTick()
  document.querySelectorAll<HTMLElement>('[aria-label="组件分类"] [role=button]')[group]?.click()
  await nextTick()
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelector('.glass-examples ' + selector)?.scrollIntoView({block:'center'})
  }))
})
</script>
<template>
  <MobileWorkspace :container-class="['mobile-page', 'appearance-host', 'appearance-indigo', paired ? 'glass-reference-host' : '']" scroll-body-id="home-body" protect-weixin-capsule>
    <ReactDemo v-if="paired" :example="example" :content="reactExampleContent" :loop="loop" :release-only="releaseOnly" />
    <view v-else class="gallery">
      <text class="kicker">MOBILE PRO　/　React 与 Vue 组件示例</text>
      <text class="title">液态玻璃</text>
      <MobileAppearanceMode />
      <MobileGlassExamples v-if="launcher" />
      <MobileGlassGallery v-else />
      <MobileGlassSetting />
    </view>
  </MobileWorkspace>
</template>
<!-- The reference stage is 560px tall. Keep its original alignment and
     continue the same backdrop to the bottom of the preview viewport. -->
<style>
/* The pair has two same-size frames. The demo scrolls in the workspace,
   so the outer document needs neither a desktop gutter nor an app rail. */
.appearance-host.glass-reference-host { max-width:none; background:#f1f1f3 !important; }
@media (prefers-color-scheme:dark) {
  .appearance-host.glass-reference-host { background-color:#121315 !important; }
}
</style>
<style scoped>
.gallery { width:min(100%,480px); margin:0 auto; padding:24px 16px 64px; display:flex; flex-direction:column; gap:16px; box-sizing:border-box; }
.kicker { font-size:12px; font-weight:700; letter-spacing:1px; color:var(--mobile-workspace-muted); }
.title { color:var(--mobile-workspace-ink); font-weight:700; font-size:29px; }
</style>
