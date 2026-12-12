const assert = require('node:assert/strict')

// Measure the selected fill, not just the full-size interactive button.
module.exports = async function checkWorkbenchSegments(page) {
  const rows = await page.locator('.mobile-workbench-directory .tabs').evaluate(track => {
    const { top, bottom } = track.getBoundingClientRect()
    return [...track.querySelectorAll('.tab.mobile-action')].map(button => {
      const face = button.querySelector('.tab-inner')
      const label = face.querySelector('.tab-label')
      const a = button.getBoundingClientRect()
      const b = face.getBoundingClientRect()
      const c = label.getBoundingClientRect()
      return {
        width: a.width, height: a.height, insetTop: b.top - top, insetBottom: bottom - b.bottom,
        labelOffset: (c.top + c.bottom - b.top - b.bottom) / 2,
        selected: face.classList.contains('tab-inner--selected'),
        pressed: button.getAttribute('aria-pressed') === 'true'
      }
    })
  })
  assert.equal(rows.filter(row => row.selected).length, 1)
  for (const row of rows) {
    const detail = JSON.stringify(row)
    assert.equal(row.pressed, row.selected, detail)
    assert(row.width >= 44 && row.height >= 44, detail)
    assert(row.insetTop > 0 && row.insetBottom > 0, detail)
    assert(Math.abs(row.insetTop - row.insetBottom) <= 0.5, detail)
    assert(Math.abs(row.labelOffset) <= 0.5, detail)
  }
  return rows
}