interface Size { width: number; height: number }

// Double the fitted image, keeping the original centre in view. With aspectFit,
// enlarging the whole stage would double the black bars around the photo too.
export function imageZoomFrame(stage: Size, image: Size) {
  if (!(stage.width > 0 && stage.height > 0)) return
  const ratio = image.width / image.height
  const aspect = Number.isFinite(ratio) && ratio > 0 ? ratio : stage.width / stage.height
  const width = Math.max(stage.width, 2 * Math.min(stage.width, stage.height * aspect))
  const height = Math.max(stage.height, 2 * Math.min(stage.height, stage.width / aspect))
  return { width, height, left: (width - stage.width) / 2, top: (height - stage.height) / 2 }
}

// The native drag handle moves from zero to bounds minus its own size.
// Offset its track by the full overflow so the midpoint centres the picture.
export function imagePanTrack(frame: NonNullable<ReturnType<typeof imageZoomFrame>>) {
  const dx = 2 * frame.left, dy = 2 * frame.top
  const bounds = { width: frame.width + dx, height: frame.height + dy }
  return {
    origin: { x: frame.left, y: frame.top },
    bounds,
    style: {
      left: -dx + 'px', top: -dy + 'px',
      width: bounds.width + 'px', height: bounds.height + 'px',
    },
  }
}
