# Pro 液态玻璃控件与验收

## 应用入口

在主仓 `packages/mobile-core/src` 维护公共组件、标记几何、动效和样式。新应用由 `mobile-pro init` 生成应用独立的外观存储键。已有应用升级到包含这些组件的固定 Pro 版本后，在创建 Vue 应用时调用一次。

```ts
installMobilePlugins(app, { glassStorage: 'my-app.display.v1' })
```

保留已有存储键。新键使用应用标识，防止同源 H5 预览串用设置。沿用 `workspace.apply` 和匹配的页面类，`MobileWorkspace` 读取偏好并管理页面状态。弹层和原生控件从同一设置读取材质。保留宿主的品牌、路由、权限及业务校验。不要在子仓复制滤镜、注册内部注入键、编辑生成目录或安装 React 运行时。时光记事维持独立视觉。

## 上游交互与公共实现

先在工作台运行对应的 React 示例，再对照官方组件页、示例文件和同版本实现。上游 [liquid-glass Skill](../../liquid-glass/SKILL.md) 用于定位组件。遇到平台限制时在 Pro 公共层适配，记录尚未还原的效果。

底栏查阅 [Tab Bar 文档](https://liquidglass.onemorethink.dev/docs/tab-bar)、[React 基础示例](https://github.com/bilalgursen/liquid-glass/blob/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/docs/demos/glass-tab-bar-basic.tsx)、[布局与材质](https://github.com/bilalgursen/liquid-glass/blob/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/components/liquid-glass/glass-tab-bar.tsx)和[动效源码](https://github.com/bilalgursen/liquid-glass/blob/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/components/liquid-glass/glass-tab-bar-motion.ts)。三端的 travel 底栏通过 `use-liquid-dock.ts` 使用同一套尺寸与释放规则，行内缩 8px，选中面每侧外扩 4px。原生构建只适配弹簧依赖。页内选项卡另查 [Tabs 文档](https://liquidglass.onemorethink.dev/docs/tabs)。

H5 由 `MobileWorkspace` 按需加载 `web-glass.ts`，多个控件共享上游 `vendor/liquid-glass/engine.ts` 的 WebGL2 上下文。升级时核对 `mobile-platform/sources.json` 的版本、MIT 许可和发布声明。常规控件只绘制自己的文字、图标和背景，画布忽略触控与读屏。整页 Sweep 只用于无敏感信息的展示页面。参考[完整组件映射及暗色验收](kit.md)。底栏沿用已有指示器和手势，避免创建第二套切页逻辑。

| 场景 | 公共入口 | 约束 |
| --- | --- | --- |
| 底栏 | `MobileBottomNav liquid` + `useSceneMotion` | 按可见入口顺序默认双向滑动。内容容器用 `role="main"` 和 `:style="sceneMotion"`，底栏与固定操作放在外面。保留淡入偏好，减少动态效果时直接切换。重复点按及动作入口不换页。 |
| 分类与筛选 | `MobileDirectoryTabs`、`MobileSegmented single-row` | 同宽单行可移动底色。换行、长文案和不支持选择器时保留独立选中态。 |
| 搜索与登录 | `MobileSearch`、`MobileLogin`、`MobileCheckbox` | 清除、显隐、错误、键盘及焦点可达。正文、长表单和凭证保持清晰。 |
| 主次操作 | `MobileAction`、`MobileInlineLabel` | 使用主题色及短促按压反馈。保留禁用与忙碌状态。 |
| 短弹层 | `MobileBottomSheet`、`MobileConfirmDialog` | 长面板、全屏表单保持实色。验证焦点恢复、系统返回、滚动解锁。 |
| 外观 | `MobileAppearanceSettings`、`MobileGlassSetting` | 关闭玻璃后仍可操作，开关与强度沿用现有外观存储。 |
| 滑动确认 | `MobileSlideConfirm` | 仅对适合防误触的操作接入。使用唯一轨道 ID，绑定原表单校验、忙碌与提交。短滑、取消和多指中断不提交。保留原始触摸目标直到松手，提供点按及键盘二次确认。 |
| 图标 | `MobileIcon`、`MobileCheckMark`、`MobileStageProgress` | 线性功能图标与文字同级，品牌保留原图。高光放在承载面，勾形和笔画使用清晰实色。 |

## 验收

1. 对照 320、375、393、440 CSS 像素宽度，在 1、2、3 倍像素密度下分别看登录和多阶段进度。测圆心、勾形容器、轨道及标签。检查可见笔画的边界中心和视觉重心，偏差超过 1 个逻辑像素时检查字体、边框和变换。保留各端截图及测量结果。
2. 逐个点按底栏、返回、菜单、搜索清除、弹层关闭和最后一项。检查 44 × 44 触控区域、按下、取消、键盘操作、浅色与暗色、大字、减少动效和减少透明度。复测滚动、返回和弹层关闭后的恢复。
3. H5 长按并慢拖分类和底栏，检查中途文字折射、抬手复位、纵向滚动取消和快速反向。验证关闭玻璃、减少动效、减少透明度、高对比度、WebGL2 不可用时保留可读且能操作的控件。不要仅凭静止截图推断动效成功。
4. Android Vapor 的原生折射依赖 `mobile-x.json` 的 `nativeGlass` 和实际设备能力。鸿蒙的 `mobile-pro-harmony` 仅采样底栏自己的透明图文层，由 TaskPool 计算折射和七路色散，Canvas 合成镜片。Pro 本地导出使用 `native/harmony-dock` 的 C++ 实现，直接使用 UTS 插件时由 `DockLens.ets` 计算。修改上游光学公式时同步两者，运行 `scripts/tests/glass-dock-harmony-cpp.test.mjs` 做逐字节对照。核对 HAP 的目标架构、实际工作线程计时和手势中间帧，记录是否退回矢量绘制。微信保留平台控件。非 Web 工程不复制 WebGL 引擎。
5. 按[钓友集三端渲染验收](../../../../README.md#钓友集三端渲染验收)保存同状态实测图。静态比较后另验按压、拖动、松手回弹与复位。核查手势事件时间、截图起止时间、复位前后原图。缺帧、超窗、整页存在任何差异均不能判为完全一致。区分编译、浏览器、模拟器和真机证据。
