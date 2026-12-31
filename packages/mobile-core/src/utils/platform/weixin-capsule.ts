type MenuRect = { top: number; bottom: number; left: number; right: number; height: number }

// Keep full clearance for sheets and keyboard scrolling even when the title fits beside the menu.
export function weixinCapsuleLayout(safeTop: number, width: number, menu?: MenuRect) {
  if (!menu || !(menu.height > 0 && menu.top >= safeTop && menu.bottom > menu.top && Number.isFinite(menu.bottom))) {
    return { clearance: safeTop + 48 }
  }
  const clearance = menu.bottom + Math.max(4, menu.top - safeTop)
  // Leave space for two 44px controls, their gaps, the page inset and a short title.
  if (!(menu.left >= 208 && menu.right > menu.left && menu.right <= width && Number.isFinite(width))) {
    return { clearance }
  }
  return {
    clearance,
    rowTop: Math.max(safeTop, (menu.top + menu.bottom - 44) / 2),
    endInset: width - menu.left + 8
  }
}
