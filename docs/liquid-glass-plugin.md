# Liquid Glass 本地验证

[DCloud 插件](https://ext.dcloud.net.cn/plugin?id=31823) 的 ID 为 `art-liquidglass`，免费公开源码，保留作者与上游许可声明。示例是控件状态演示，没有账号、网络服务或音频播放。

## 从鸿蒙开始

1. 在 HBuilderX 5.38 或兼容版本打开解压后的 HarmonyDemo 工程根目录。工程以 TypeScript 和 uni-app x Vapor 运行。真机使用你自己的示例工程标识、鸿蒙包名和调试签名。示例不带钓友集或其他业务应用的标识和密钥。
2. 选择“午后”，在地点菜单选择“林间”。拖动滑块后关闭“环境音”，滑块应停用。
3. 点“预览设置”。确认看到“林间 · 午后”和“静音”。用底栏“控件”返回，确认设置仍保留。再点击“预览”，检查底栏回弹和文字是否重叠。
4. 重开下拉列表，试试连续开合、按系统返回、滑动到边缘后释放。记录复现步骤和系统版本，动效问题最好保留从手指落下到回弹结束的录屏。
5. 接入已有 uni-app x 应用时，只复制 `uni_modules/art-liquidglass`，按插件内 readme 的步骤注册并引入 `native.css`。同一页面只用一个 LgWorkspace。不要覆盖宿主的 App、manifest、pages 和 main。

## Web 对照

在 WebDemo 目录安装 package.json 里的依赖，执行 `npm run dev`。示例采用传统 Vue 3 H5 编译。保留 Vite 适配器和全局 SCSS 入口。浏览器的渲染效果受 WebGL 能力、减少动态效果和减少透明度设置影响。此结果不能用来声明 uni-app x Web、Android 或 iOS 的兼容性。

## 日常维护

共享组件源码在 `packages/mobile-core/src`，插件元数据和两个示例的公共模板在 `packages/mobile-core/glass-kit`。在 Pro 根目录运行以下命令，每次选择新的输出目录。只生成插件时，输出位置是宿主的源码目录。

```powershell
node scripts/export-liquid-glass.mjs .git/preview-01/HarmonyDemo app-harmony
node scripts/export-liquid-glass.mjs .git/preview-01/WebDemo h5
node scripts/export-liquid-glass.mjs .git/preview-01/Host
node scripts/export-liquid-glass.mjs .git/preview-01/Probe app-harmony --probe
node --test scripts/tests/glass-export.test.mjs scripts/tests/glass-select-motion.test.mjs scripts/tests/native-glass-press.test.mjs
```

Probe 额外注册所有公开组件，适合在 HBuilderX 对整个包做编译检查。不要将 Probe 随插件发布。导出器沿组件依赖收集源码，生成相对路径、.uvue 入口和原生样式。宿主工程无需接入 Pro 的 PostCSS 配置。修复请回到源组件，然后生成新目录进行比较。脚本遇到现有插件目录会停止，以免丢失本地修改。

## 发布前检查

- 在 [DCloud 插件发布规范](https://doc.dcloud.net.cn/uni-app-x/plugin/publish.html) 核对作者 ID 和组件分类。保持目录、导入路径和文档中的正式 ID 一致。只把插件目录用于提交，示例工程单独提供。
- 核实发布主体、授权方式、价格、支持渠道和第三方许可。当前只保留上游许可，不能据此推定整套组件的对外授权。检查 web 端 @wot-ui/ui 和 @thegw/liquidglass-vue 依赖在全新下载工程中的安装和打包方式，确保符合第三方组件要求。
- 根据 [uni_modules 兼容信息](https://uniapp.dcloud.net.cn/plugin/uni_modules.html) 和 [Vapor 说明](https://doc.dcloud.net.cn/uni-app-x/app-vapor.html) 按实际验证结果填写兼容矩阵。未验证项保留待定。鸿蒙应用的截图、独立插件编译结果、独立插件真机记录分开保存。
- 更新版本、更新记录、平台截图、演示视频和隐私声明。确认示例不包含业务数据或签名。用全新项目从本地导入、编译、安装，回归暗色、字体放大、返回、长列表、输入键盘和底部安全区，再决定是否提交。
