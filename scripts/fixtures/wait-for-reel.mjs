// Published values can precede the end of the spring by several frames.
export async function waitForReel(page, wheels) {
  const deadline = Date.now() + (Number(process.env.GLASS_TIMEOUT) || 12000)
  for (;;) {
    const rows = await wheels.evaluateAll(cols => cols.map(col => {
      const reel = col.closest('[data-reel]')
      const win = reel?.querySelector('[data-reel-window],[data-window]')
      const row = win && Array.from(win.children).find(el =>
        el.style.opacity === '1' && Math.abs(new DOMMatrix(el.style.transform).m42) < 0.01)
      return {
        visible: !!row && !reel.closest('[data-reel-intro]') && getComputedStyle(win).opacity === '1',
        center: Number.parseInt(row?.textContent, 10),
        value: col.getAttribute('aria-valuenow')
      }
    }))
    if (rows.length === 5 && rows.every(r => r.visible && r.value !== null && r.center === Number(r.value))) {
      return rows.map(r => r.center)
    }
    if (Date.now() > deadline) throw Error('Reel did not settle ' + JSON.stringify(rows))
    await page.waitForTimeout(85)
  }
}
