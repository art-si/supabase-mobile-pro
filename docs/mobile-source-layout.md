# 移动端源码目录与命名

Pro 负责跨应用的控件、交互、样式、平台适配和开发工具。各 Git 子仓负责真实业务数据、表和接口契约、权限、工作流、路由和品牌。工作区的 `modules/<应用>` 是独立 Git 仓库。Note 独立维护目录和视觉规范，不参与本次统一。

## 文件放在哪里

按需要建目录。一个分类出现多个可独立维护的职责时，继续按领域拆分。应用入口、类型环境和框架要求的配置保留在 `src` 根目录。

| 目录 | 用途 | 进一步分类的例子 |
| --- | --- | --- |
| `api/` | 网络请求、响应适配、上传和接口契约 | `api/account/`、`api/records/` |
| `assets/` | 编译时导入的图片、字体源文件、图标和数据文件 | `assets/fonts/`、`assets/icons/`、`assets/data/` |
| `components/` | 可独立引用的组件 | `components/forms/`、`components/business/vehicle/` |
| `composables/` | 使用 Vue 响应式能力和生命周期的组合函数 | `composables/forms/`、`composables/lists/` |
| `pages/` | 注册页面及其内部组件 | `pages/order/`、`pages/order/modules/` |
| `static/` | 运行时通过固定 URL 读取的文件 | `static/brand/`、`static/fonts/` |
| `stores/` | 跨页面状态、会话和本地持久化 | `stores/login/`、`stores/drafts/` |
| `styles/` | 全局样式、主题、变量和可复用的样式片段 | `styles/controls/form.scss` |
| `utils/` | 格式化、数据转换、业务计算和平台工具 | `utils/map/`、`utils/finance/` |
| `config/`、`types/` | 公开部署配置、应用定义和类型声明 | `config/module.json` |
| `vendor/` | 有明确来源和更新方式的第三方或独立固定版本源码 | 保持上游约定和许可证 |

公共字体源文件及授权说明在 `packages/mobile-core/assets/fonts/`。构建工具按目标选择字体并写入运行时目录。原生宿主代码放在 `packages/mobile-core/native/<能力>/<平台>/` 或对应原生插件中。平台约定的 `nativeResources`、`uni_modules` 等保持工具链要求的路径。

共享登录和目录图标放在 `packages/mobile-core/src/static/`，按 `auth-icons`、`app-icons` 分类。需要的应用在 `mobile-x.json` 添加 `"sharedIcons": ["auth-icons", "app-icons"]`，可以只选一项。H5、微信小程序和 Vapor 生成项目会按需写入 `src/static/mobile-core/` 并携带授权说明。此目录加入应用的 `.gitignore`。各应用的品牌图片、菜单和渠道开关仍由子仓维护。

## 组件和页面

```text
components/
  actions/
    MobileAction/
      index.vue
      modules/
        MobileActionSpinner.vue
pages/
  order/
    index.vue
    Create.vue
    StaffCreate.vue
    modules/
      dispatch/
        DispatchPart.vue
        DispatchResource.vue
      staff/
        StaffCustomerPicker.vue
        StaffContractPicker.vue
```

- 除 `index.vue` 和 `index.uvue` 外，Vue 文件名使用大驼峰，包括页面、局部组件和自有适配器。保留框架入口 `App.vue`。
- 源码使用 UTF-8。编辑已有文件时沿用所在仓库的换行约定，避免提交整份文件的无关格式变化。
- 组件按“分类 / 大驼峰组件名 / index.vue”组织。仅供该组件使用的子组件放在它的 `modules/` 下。私有组件较多时按职责继续分组，例如 `modules/calendar/MonthRow.vue`。页面私有组件放在对应页面目录的 `modules/` 下，不能注册为路由或从其他页面目录直接导入。
- 子仓的组件入口显式声明与组件目录一致的运行时名称，例如 `DateField/index.vue` 使用 `defineOptions({ name: 'DateField' })`。已有小程序 `options` 的组件在同一对象中追加 `name`，保留样式隔离配置。调试工具和验收脚本优先读取显式名称。
- 多个页面共用的业务组件提升到本仓 `components/`。确认不同应用需要相同的行为后，再把通用部分提取到 Pro，由应用注入数据和业务操作。
- 页面目录保留已有业务分区。主包和分包的注册名须与文件路径逐字匹配。更新跳转、回调、动态映射和随包分发的链接，不修改接口返回的状态值或权限标识。
- H5 启动和微信分享入口可识别原有的小写及中划线页面名。兼容映射按本应用注册表生成，遇到已占用或有歧义的旧路径时跳过。应用自己处理 `onPageNotFound` 时由应用接管微信入口。
- 依赖包、第三方源码和生成产物遵守各自的输入约定。公共库分类后的源码通过构建工具提供稳定的 `@mobile-core` 导入。禁止手动维护 `src/_mobile-core`，所有公共模块标识在忽略大小写后也应唯一。
- 应用入口、清单和页面注册表随子仓维护。公共库可提供登录、找回密码、账号展示和外观设置等组件，页面是否开放、显示哪些数据和跳转到哪里由各应用决定。应用源码统一通过 `@mobile-core` 导入公共模块，避免直接依赖生成目录或 Pro 的物理路径。模块、图片和字体导入的大小写与磁盘文件名保持一致。

## 交付检查

运行 `node scripts/check-mobile-quality.mjs` 检查命名、归属、模块路径和路由。检查器按磁盘上的实际文件名核对本仓导入和 `@mobile-core` 标识，Windows 下同样区分大小写，禁止从另一个子仓直接导入源码。用 `pnpm run check:quality` 覆盖控件与纯逻辑回归，按受影响应用继续做类型检查、独立目录构建和真实账号验收。遵守工作区的本机任务队列配置。不要把账号、访问令牌、返回的个人信息或模拟业务记录写进仓库。

司机、货主、安监、平台、工作台、主数据管理与钓友集的控件或纯逻辑用例由子仓的 `test` 脚本收集。可以在子仓运行 `pnpm test`，也可以在 Pro 工作区指定单个应用，例如 `pnpm run modules:dispatch test shipper`。业务验收与这类测试分开执行。
