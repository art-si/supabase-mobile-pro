/** Choose the first drawer stop from the fields and actions that will be shown. */
export function detailSheetOpening(values: readonly unknown[], otherRows = 0): number {
  let rows = otherRows
  for (const value of values) {
    const lines = String(value ?? '').split(/\r?\n/)
    rows += lines.reduce((height, line) => height + Math.max(1, Math.ceil(line.length / 26)), 0)
    if (rows >= 7) return .9
  }
  if (rows >= 7) return .9
  if (rows >= 5) return .75
  return rows > 2 ? .6 : .45
}
