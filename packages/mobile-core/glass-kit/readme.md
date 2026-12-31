# Liquid Glass 液态玻璃组件

在「自然声景」示例中选择时段和地点，拖动音量滑块，再关闭环境音，查看滑块的禁用状态。点击「预览设置」查看结果，使用底栏返回控件页。示例只展示交互，不播放音频。

## 组件索引

组件入口都在 `components/组件名/` 下。每个组件提供同名的 `.vue` 和 `.uvue` 文件。按页面需要显式导入即可。

| 场景 | 组件及用途 |
| --- | --- |
| 页面 | `lg-workspace` 页面容器、`lg-top-bar` 顶栏、`lg-bottom-nav` 底栏、`lg-appearance-settings` 外观设置 |
| 文字输入与搜索 | `lg-field` 输入框、`lg-search` 搜索框、`lg-glass-search` 玻璃搜索框 |
| 选择 | `lg-select` 下拉菜单、`lg-picker-trigger` 选择器入口、`lg-segmented` 分段选择、`lg-checkbox` 复选框、`lg-glass-date-reel` 日期滚轮 |
| 数值与偏好 | `lg-glass-slider` 滑块、`lg-glass-switch` 开关、`lg-glass-setting` 玻璃效果设置 |
| 操作 | `lg-action` 按钮、`lg-glass-action-button` 操作按钮、`lg-glass-button-group` 按钮组、`lg-glass-toolbar` 工具栏 |
| 内容 | `lg-glass-card` 卡片、`lg-glass-accordion` 折叠面板、`lg-glass-carousel` 轮播、`lg-glass-counter` 数字变化、`lg-glass-badge` 标记 |
| 浮层 | `lg-bottom-sheet` 底部面板、`lg-glass-menu` 操作菜单、`lg-glass-toast` 短提示 |
| 图标与视觉层 | `lg-icon` 基础图标、`lg-glass-icon` 玻璃图标、`lg-glass-card-light` 卡片光照层、`lg-glass-wave-layer` 波纹层 |

## 安装

复制整个 `uni_modules/art-liquidglass` 目录到工程的同名位置。请保留包内第三方许可。Vue 3 宿主需要 Sass，H5 弹层需要 `@wot-ui/ui@2.6.0` 和 `@thegw/liquidglass-vue@0.11.0`。使用与宿主编译器匹配的 Vue 版本。

在 main.ts 中创建 app 后调用一次安装函数。第二个参数为本地显示偏好的存储键，可按应用修改。

```ts
import { installGlass } from '@/uni_modules/art-liquidglass/index'
installGlass(app, 'example.display.v1')
```

鸿蒙使用 uni-app x 的 Vapor 模式和 TypeScript。请在 App.uvue 全局样式中使用下方入口，按示例显式引入同名目录下的 .uvue 文件。无需安装 H5 弹层依赖。

```scss
@use './uni_modules/art-liquidglass/native.css';
```

Vue 3 H5 工程在 App.vue 的全局 SCSS 使用 `@use './uni_modules/art-liquidglass/index.scss';`。Vite 注册以下适配，避免创建两个渲染器。示例为 src 目录结构。

```js
import { liquidGlassWeb } from './src/uni_modules/art-liquidglass/vite.mjs'
import uni from '@dcloudio/vite-plugin-uni'
export default { plugins: [liquidGlassWeb(), (uni.default || uni)()] }
```

在页面中显式引入组件。以下为鸿蒙 Vapor 页面，Vue 3 H5 请把组件文件扩展名改为 .vue。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import LgWorkspace from '@/uni_modules/art-liquidglass/components/lg-workspace/lg-workspace.uvue'
import LgGlassCard from '@/uni_modules/art-liquidglass/components/lg-glass-card/lg-glass-card.uvue'
import LgGlassSwitch from '@/uni_modules/art-liquidglass/components/lg-glass-switch/lg-glass-switch.uvue'
import LgGlassSlider from '@/uni_modules/art-liquidglass/components/lg-glass-slider/lg-glass-slider.uvue'
const enabled = ref(true)
const value = ref(40)
</script>

<template>
<lg-workspace container-class="lg-page mobile-scene-feed" appearance-managed workbench-preset="forest">
  <lg-glass-card>
    <lg-glass-switch v-model="enabled" label="启用提醒" />
    <lg-glass-slider v-model="value" label="强度" :min="0" :max="100" :disabled="!enabled" />
  </lg-glass-card>
