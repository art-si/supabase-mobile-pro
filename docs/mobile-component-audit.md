# Pro 公共组件验收清单

本清单记录发布基线 `d381e2d` 的 79 个 Vue 组件及其源码依赖关系。核心交互在隔离的 H5 环境验收。链接指向按[现行目录规范](mobile-source-layout.md)整理后的源码，组件数量与验收结论沿用该基线。

- **直接用 Wot：8 个。** 某些端使用 Wot 的弹层、裁切、复选、按钮、图标或加载控件。
- **组合时间接含 Wot：16 个。** 组件通过别的 Pro 组件使用上述底层能力，是否实际启用取决于编译目标。
- **未见 Wot 组件依赖：55 个。** 使用 uni-app／原生基础控件或 Pro 组合，不等同于从零实现基础控件。

## 企业级验收口径

- 液态玻璃主要给导航、悬浮操作和弹层，长表单、数据列表与正文用稳定的实色；浅色、暗色、降低透明度都不能丢层次。参考 [Apple Human Interface Guidelines：Materials](https://developer.apple.com/design/human-interface-guidelines/materials)。
- 手机主操作按至少 44 CSS px 热区验收，确认焦点、键盘、清除、禁用、忙碌、防重复提交、错误反馈；不是只量图标。参考 [Apple：Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) 和 [IBM Carbon：Date picker accessibility](https://www.carbondesignsystem.com/building-blocks/core/components/date-picker/accessibility)。
- 业务权限、字段约束和数据字典留在各应用；通用触控、样式、选中与状态留在 Pro。

## 已有复验与边界

| 范围 | 证据 |
| --- | --- |
| 公共基线 | 22 项回归覆盖工作台样式、日期、数字框、树、原生弹层栈、样式和微信弹层视口。 |
| 表单与筛选 | 日期跨年直选及日期/时刻独立清空，数字键盘属性、步进边界及禁用；隔离 H5 对照小屏、亮暗和横屏。 |
| 平台页面 | 八个管理入口的刷新、详情和布局；状态下拉弹层、列表下拉刷新，使用隔离数据。 |
| 公共导航、反馈和弹层 | Edge 320 亮、375 暗、440 亮、740×380 暗横屏：导航选中、搜索清空、分段切换、加载/失败/重试、底部弹层开关、键盘焦点恢复、确认与取消。 |
| 主题色 | 三套主题各测亮暗。分段选项最低 5.57:1，五类状态文字最低 4.72:1；禁用菜单行不铺亮底。 |
| 真实设备与服务 | 地图定位、摄像头、媒体授权、OAuth／微信手机号、真实无障碍服务及鸿蒙/微信真机，不以源码盘点或 H5 结果替代。 |

### 本轮修正

- 公共按钮忙碌时忽略重复点击与按键，保留焦点，H5 和原生统一报告忙碌状态。
- 分段控件默认读取随主题变化的底轨；禁用菜单行不再绘制浏览器亮灰底。
- 740×380 横屏状态标签由约 24 px 字号回到 12 px，操作组由约 30 px 回到 15 px；点击热区仍为 44 px，并通过放大到 18／22 px 的断言。
- 直接展示并交互验证了 14 个组件：Action、ActionPair、TopBar、BottomNav、ConfirmDialog、BottomSheet、ListFooter、Search、Segmented、LoadError、EmptyState、LoadingStatus、ListSkeleton、StatusTag。SheetFrame、ControlRow、Icon 随这些场景实际渲染。

## 79 个组件逐项来源

### 导航与工作台（7）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileBottomNav](../packages/mobile-core/src/components/navigation/MobileBottomNav/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileTopBar](../packages/mobile-core/src/components/navigation/MobileTopBar/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileWorkspace](../packages/mobile-core/src/components/layouts/MobileWorkspace/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileSectionHeading](../packages/mobile-core/src/components/layouts/MobileSectionHeading/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileInlineLabel](../packages/mobile-core/src/components/forms/MobileInlineLabel/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileRoute](../packages/mobile-core/src/components/layouts/MobileRoute/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileRouteMeta](../packages/mobile-core/src/components/layouts/MobileRouteMeta/index.vue) | 未见 Wot 组件依赖 | — |

### 操作与弹层（7）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileAction](../packages/mobile-core/src/components/actions/MobileAction/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileActionPair](../packages/mobile-core/src/components/actions/MobileActionPair/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileBottomSheet](../packages/mobile-core/src/components/overlays/MobileBottomSheet/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileSheetFrame](../packages/mobile-core/src/components/overlays/MobileBottomSheet/modules/MobileSheetFrame.vue) | 直接使用 Wot | `wd-root-portal`、`wd-popup` |
| [MobileConfirmDialog](../packages/mobile-core/src/components/overlays/MobileConfirmDialog/index.vue) | 直接使用 Wot | `wd-popup` |
| [MobileSignOutDialog](../packages/mobile-core/src/components/account/MobileSignOutDialog/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileControlRow](../packages/mobile-core/src/components/forms/MobileControlRow/index.vue) | 未见 Wot 组件依赖 | — |

### 表单与筛选（18）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileCalendarDate](../packages/mobile-core/src/components/calendar/MobileCalendarDate/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileCheckbox](../packages/mobile-core/src/components/forms/MobileCheckbox/index.vue) | 直接使用 Wot | `wd-checkbox` |
| [MobileCityPicker](../packages/mobile-core/src/components/pickers/MobileCityPicker/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileComboField](../packages/mobile-core/src/components/forms/MobileComboField/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileDateField](../packages/mobile-core/src/components/calendar/MobileDateField/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileDateTimeField](../packages/mobile-core/src/components/calendar/MobileDateTimeField/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileField](../packages/mobile-core/src/components/forms/MobileField/index.vue) | 直接使用 Wot | `wd-icon` |
| [MobileIconPicker](../packages/mobile-core/src/components/pickers/MobileIconPicker/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileMultiChoice](../packages/mobile-core/src/components/forms/MobileMultiChoice/index.vue) | 直接使用 Wot | `wd-checkbox`、`wd-icon` |
| [MobileNumberField](../packages/mobile-core/src/components/forms/MobileNumberField/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobilePickerTrigger](../packages/mobile-core/src/components/pickers/MobilePickerTrigger/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileSearch](../packages/mobile-core/src/components/navigation/MobileSearch/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileSegmented](../packages/mobile-core/src/components/navigation/MobileSegmented/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileSelect](../packages/mobile-core/src/components/forms/MobileSelect/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileTimePicker](../packages/mobile-core/src/components/calendar/MobileTimePicker/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileTimeWheel](../packages/mobile-core/src/components/calendar/MobileTimeWheel/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileTree](../packages/mobile-core/src/components/directory/MobileTree/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileWebWheelColumn](../packages/mobile-core/src/components/pickers/MobileWebWheelColumn/index.vue) | 未见 Wot 组件依赖 | — |

### 反馈与信息展示（13）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileDocument](../packages/mobile-core/src/components/layouts/MobileDocument/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileEmptyState](../packages/mobile-core/src/components/feedback/MobileEmptyState/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileIcon](../packages/mobile-core/src/components/base/MobileIcon/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileListFooter](../packages/mobile-core/src/components/feedback/MobileListFooter/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileListSkeleton](../packages/mobile-core/src/components/feedback/MobileListSkeleton/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileLoadError](../packages/mobile-core/src/components/feedback/MobileLoadError/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileLoadingStatus](../packages/mobile-core/src/components/feedback/MobileLoadingStatus/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileMetricGrid](../packages/mobile-core/src/components/layouts/MobileMetricGrid/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileSkeleton](../packages/mobile-core/src/components/feedback/MobileSkeleton/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileStageProgress](../packages/mobile-core/src/components/layouts/MobileStageProgress/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileStartup](../packages/mobile-core/src/components/feedback/MobileStartup/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileStatusTag](../packages/mobile-core/src/components/feedback/MobileStatusTag/index.vue) | 未见 Wot 组件依赖 | — |
| [MobilePageSkeleton](../packages/mobile-core/src/components/feedback/MobilePageSkeleton/index.vue)（原 TmsPageSkeleton） | 未见 Wot 组件依赖 | — |

### 账户、主题与隐私（18）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileAccountIdentity](../packages/mobile-core/src/components/account/MobileAccountIdentity/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAccountOverview](../packages/mobile-core/src/components/account/MobileAccountOverview/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAppearanceMode](../packages/mobile-core/src/components/appearance/MobileAppearanceMode/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAppearanceSettings](../packages/mobile-core/src/components/appearance/MobileAppearanceSettings/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAuthMark](../packages/mobile-core/src/components/auth/MobileAuthMark/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAuthProviders](../packages/mobile-core/src/components/auth/MobileAuthProviders/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAuthSupport](../packages/mobile-core/src/components/auth/MobileAuthSupport/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAvatar](../packages/mobile-core/src/components/account/MobileAvatar/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileAvatarCropper](../packages/mobile-core/src/components/account/MobileAvatarEditor/modules/MobileAvatarCropper.vue) | 未见 Wot 组件依赖 | — |
| [MobileAvatarEditor](../packages/mobile-core/src/components/account/MobileAvatarEditor/index.vue) | 直接使用 Wot | `wd-img-cropper` |
| [MobileLogin](../packages/mobile-core/src/components/auth/MobileLogin/index.vue) | 直接使用 Wot | `wd-config-provider`、`wd-icon`、`wd-button`、`wd-loading` |
| [MobileLoginMethods](../packages/mobile-core/src/components/auth/MobileLoginMethods/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileNativeAvatarCropper](../packages/mobile-core/src/components/account/MobileAvatarEditor/modules/MobileNativeAvatarCropper.vue) | 未见 Wot 组件依赖 | — |
| [MobilePrivacyNotice](../packages/mobile-core/src/components/account/MobilePrivacyNotice/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileRecoveryForm](../packages/mobile-core/src/components/auth/MobileRecoveryForm/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileThemeCards](../packages/mobile-core/src/components/appearance/MobileAppearanceSettings/modules/MobileThemeCards.vue) | 未见 Wot 组件依赖 | — |
| [MobileThemePicker](../packages/mobile-core/src/components/appearance/MobileAppearanceSettings/modules/MobileThemePicker.vue) | 未见 Wot 组件依赖 | — |
| [MobileWechatPhoneBinding](../packages/mobile-core/src/components/auth/MobileWechatPhoneBinding/index.vue) | 未见 Wot 组件依赖 | — |

### 地图、媒体与沟通（16）

| 公共组件 | 底层关系 | 直接引用 |
| --- | --- | --- |
| [MobileCommentComposer](../packages/mobile-core/src/components/conversation/MobileCommentComposer/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileConversation](../packages/mobile-core/src/components/conversation/MobileConversation/index.vue) | 直接使用 Wot | `wd-loading` |
| [MobileEmojiPicker](../packages/mobile-core/src/components/conversation/MobileEmojiPicker/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileEvidence](../packages/mobile-core/src/components/media/MobileEvidence/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileNativeImageViewer](../packages/mobile-core/src/components/media/MobileImagePreview/modules/MobileNativeImageViewer.vue)（原 MobileHarmonyImageViewer） | 未见 Wot 组件依赖 | — |
| [MobileImagePreview](../packages/mobile-core/src/components/media/MobileImagePreview/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileImageViewer](../packages/mobile-core/src/components/media/MobileImageViewer/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileLocationFeedback](../packages/mobile-core/src/components/feedback/MobileLocationFeedback/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileMap](../packages/mobile-core/src/components/map/MobileMap/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileMapChooser](../packages/mobile-core/src/components/map/MobileMapChooser/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileMediaGallery](../packages/mobile-core/src/components/media/MobileMediaGallery/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileMediaTray](../packages/mobile-core/src/components/media/MobileEvidence/modules/MobileMediaTray.vue) | 未见 Wot 组件依赖 | — |
| [MobileMediaUploader](../packages/mobile-core/src/components/media/MobileMediaUploader/index.vue) | 经 Pro 组件间接使用 Wot | — |
| [MobileNativeDragHandle](../packages/mobile-core/src/components/overlays/MobileNativeDragHandle/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileNativeMap](../packages/mobile-core/src/components/map/MobileNativeMap/index.vue) | 未见 Wot 组件依赖 | — |
| [MobileVideoViewer](../packages/mobile-core/src/components/media/MobileVideoViewer/index.vue) | 未见 Wot 组件依赖 | — |
