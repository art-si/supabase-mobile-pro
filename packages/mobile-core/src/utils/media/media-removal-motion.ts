/** The queue removes the media synchronously; only this empty glass rim animates.
 * Never clone photos, blob URLs, form data or event handlers into an exit layer. */
export function mediaRemovalMotion(root: HTMLElement | null | undefined, index: number) {
  if (!root || !root.isConnected || typeof root.animate !== 'function'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || window.matchMedia('(forced-colors: active)').matches) return
  const tiles = [...root.querySelectorAll<HTMLElement>('.mobile-evidence__item')]
  const tile = tiles[index]
  if (!tile) return
  const before = tiles.map(node => node.getBoundingClientRect())
  const box = before[index]
  if (!box.width || !box.height) return
  const origin = root.getBoundingClientRect(), css = getComputedStyle(tile)
  const rim = document.createElement('span')
  rim.setAttribute('aria-hidden', 'true')
  rim.setAttribute('inert', '')
  rim.dataset.mediaExit = ''
  Object.assign(rim.style, {
    position: 'absolute', left: box.left - origin.left + 'px', top: box.top - origin.top + 'px',
    width: box.width + 'px', height: box.height + 'px', pointerEvents: 'none',
    boxSizing: 'border-box', borderRadius: css.borderRadius, zIndex: '2',
    border: '1px solid var(--mobile-workspace-line, #ccd3d9)',
    background: 'var(--mobile-workspace-surface, #fff)',
  })
  return () => {
    const after = [...root.querySelectorAll<HTMLElement>('.mobile-evidence__item')]
    if (!root.isConnected || after.length !== before.length - 1) return
    root.appendChild(rim)
    const animation = rim.animate([{ opacity: .52, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(.88)' }],
      { duration: 155, easing: 'cubic-bezier(.2,.68,.27,1)', fill: 'both' })
    // A backgrounded GPU may defer Animation.finished until the next rendered
    // frame. Removal is final: do not keep a decorative DOM node until then.
    let done = false
    const clear = () => {
      if (done) return
      done = true
      clearTimeout(deadline)
      rim.remove()
      animation.cancel?.()
    }
    const deadline = setTimeout(clear, 210)
    animation.finished.then(clear, clear)
    // FLIP just the remaining tiles. Their order, target size and focus stay real.
    after.forEach((node, i) => {
      const old = before[i < index ? i : i + 1]
      const now = node.getBoundingClientRect()
      const dx = old.left - now.left, dy = old.top - now.top
      if (Math.abs(dx) + Math.abs(dy) > 1)
        node.animate([{ translate: dx + 'px ' + dy + 'px' }, { translate: '0px 0px' }],
          { duration: 185, easing: 'cubic-bezier(.22,.75,.25,1)' })
    })
  }
}
