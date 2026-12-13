# 移动端项目

- 移动界面默认采用 Pro 的 `mobile-liquid-glass` 设计规范，覆盖登录、导航、搜索、分类与操作菜单，业务内容保持实色。

- 设计和共享开发规则从已安装的 Pro 获取：`pnpm exec mobile-pro design`。已有组件、语义样式与通用逻辑用 `@mobile-core`，不复制源码，不手改 `src/_mobile-core`。
- `.agents/skills` 由安装脚本链接到固定版本 Pro 的技能库。先阅读 `mobile-platform`，再按任务读取其中的公共技能；业务约束以本项目指令为准。技能内容在 Pro 维护，不在本项目安装另一份副本。
- uni-app/Vapor 开发读取 `uniapp` 和 `project-code-quality`；UI 先用 Apple Design / Impeccable，再用 `break-ui` 验证真实数据边界、`mobile-native` 验证触控、键盘和安全区。按目标端核对能力并区分浏览器与真机证据。
- 品牌、页面、权限和数据留在本项目。新增通用能力先在 Pro 实现和测试，再升级本项目的依赖和锁文件。
