/** Clamp the dragged photo inside a square crop. Offsets are in screen pixels. */
export function avatarCropFrame(width: number, height: number, edge: number, screenEdge: number,
  angle: number, zoom: number, offsetX: number, offsetY: number) {
  const ratio = edge * zoom / Math.min(width, height)
  const scale = edge / screenEdge
  const rotated = angle % 180 !== 0
  const limitX = Math.max(0, ((rotated ? height : width) * ratio - edge) / (2 * scale))
  const limitY = Math.max(0, ((rotated ? width : height) * ratio - edge) / (2 * scale))
  const x = Math.max(-limitX, Math.min(limitX, offsetX))
  const y = Math.max(-limitY, Math.min(limitY, offsetY))
  return { x, y, centerX: edge / 2 + x * scale, centerY: edge / 2 + y * scale, width: width * ratio, height: height * ratio }
}
