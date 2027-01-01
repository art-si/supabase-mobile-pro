# 移动端代码验收

在 Pro 主仓使用锁定的 pnpm 版本。首次检出先执行 `pnpm modules:init` 和 `pnpm install --frozen-lockfile`。本地和拉取请求使用同一个入口。

```sh
pnpm check:quality
```

命令依次检查源码、核对笔记应用同步的共享文件、运行平台与媒体回归。任何一步失败，命令都会返回非零状态。检查需要有权检出所有已登记的子仓。CI 只读检出，不向测试传递部署密钥。子仓先提交相关改动，主仓再更新指针，否则干净检出无法复现联调结果。

## 推送前检查

提交主仓后，推送 `master` 前运行 `pnpm check:push`。脚本从本机 Git 对象库检出临时副本，按主仓提交记录的版本读取各个子仓。首次使用先执行 `pnpm modules:init`。运行期间可以继续编辑，尚未提交的源码、生成目录和本机安装的 Pro 都不会进入验证副本。

脚本在副本中运行 `check:quality`，随后将钓友集分别安装到两个独立目录，使用锁文件指定的 Pro 和当前提交的 npm 包执行类型检查与测试。若仅固定版缺失接口，先将消费端依赖升级到已发布且包含接口的 Pro 提交，用 pnpm 重新生成锁文件，再提交子仓和主仓指针。若 Note 同步检查失败，执行 `node scripts/sync-note-back.mjs` 后核对并提交 Note 副本和主仓指针。

GitHub 的 `Mobile platform checks` 还会构建独立模板、钓友集 H5 和微信包。`Mobile H5 Pages` 负责站点构建、发布和线上入口检查。排查时先按同一个提交号分别查看两条工作流。

## 如何判断问题

| 检查项 | 通过条件 |
| --- | --- |
| 部署配置 | 客户端业务逻辑不固定本机端口、项目服务地址或站点域名。部署差异从环境读取，公开项目归属可以放在应用自己的配置文件。 |
| 凭据 | 客户端只使用发布键等公开参数。构建会移除已识别的服务端变量，也会过滤错填到公开变量的 `sb_secret_` 值。诊断只显示文件、行号和规则。 |
| 类型与错误 | 不使用显式 `any`、`@ts-ignore`、`@ts-nocheck` 或调试日志。对未知输入做运行时验证。业务提示使用 `UserFacingError` 或受控错误码映射，上游异常内容留在诊断边界内。 |
| 账号与权限 | 旧请求在成功、失败、重试时都要检查所属会话。同一账号再次登录也要隔离。对禁用标志、冲突字段、权限撤销和一次性操作分别写测试。 |
| 分页与写入 | 验证空页、重复游标、交叠记录、取消和迟到响应。对可能已提交的写操作保留恢复依据，收到可靠确认后再清理本地数据或附件。 |

[源码规则](../scripts/check-mobile-quality.mjs)扫描共享源码、共享原生插件、启动模板、各应用的源码及存在的 Android 和 HarmonyOS 宿主源码。生成的 `_mobile-core`、业务应用内第三方模块及供应商副本不重复扫描。笔记的同步文件另用 `node scripts/sync-note-back.mjs --check` 校验。规则针对已知写法，无法证明所有字符串都适合部署。审核时仍需逐项确认新增域名、权限、阈值和业务默认值的来源。公开 SDK 协议、法规链接、标准状态码和测试样例应保留其真实含义。

### 增加应用或规则

- 新应用注册为 `modules/supabase-mobile-<别名>`，同时登记 Git 子模块和 gitlink。用 `pnpm modules:list` 检查识别结果。只有历史兼容别名允许作为未登记的本地工程使用。
- 共享行为放在 `packages/mobile-core/src`。路由、业务权限、发布配置和接口模型归应用所有。新增共用工作台认证的管理应用时，在 [工作台客户端清单](../scripts/workspace-clients.mjs) 登记。
- 新规则至少补一条应失败的示例和一条合法反例。测试使用虚拟项目与凭据。修改共享文件后如有笔记副本差异，运行 `node scripts/sync-note-back.mjs`，一起检查源文件与生成差异。

## 验证独立安装和应用构建

安装各子仓依赖后，从主仓运行以下命令。构建目录相对于各自子仓，避免覆盖已发布的 `docs`。笔记独立构建，保留自己的样式和发布流程。

```sh
pnpm test:starter
pnpm modules:install
pnpm modules:check
pnpm build:h5 --outDir dist/qa-h5
pnpm build:mp-weixin --outDir dist/qa-mp-weixin
pnpm build:h5 note --outDir dist/qa-h5
pnpm build:mp-weixin note --outDir dist/qa-mp-weixin
```

主仓调度会指向当前 Pro 工作区。独立部署时，使用已包含本次共享接口的固定 Pro 版本，并更新子仓锁文件。模板验收从实际打包文件全新安装，覆盖类型检查和两端构建。

## 联调配置

使用 `pnpm modules:check-auth` 复核工作台和管理应用的认证地址、发布键格式与项目一致性。命令只显示缺失字段和覆盖来源。单独启动主数据管理需要其自身的 `VITE_PLATFORM_API_URL` 和 `VITE_PLATFORM_API_PUBLIC_KEY`。多服务联调只校验此次启动的应用，可用 `MOBILE_DEV_PORT_DRIVER` 等 `MOBILE_DEV_PORT_<大写别名>` 改端口，重复端口会在启动前报错。

| 场景 | 配置来源 |
| --- | --- |
| 工作台托管 | `VITE_WORKSPACE_PAGES_ORIGIN` 和应用的 `src/config/workspace-deployment.json` |
| 货主与运输管理互跳 | `VITE_TMS_MOBILE_URL`、`VITE_MOBILE_SHIPPER_ORIGIN`，正式和演示网页入口分别使用 `VITE_TMS_WEB_URL`、`VITE_TMS_DEMO_WEB_URL` |
| 高德 JS | `VITE_AMAP_KEY` 为公开参数。`VITE_AMAP_SERVICE_HOST` 默认使用同源 `/_AMapService`，健康检查 `/_AMapService/health` 应返回 204。安全码留在服务端。 |
| 司机地址与路线 | `VITE_AMAP_WEB_SERVICE_HOST` 指向 HTTPS 代理，服务端补充 Web 服务凭据。代理缺失时保留已有定位和手工流程。 |

## 发布前的实测记录

代码检查、构建、模拟数据、真实服务和真机分别记录。跨应用界面改动需逐应用记录触摸滚动、末项与底栏的净距、每个入口的点击结果、返回和关层后的滚动恢复。覆盖窄屏、横屏、深色、大字号与键盘焦点。异常路径至少包含缺少配置、空状态、超时、重复操作、切换账号和权限撤销。浏览器模拟记录实际引擎及硬件加速状态。

微信输出使用 `node scripts/check-weixin-wxss.mjs --compiler <wcsc路径> <输出目录...>` 验证。原始文件预算、开发者工具上传包分析与真机证据分别留存。Android、HarmonyOS 按实际渲染器检查系统返回、安全区、输入法和宿主关闭行为。详细清单见[跨端验收要求](../.agents/skills/uni-app-x-compatibility/references/targets.md)。
