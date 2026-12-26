<script setup lang="ts">
import { ref } from 'vue'
import { useSceneMotion } from '@/uni_modules/art-liquidglass/index'
import LgWorkspace from '@/uni_modules/art-liquidglass/components/lg-workspace/lg-workspace.vue'
import LgGlassCard from '@/uni_modules/art-liquidglass/components/lg-glass-card/lg-glass-card.vue'
import LgGlassSwitch from '@/uni_modules/art-liquidglass/components/lg-glass-switch/lg-glass-switch.vue'
import LgGlassSlider from '@/uni_modules/art-liquidglass/components/lg-glass-slider/lg-glass-slider.vue'
import LgSegmented from '@/uni_modules/art-liquidglass/components/lg-segmented/lg-segmented.vue'
import LgSelect from '@/uni_modules/art-liquidglass/components/lg-select/lg-select.vue'
import LgAction from '@/uni_modules/art-liquidglass/components/lg-action/lg-action.vue'
import LgBottomNav from '@/uni_modules/art-liquidglass/components/lg-bottom-nav/lg-bottom-nav.vue'

const tabs = [
  { key: 'controls', label: '控件', icon: 'home' },
  { key: 'preview', label: '预览', icon: 'user' }
]
const active = ref('controls')
const sceneMotion = useSceneMotion(() => active.value)
const times = [{ value: '早晨', label: '早晨' }, { value: '午后', label: '午后' }, { value: '傍晚', label: '傍晚' }]
const scenes = [{ id: '湖畔', name: '湖畔' }, { id: '林间', name: '林间' }, { id: '山谷', name: '山谷' }]
const sound = ref(true)
const time = ref('早晨')
const scene = ref('湖畔')
const level = ref(40)
</script>

<template>
  <LgWorkspace container-class="lg-page mobile-scene-feed" appearance-managed workbench-preset="forest"
    scroll-body-id="glass-kit-body" reserve-bottom-nav>
    <view class="demo" role="main" :style="sceneMotion">
      <text class="title">{{ active === 'controls' ? '自然声景' : '我的声景' }}</text>
      <LgGlassCard backdrop>
        <text class="heading">{{ scene }} · {{ time }}</text>
        <view v-if="active === 'controls'">
          <view class="field"><LgSegmented v-model="time" label="时段" :options="times" single-row /></view>
          <view class="field"><LgSelect v-model="scene" label="地点" placeholder="选择地点" :options="scenes" :clearable="false" anchored pill /></view>
          <view class="field"><LgGlassSwitch v-model="sound" label="环境音" /></view>
          <view class="field"><text class="value">音量 {{ level }}%</text>
            <LgGlassSlider v-model="level" label="音量" :min="0" :max="100" :disabled="!sound" /></view>
        </view>
        <text v-else class="value">{{ sound ? '音量 ' + level + '%' : '静音' }}</text>
      </LgGlassCard>
      <view class="field"><LgAction block tone="primary" :aria-label="active === 'controls' ? '预览设置' : '继续调整'"
        @click="active = active === 'controls' ? 'preview' : 'controls'"><text class="primary-text">{{ active === 'controls' ? '预览设置' : '继续调整' }}</text></LgAction></view>
    </view>
    <template #overlay>
      <LgBottomNav :items="tabs" :active="active" in-place liquid @navigate="active = $event" />
    </template>
  </LgWorkspace>
</template>

<style scoped>
.demo { padding: 24px 16px 112px; }
.title { display: flex; margin-bottom: 22px; font-size: 28px; font-weight: 700; color: var(--mobile-workspace-ink, #182623); }
.primary-text { color: #fff; font-size: 16px; font-weight: 600; }
.heading { font-size: 20px; font-weight: 600; color: var(--mobile-workspace-ink, #182623); }
.field { margin-top: 20px; }
.value { display: flex; margin-bottom: 12px; font-size: 15px; color: var(--mobile-workspace-muted, #53665f); }
</style>
