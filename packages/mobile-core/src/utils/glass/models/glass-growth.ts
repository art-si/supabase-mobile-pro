// React GlassLayer scales the label and surface together, adding at most
// six logical pixels to each side even on a full-width primary action.
export function glassGrowth(width: number, pressed: boolean) {
  return 1 + Math.min(pressed ? .08 : .04, 12 / Math.max(1, width))
}
