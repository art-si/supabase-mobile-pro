---
name: uniapp
description: 用于 uni-app Vue 3 项目页面、接口、会话与跨端逻辑的开发、重构和审查。适用于 TypeScript、Wot UI、UnoCSS 工程；nvue 与 uni-app x 需另核对其平台规则。
---

# uni-app 开发规范

## Pro 项目适配

本技能基于 `youlaitech/youlai-skills`，固定来源见 Pro 的 `skills-lock.json`。先读宿主 `AGENTS.md` 和共享 `mobile-platform`；下面的示例目录、命名、注释和接口协议是参考，不覆盖现有工程契约。

- 公共组件、工具和平台行为归 Pro 的 `packages/mobile-core/src`；业务、路由、权限、接口和品牌留宿主。禁止改 `src/_mobile-core` 生成文件或在消费仓复制公共实现。
- 读取实际构建配置，区分传统 uni-app Vue 3、uni-app x 和 Vapor；`.uvue`、UTS、原生渲染与 H5/微信的能力分别核对。沿用 Pro 的构建/同步入口，不另搭脚手架或编译插件。
- 已安装 `@wot-ui/ui` v2 时按共享 `wot-ui-v2` 及当前版本文档使用，不换成 `wot-design-uni` v1。未安装 UnoCSS、uni-pages、uni-layouts 的仓库不因参考示例引入它们。
- 复用 Pro 的会话、请求、主题和存储边界；实时连接仅在已有业务需要时处理，不因示例新增 WebSocket 或替换 Supabase 协议。
- 改 UI 后按 `break-ui` 检查数据边界，按 `mobile-native` 检查触控/键盘/安全区；H5 为视觉基准，微信、安卓、鸿蒙保留各自原生能力与真机验收要求。

先读取 `package.json`、锁文件、Vite 配置及相关源码，确认目标平台，再按任务读取下表。依赖版本以项目为准；Wot v1/v2、uni-app 与 uni-app x 的 API 不混用。

命名、注释格式与样式分工是项目约定，框架机制以对应版本的官方文档为准。普通功能复用现有目录和封装，不为减少几行代码增加层次或依赖。

## 按需读取

| 任务                          | 规范                                             |
| ----------------------------- | ------------------------------------------------ |
| 文件、变量、函数、Store、事件 | [命名](references/naming.md)                     |
| 请求与响应类型、API 边界      | [类型与接口](references/types-api.md)            |
| 注释、TSDoc、TODO、编译指令   | [注释](references/comments.md)                   |
| UnoCSS、BEM、SCSS、主题       | [样式](references/styles.md)                     |
| 目录、分包、页面配置、布局    | [页面与布局](references/pages-layout.md)         |
| 会话续期、登录失效、WebSocket | [会话与实时连接](references/session-realtime.md) |
| 表单、分页、缓存、验收        | [质量检查](references/quality.md)                |

## 改动边界

- 同一概念复用既有类型和命名；`UserQuery` / `PageQuery` 只是示例，不为统一后缀改写稳定接口。
- 注释说明非显然的约束、单位和原因，遵守宿主习惯；不强制给所有内部函数和类型补多行 JSDoc。
- 保留 `#ifdef/#ifndef/#endif` 等编译指令，不能作为普通注释删除。
- 改动覆盖必要的调用处、类型、示例和文档；不顺带重写无关业务、第三方或生成文件。
- 按改动风险选择类型检查、行为测试与目标平台验证；仅更新规范时检查结构、链接和内容一致性。
