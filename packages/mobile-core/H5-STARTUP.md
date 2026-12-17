# H5 首屏与恢复

宿主的 `index.html` 将 `<!-- mobile-boot -->` 放在应用挂载元素内，设置页面 `<title>`，即可使用 Pro 的默认首屏。Vue 接管后会替换首屏，不需要业务页维护 loading 状态。

### 品牌样式（可选）

启动图标、标题与状态作为同一组，居中在扣除系统安全区后的可用区域。遇到短横屏或大字而放不下，自动从顶部开始并保留滚动；宿主不应再加垂直偏移。

在带有默认启动标记的挂载节点设置 `data-mobile-boot-brand`，使用中性的“正在启动…”、静止品牌图标与轻微呼吸提示。宿主用 CSS 自定义属性配置 `--boot-logo`（同源 `url(...)`）、`--boot-canvas`、`--boot-ink`、`--boot-muted` 和 `--boot-signal`。未选用的项目保持原有样式。减少动态效果时保留静态指示，慢加载和失败态复用共享重载逻辑，无人为启动延时。

如果宿主已有品牌首屏，在 `transformIndexHtml` 的 `order: 'pre'` 阶段替换上述标记。只需提供三个属性，不要复制恢复脚本：

```html
<div data-mobile-boot-root role="status" aria-live="polite">
  <strong>应用名称</strong>
  <span data-mobile-boot-message>正在加载…</span>
  <button type="button" data-mobile-boot-retry hidden>重新加载</button>
</div>
```

- 入口模块加载失败或执行时抛出未捕获异常时，首屏会显示失败说明和可用键盘操作的重载按钮。
- 等候超过 15 秒仅提示加载较久，不判定为失败。无论何种状态，都不会自动重载或清除存储。
- 用户选择重载时会保留当前 URL（含查询参数及 hash）。挂载之后的业务异常仍由业务页处理。
- 模块应使用同源入口；图片、无关脚本和外部统计脚本的异常不应冒充应用故障。HTML 本身无法打开、浏览器禁用脚本时，不在这个恢复机制的处理范围内。
- 品牌模板的按钮须初始 `hidden`。旧版 Pro 不识别这些标记时，原有启动照常工作，不会显示失效的按钮。

验证共享控制器：`node --test scripts/tests/h5-boot-recovery.test.mjs`。宿主接入后，还应在本地浏览器拦截**实际打包入口**，再手动重载，确认能回到同一深链。
