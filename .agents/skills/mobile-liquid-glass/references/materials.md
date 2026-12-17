# Surfaces & layout · 材质与布局

## Check the mounted surface · 检查实际挂载层

An overlay mounted outside the screen may lose local theme roles. Pass a small set of resolved color, size and edge roles through the host's theme or portal API. Check the mounted panel in light, dark and solid modes. Avoid changing the whole document theme for one sheet. If a header already composites the backdrop, give its close button an opaque or tinted face with an inner edge. A second blur can muddy the icon without revealing more context.

浮层离开页面容器后可能失去局部主题。通过项目的主题或浮层接口传递必要的颜色、尺寸和边缘样式，在明暗和实底模式下检查实际挂载层。避免因单个弹层修改整份文档的主题。标题栏已有背景合成时，关闭键用实底或浅色填充配内亮边，减少重复模糊。

## Start with the backdrop · 从背景判断

| Situation · 场景 | Decision · 选择 | Failure signal · 退回条件 |
| --- | --- | --- |
| Uniform surface · 纯色 | Solid tint, hairline edge, soft contact shadow. 实色、细边与轻投影。 | If removing blur changes nothing, omit the filter. 去掉模糊看不出差异就省掉。 |
| Scrolling text · 滚动文字 | Use a more opaque base and modest blur on one floating group. 提高底色不透明度，同组控件共享模糊。 | If two lines compete, increase opacity before blur. 透字时先加强底色。 |
| Imagery · 图片与地图 | Use a local scrim or solid plate behind labels. Use a narrow highlight at the perimeter. 在文字后局部衬底，亮边靠外。 | Check both white sky and dark foreground. Test selected text too. 在最亮和最暗背景核对选中文字。 |
| Reading & input · 阅读与输入 | Keep documents, values, validation, list rows and fields opaque. 文字、数值、错误、列表行与字段保持实底。 | Remove nested filters and avoid dimming all descendants. 去掉嵌套滤镜，不对整个容器降透明度。 |

### Optical order · 光学层次

Background → optional sampling → protective tint → fine inner rim and restrained shadow → selection → sharp label → visible focus. In dark mode reduce edge brightness. Keep highlights away from glyphs. Check adjacent dark frames for glowing halos.
背景、可选采样、保护底色、细亮边与轻投影、选中底色、清晰文字、焦点环依次叠放。暗色收敛亮边，避免高光扫过文字和控件泛白。

A light rim simulates depth. If actual refraction is required, sample the backdrop only in a thin perimeter band. Keep displacement zero in the center and outside the shape. Never warp labels or hit geometry. Measure cost on target devices before enabling a shader. Drop displacement first, then blur, keeping tint and outline.
亮边可以模拟厚度。确需折射时只在窄边缘偏移背景采样，中心和外部偏移归零。文字与点击范围保持不变。着色器先测目标设备，降级时依次去掉折射、模糊，保留底色和轮廓。

## Match the roles · 统一角色

- **Header · 顶栏** — Compare the same page level and scale. Inspect computed font, line height, weight, leading gap and icon center. Inspect custom slots and host overrides before changing a global token. A mobile starting point without tokens is 20 px for a page title and 18 px on a compact screen, with 16 px body text. Preserve user scaling. 同级同宽比较字号、行高、字重、前导间距和图标中心。优先排查自定义插槽及覆盖样式。没有规范时可从常规标题 20、窄屏 18、正文 16 CSS px 起步。保留系统放大。
- **Actions · 操作** — Separate visual size from hit size. Aim for at least 44 × 44 CSS px on mobile web or follow larger platform targets. Allow long translations to wrap. A pill needs end radii at least half its rendered height, including the selected layer. 图标可以小，触控区按平台留足。长文案能换行。胶囊与选中底色均量实际高度，端部半径至少为其一半。
- **Sign-in & search · 登录与搜索** — Keep persistent labels, clear/reveal controls, focus and errors. Test keyboard occlusion and the submit path. 移除干扰文字的装饰，保留输入标签、清除、显隐、焦点与错误。键盘打开后仍能提交。
- **Dock · 底栏** — Reserve the measured bar footprint, bottom inset and spacing once in the scroll owner. Check the last actionable edge against the bar’s top after scrolling. 在真实滚动区域预留底栏高度、间距与安全区。避免重复累加。到底后末项操作须完整露出。

## Platform choices · 平台选择

On web, start with an opaque color. Guard transparent color and backdrop blur together with a feature query. Give accessibility overrides equal or greater precedence, including prefixed properties. Test real compositing in the hierarchy. A parent with opacity or a filter can change the sampled backdrop. See the [working example](../assets/lab.html).
网页先设实底，能力检测通过后同时启用透明底与模糊。辅助功能覆盖的优先级要足够，并处理前缀属性。检查祖先层的透明度和滤镜是否改变采样结果。

For native apps prefer platform materials, safe-area and accessibility APIs. For mini programs and constrained renderers, bind state directly to elements. Keep a solid selected background without DOM queries or pseudo-elements. Verify each rendering path separately.
原生优先使用系统材质、安全区与辅助功能。小程序及受限渲染端直接绑定选中类，在没有 DOM 和伪元素时保留实色选中态。各端单独验收。
