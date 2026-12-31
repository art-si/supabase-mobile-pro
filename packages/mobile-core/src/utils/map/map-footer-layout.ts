export function mapFooterLayout(safeBottom: number, showCredit: boolean, creditHeight = 0) {
  const edge = Math.max(0, safeBottom) + 8
  const creditSpace = showCredit ? Math.max(16, Math.ceil(creditHeight)) + 4 : 0
  const controls = 30
  return {
    edge,
    creditSpace,
    canvas: edge + creditSpace,
    controls,
    selection: controls + (showCredit ? 6 : 0)
  }
}

export function mapWindowBottomInset(info: {
  screenHeight: number
  screenTop?: number
  windowHeight: number
  safeArea?: { bottom: number }
  safeAreaInsets?: { bottom: number }
}) {
  const belowSafeArea = info.safeArea ? info.screenHeight - info.safeArea.bottom : 0
  const inset = Math.max(0, info.safeAreaInsets?.bottom ?? belowSafeArea)
  if (!info.safeArea || typeof info.screenTop !== 'number') return inset
  // A window already ending above the system navigation bar needs no second inset.
  return Math.min(inset, Math.max(0, info.screenTop + info.windowHeight - info.safeArea.bottom))
}
