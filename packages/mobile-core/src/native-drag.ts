export type DragPoint = { x: number; y: number }
export type DragPointer = DragPoint & { id: number }
export type DragBounds = { width: number; height: number }
export type NativeDrag = { pointer: DragPointer; origin: DragPoint }

const validPoint = (value: DragPoint) => Number.isFinite(value.x) && Number.isFinite(value.y)
export function beginNativeDrag(pointer: DragPointer, origin: DragPoint): NativeDrag | undefined {
  if (!Number.isFinite(pointer.id) || !validPoint(pointer) || !validPoint(origin)) return
  return { pointer: { ...pointer }, origin: { ...origin } }
}

export function moveNativeDrag(drag: NativeDrag, pointer: DragPointer, bounds: DragBounds, size: DragBounds): DragPoint | undefined {
  if (pointer.id !== drag.pointer.id || !validPoint(pointer) ||
      ![bounds.width, bounds.height, size.width, size.height].every(Number.isFinite) ||
      bounds.width < size.width || bounds.height < size.height || size.width <= 0 || size.height <= 0) return
  return {
    x: Math.max(0, Math.min(bounds.width - size.width, drag.origin.x + pointer.x - drag.pointer.x)),
    y: Math.max(0, Math.min(bounds.height - size.height, drag.origin.y + pointer.y - drag.pointer.y))
  }
}
