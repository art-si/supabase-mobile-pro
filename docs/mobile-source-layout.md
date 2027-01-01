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

图片、音视频和字体按加载方式放入 `assets/` 或 `static/`。仅供分包使用的生成模块放在该分包的 `assets/`（如 `pages/system-tools/assets/`），通过固定路径读取的资源放在包内 `static/`（如 `pages/contact/static/`）。只有原生端使用的资源放在 `static/app/`，避免连同 H5 和微信一起发布。避免把图片散放在组件或页面文件旁。

公共字体配置名 `tms-sc` 是多应用共用的字体和字重标识。公共字体源文件及授权说明在 `packages/mobile-core/assets/fonts/`。构建工具按目标选择字体并写入运行时目录。原生宿主代码放在 `packages/mobile-core/native/<能力>/<平台>/` 或对应原生插件中。平台约定的 `nativeResources`、`uni_modules` 等保持工具链要求的路径。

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
- 组件按“分类 / 大驼峰组件名 / index.vue”组织。仅供该组件使用的子组件放在它的 `modules/` 下。私有组件较多时按职责继续分组，例如 `modules/calendar/MonthRow.vue`。页面私有组件放在有注册页面的分类目录下，例如 `pages/order/modules/`。本分类的下级页面可以引用，其他分类不能直接导入。
- 每个应用在 `pages.json` 注册启动页和其他路由。页面入口位于 `pages/`，不要把 `components/` 的组件或 `modules/` 的私有文件直接注册成页面。
- 子仓的组件入口显式声明与组件目录一致的运行时名称，例如 `DateField/index.vue` 使用 `defineOptions({ name: 'DateField' })`。已有小程序 `options` 的组件在同一对象中追加 `name`，保留样式隔离配置。调试工具和验收脚本优先读取显式名称。
- 多个页面共用的业务组件提升到本仓 `components/`。确认不同应用需要相同的行为后，再把通用部分提取到 Pro，由应用注入数据和业务操作。
- 页面目录保留已有业务分区。主包和分包的注册名须与文件路径逐字匹配。更新跳转、回调、动态映射和随包分发的链接，不修改接口返回的状态值或权限标识。
- H5 启动和微信分享入口可识别原有的小写及中划线页面名。兼容映射按本应用注册表生成，遇到已占用或有歧义的旧路径时跳过。应用自己处理 `onPageNotFound` 时由应用接管微信入口。
- 依赖包、第三方源码和生成产物遵守各自的输入约定。公共库分类后的源码通过构建工具提供稳定的 `@mobile-core` 导入。禁止手动维护 `src/_mobile-core`，所有公共模块标识在忽略大小写后也应唯一。
- 应用入口、清单和页面注册表随子仓维护。公共库可提供登录、找回密码、账号展示和外观设置等组件，页面是否开放、显示哪些数据和跳转到哪里由各应用决定。应用源码统一通过 `@mobile-core` 导入公共模块，避免直接依赖生成目录或 Pro 的物理路径。模块、图片和字体导入的大小写与磁盘文件名保持一致。

财务、人事、仓储、制造、供应链和项目管理的首页将本仓 `config/module.json` 直接交给 `MobileModulePage`，组件按 `Lookup` 类型检查输入。工作台独立运行时只读本仓快照。

## 微信分包与字体

分包的页面、入口和预算由应用维护。需要按组件实际引用关系缩减主包时，在应用的 `mobile-x.json` 设置 `"weixinSubpackageComponents": true`。[分包构建插件](../scripts/mobile-weixin-packages.mjs)读取编译后的 `app.json`、`usingComponents` 和脚本依赖，将单个普通分包独用的组件、模板、脚本和样式一起放到对应分包。主包或多个分包共用的组件保留原位。引用外部模板、相对样式资源或需要源映射的组件也保留原位。插件不处理独立分包。页面入口、跳转路径和源码位置保持不变。

全局样式通过 `@include mobile.apply(...)` 统一处理正文和图标字体。微信端沿用系统正文字体，保留控件的图标字体。H5 可以使用内嵌正文，原生字重取自应用的字体配置。验收微信构建时分别检查主包与各分包的文件、引用和大小，另行核对开发者工具上传口径。

[微信产物检查](../scripts/mobile-weixin-audit.mjs)按实际输出核对页面、分包、组件和脚本依赖。默认单包原始大小上限为 2 MiB，应用可设置更严的预算。钓友集额外检查水域数据来源，货主端检查登录能力和业务入口。平台管理在构建后运行 `pnpm check:mp-weixin` 核对菜单图集和系统工具目录，独立输出目录可作为命令参数传入。

## 登录和页面布局

工作台和平台管理通过 `@mobile-core/login-actions` 管理登录提交、验证码和进入账号帮助时的表单清理。应用传入自己的登录方法，决定是否允许登录及注册、找回密码的地址。找回密码使用 `usePasswordRecoveryForm`，按 `showForm` 切换输入表单和结果提示。进入结果页会卸载密码输入控件。