</lg-workspace>
</template>
```

`enabled` 为布尔值，`value` 为数字。可用 workbench-preset 选择预设，或通过 native-style 提供颜色变量，组件不接管业务路由和登录。底栏使用 `in-place` 并监听 `navigate` 时由宿主导航。返回按钮请指定本应用的 `back-fallback` 或 `back-action`。

## 下拉菜单与底栏

下面是「自然声景」中的交互逻辑。选择器的 `v-model` 绑定选项的 `id`，列表显示 `name`。分段控件使用 `value` 和 `label`。底栏用 `key` 表示当前页，`in-place` 让同一页面内的内容切换保留表单数据。

底栏默认按入口顺序左右切换。用 `useSceneMotion` 绑定正文，底栏保留在 `#overlay`。跨路由时传入目标页的实际底栏键。外观里选择「淡入」后，切换会使用淡入动画。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useSceneMotion } from '@/uni_modules/art-liquidglass/index'
import LgWorkspace from '@/uni_modules/art-liquidglass/components/lg-workspace/lg-workspace.uvue'
import LgSelect from '@/uni_modules/art-liquidglass/components/lg-select/lg-select.uvue'
import LgBottomNav from '@/uni_modules/art-liquidglass/components/lg-bottom-nav/lg-bottom-nav.uvue'

const active = ref('controls')
const sceneMotion = useSceneMotion(() => active.value)
const scene = ref('湖畔')
const scenes = [{ id: '湖畔', name: '湖畔' }, { id: '林间', name: '林间' }]
const tabs = [
  { key: 'controls', label: '控件', icon: 'home' },
  { key: 'preview', label: '预览', icon: 'user' }
]
</script>

<template>
  <LgWorkspace container-class="lg-page mobile-scene-feed" appearance-managed
    workbench-preset="forest" reserve-bottom-nav>
    <view role="main" :style="sceneMotion">
      <LgSelect v-if="active === 'controls'" v-model="scene" label="地点"
        placeholder="选择地点" :options="scenes" :clearable="false" anchored pill />
      <text v-else>{{ scene }}</text>
    </view>
    <template #overlay>
      <LgBottomNav :items="tabs" :active="active" in-place liquid @navigate="active = $event" />
    </template>
  </LgWorkspace>
</template>
```

## 常见问题

- **卡片没有光影**　检查页面是否使用 `LgWorkspace`，全局样式是否引入了当前平台入口，应用是否启用了玻璃效果。H5 还需确认浏览器支持 WebGL。
- **下拉选项没有选中**　请检查绑定值和选项的 `id` 是否为相同的字符串。禁用选项可传 `disabled: true`。
- **底栏遮住最后一行**　将底栏放入 `#overlay` 插槽，并在页面容器上设置 `reserve-bottom-nav`。有长列表时请在真机上滚动到底部检查。
- **H5 报依赖缺失**　在项目根目录执行 `npm install @wot-ui/ui@2.6.0 @thegw/liquidglass-vue@0.11.0` 和 `npm install -D sass`，然后检查 Vite 插件顺序。使用 HBuilderX 根目录项目时，按实际位置调整示例中的 `./src/` 前缀。

## 平台说明

Vue 3 H5 示例已在 Chromium 上验证分段选择、下拉选择、开关联动、预览和底栏返回。鸿蒙侧使用 HBuilderX 5.38 编译全部 31 个组件，采用 Vapor 和 ArkTS 运行时。独立示例的各端兼容性以实际运行结果为准。

随附工程使用 HBuilderX 5.38 的 uni-app x Vapor 模式。真机运行时请配置自己的应用标识和调试签名。市场配图来自 Vue 3 H5 示例。

未验证的端在清单中标为待定。传统 Web 构建的结果不能代替 uni-app x Web 或手机实测。安卓专用原生折射桥尚未随此包发布，缺失时使用共享材质。使用 WebGL、原生画布和平台控件的视觉结果可能不同。应用负责业务数据和用户授权，组件只在本地保存显示偏好。

## 作者与许可

插件作者 art。免费提供源码。请保留作者声明及包内第三方版权和许可文本。

光学与交互模型源自 [Liquid Glass](https://github.com/bilalgursen/liquid-glass/tree/38ed8b9b2792e80cc6878230f395318a9c1d4d61)。对应 MIT 许可位于 lib/vendor/liquid-glass/LICENSE 和 LICENSE.vue.txt，图标许可见 BootstrapIcons-MIT.txt。
