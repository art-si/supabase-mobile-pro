// One ordered registry for the H5, Android and HarmonyOS galleries and the React comparison harness.
export const glassExamples = [
  { id: 'glass-button-clear', name: '按钮 · 透明', grid: [13, 7] },
  { id: 'glass-button-props', name: '按钮 · 参数' },
  { id: 'glass-button-tinted', name: '按钮 · 着色' },
  { id: 'glass-button-link', name: '按钮 · 链接' },
  { id: 'glass-button-scrim', name: '按钮 · 遮罩' },
  { id: 'glass-button-corners', name: '按钮 · 圆角' },
  { id: 'glass-button-pull', name: '按钮 · 拉动' },
  { id: 'glass-action-button-basic', name: '操作按钮 · 基础' },
  { id: 'glass-action-button-reset', name: '操作按钮 · 重置' },
  { id: 'glass-tabs-basic', name: '分段切换 · 基础' },
  { id: 'glass-tabs-icons', name: '分段切换 · 图标' },
  { id: 'glass-tabs-vertical', name: '分段切换 · 纵向' },
  { id: 'glass-tab-bar-basic', name: '底部标签栏 · 基础', grid: [13, 7] },
  { id: 'glass-tab-bar-lens', name: '底部标签栏 · 磨砂与液态镜片' },
  { id: 'glass-badge-basic', name: '徽标 · 基础' },
  { id: 'glass-badge-colors', name: '徽标 · 颜色' },
  { id: 'glass-badge-palette', name: '徽标 · 色板' },
  { id: 'glass-badge-product', name: '徽标 · 商品' },
  { id: 'glass-badge-dock', name: '徽标 · 底栏' },
  { id: 'glass-badge-tint', name: '徽标 · 着色' },
  { id: 'glass-badge-inline', name: '徽标 · 内联' },
  { id: 'glass-slide-to-confirm-mirror', name: '滑动确认 · 镜像' },
  { id: 'glass-slide-to-confirm-compact', name: '滑动确认 · 紧凑' },
  { id: 'glass-card-basic', name: '卡片 · 基础' },
  { id: 'glass-card-widgets', name: '卡片 · 小组件' },
  { id: 'range-slider', name: '滑杆' },
  { id: 'range-slider-colors', name: '滑杆 · 颜色' },
  { id: 'switch', name: '开关' },
  { id: 'switch-colors', name: '开关 · 颜色' },
  { id: 'checkbox', name: '复选框' },
  { id: 'checkbox-colors', name: '复选框 · 颜色' },
  { id: 'glass-select-basic', name: '下拉选择 · 基础', grid: [13, 7] },
  { id: 'glass-select-search', name: '下拉选择 · 分组搜索', grid: [13, 13] },
  { id: 'glass-button-group-basic', name: '按钮组 · 基础', grid: [13, 7] },
  { id: 'glass-button-group-split', name: '按钮组 · 分离' },
  { id: 'glass-button-group-vertical', name: '按钮组 · 纵向' },
  { id: 'glass-dropdown-menu-basic', name: '下拉菜单 · 基础', grid: [13, 7] },
  { id: 'glass-dropdown-menu-stretch', name: '下拉菜单 · 拉伸', grid: [13, 7] },
  { id: 'glass-dropdown-menu-group', name: '下拉菜单 · 分组', grid: [13, 7] },
  { id: 'glass-popover-basic', name: '气泡 · 基础', grid: [13, 7] },
  { id: 'glass-menu-basic', name: '菜单 · 基础', grid: [13, 9] },
  { id: 'glass-menu-sides', name: '菜单 · 方向', grid: [13, 11] },
  { id: 'glass-menu-options', name: '菜单 · 选项', grid: [13, 11] },
  { id: 'glass-search-basic', name: '搜索框 · 基础', grid: [13, 7] },
  { id: 'glass-input-basic', name: '输入框 · 基础', grid: [13, 7] },
  { id: 'glass-dialog-basic', name: '对话框 · 基础', grid: [13, 7] },
  { id: 'glass-dialog-stack', name: '对话框 · 堆叠', grid: [13, 7] },
  { id: 'glass-dialog-alert', name: '对话框 · 警告', grid: [13, 7] },
  { id: 'glass-dialog-inline', name: '对话框 · 内联' },
  { id: 'glass-accordion-basic', name: '折叠面板 · 基础', grid: [15, 13] },
  { id: 'glass-accordion-tiles', name: '折叠面板 · 平铺', grid: [13, 11] },
  { id: 'glass-toast-basic', name: '提示 · 基础', grid: [13, 7] },
  { id: 'glass-toast-types', name: '提示 · 类型', grid: [13, 7] },
  { id: 'glass-toast-custom', name: '提示 · 自定义', grid: [13, 7] },
  { id: 'glass-date-reel-basic', name: '日期滚轮 · 基础' },
  { id: 'glass-carousel-vertical', name: '轮播 · 纵向' },
  { id: 'glass-carousel-basic', name: '轮播 · 基础' },
  { id: 'glass-sweep-basic', name: '页面转场 · 基础', grid: [13, 7] },
  { id: 'glass-sweep-options', name: '页面转场 · 选项', grid: [13, 9] },
]

// The reference uses 40px cells with the same radial fade on all renderers.
export function exampleGrid(example:string) {
  const shape = glassExamples.find(item=>item.id === example)?.grid
  if (!shape) return
  const [columns,rows] = shape
  const opacity = Array.from({length:columns*rows}, (_,i)=>{
    const dx = (i%columns - (columns-1)/2) / (columns/2)
    const dy = (Math.floor(i/columns) - (rows-1)/2) / (rows/2)
    return Math.min(1,Math.max(0,(1-Math.hypot(dx,dy))/.45))
  })
  return { columns, rows, opacity }
}

// GlassSelect search fixture, shared with the native gallery.
export const glassCities = Object.entries({
  Türkiye: ['Ankara', 'Antalya', 'İstanbul', 'İzmir'],
  Germany: ['Berlin', 'Hamburg', 'Munich'],
  Spain: ['Barcelona', 'Madrid', 'Seville'],
  Japan: ['Kyoto', 'Osaka', 'Tokyo'],
}).flatMap(([group, names]) => names.map(name => ({ id:name, name, group })))