工作台和平台管理在注册页调用 `useRegistration`，在同一表单内使用 `MobileRegistrationFields`。邮箱、两次密码输入、校验、焦点和 H5 自动填充由公共层维护。子仓提供唯一的 `field-prefix`、隐私说明、提交方法和平台键盘处理。

公共布局按控件角色或显式配置启用。紧凑模式使用 `mobile-compact`，品牌自管外观使用 `brand-display`，需要玻璃错误面板的应用可给 `workspace.apply` 传入 `$glass-error-panels: true`。页面组件的专有选择器由本仓维护。公共样式和组件不根据应用名称或滚动容器 ID 判断业务场景。

## 接口值与路由参数

业务表名、权限、请求、字段含义和校验错误由应用维护。处理返回值时，从 `@mobile-core/api-values` 导入需要的函数。

- 必须是对象的响应先用 `isRecord` 判断，也可用 `readRecord` 得到对象或 `undefined`。缺失时需要报错的字段不能用空对象代替。仅对可缺省的嵌套字段使用 `recordOrEmpty`。
- `readField` 只读取响应对象自身的字段。优先读指定名称，只有值为 `null` 或 `undefined` 才尝试下划线和驼峰的另一种写法。零、空字符串和 `false` 都是有效返回值。需要区分显式清空、字段缺失和无权读取时，由业务接口根据原始字段判断。
- `readScalarText` 与 `readFieldText` 接受字符串和有限数字。只允许字符串并有长度限制时使用 `readText`。
- `@mobile-core/watchMobilePageQuery` 同时提供 `readPageQueryText`。读取 `onLoad` 的搜索词传入 `false`，读取页面地址变化的搜索词传入 `true`。H5 初次加载已解码，重复解码会改变包含百分号的文本。应用负责识别参数及校验目标权限。

## 应用查询与状态

独立查询应用把菜单、查询和权限配置放在本仓的 `src/config/module.json`。多个查询中含义一致的业务状态用顶层 `statusTags` 维护标签和颜色。单个查询可以通过 `statusLabels` 覆盖标签。服务端返回的字典名称和标签类型优先。公共组件保留跨应用通用的启停、审核和进度状态，对未识别的值显示原始状态码。

工作台通过本仓的 `pnpm queries:sync` 更新查询快照，`pnpm queries:check` 核对快照与各应用的配置。一个状态码在不同应用中可能代表不同业务，不能把某个应用的专有含义写为公共默认值。

## 交付检查

父仓联调默认使用当前工作区的 Pro。子仓新增公共接口后，先把提供接口的 Pro 提交推到远端，再同步子仓的 `package.json` 和 `pnpm-lock.yaml`。父仓最后更新子仓指针。可以在工作区内验证子仓安装的包，例如依次运行以下命令。各步遵循本机任务队列配置。

```sh
pnpm modules:install fms
pnpm modules:dispatch typecheck fms --installed-pro
pnpm modules:dispatch build:h5 fms --installed-pro --outDir dist/check-installed-h5
```

`modules:install` 按锁文件冻结安装。依赖有变动时重新执行此步，`--installed-pro` 只选择已经安装的包。检查和构建会显式指定每个子仓的 Pro 路径，缺包或链接回父仓时停止。独立检出时还需核对已提交的源码、配置和资源是否齐全。

运行 `node scripts/check-mobile-quality.mjs` 检查命名、归属、模块路径和路由。检查器按磁盘上的实际文件名核对本仓导入和 `@mobile-core` 标识，Windows 下同样区分大小写，禁止从另一个子仓直接导入源码。用 `pnpm run check:quality` 覆盖控件与纯逻辑回归，按受影响应用继续做类型检查、独立目录构建和真实账号验收。遵守工作区的本机任务队列配置。不要把账号、访问令牌、返回的个人信息或模拟业务记录写进仓库。

司机、货主、安监、平台、工作台、主数据管理与钓友集的控件或纯逻辑用例由子仓的 `test` 脚本收集。可以在子仓运行 `pnpm test`，也可以在 Pro 工作区指定单个应用，例如 `pnpm run modules:dispatch test shipper`。业务验收与这类测试分开执行。独立的单测输入放在测试目录。源码检查会报告误放到 `src/` 的测试文件、模拟数据目录和测试账号开关，也会检查是否从应用源码导入了外部测试目录。核对本地 `supabase/config.toml` 中的 `db.seed.enabled` 和 `auth.sms.test_otp`，保持测试数据初始化关闭，不配置固定验证码。`scripts/fixtures/` 中的控件文案用于上游视觉对照。工作台只在 H5 本地开发预览中提供对应的文档示例，构建时通过 `import.meta.env.DEV` 去除。随应用发布的控件预览使用当前日期、输入与控件状态。对图片、字体等二进制资源只核对目录和名称。脚本、模板、样式、静态图片和 `new URL(相对路径, import.meta.url)` 等本地引用按磁盘上的实际大小写检查。
