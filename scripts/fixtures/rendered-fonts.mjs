// Inspect painted glyphs on the device-sized H5 page. A declared CSS stack or a
// downloaded file alone does not tell us which face rendered a particular label.
const selector = [
  '.bottom-nav__bar .bottom-nav__label', '.bottom-nav__bar .bottom-nav__label *',
  '.bottom-nav__bar .mobile-icon__glyph', '.bottom-nav__bar .mobile-icon__glyph *'
].join(', ')

export async function renderedTabFonts(page, { embedded }) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('DOM.enable')
    await session.send('CSS.enable')
    const { root } = await session.send('DOM.getDocument')
    const samples = await page.evaluate(async selector => {
      await document.fonts.ready
      const rows = []
      const nodes = document.querySelectorAll(selector)
      nodes.forEach((node, index) => {
        if (![...node.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return
        const rect = node.getBoundingClientRect()
        if (!rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 ||
            rect.top >= innerHeight || rect.left >= innerWidth) return
        const style = getComputedStyle(node)
        const kind = node.closest('.mobile-icon__glyph') ? 'icon' : 'label'
        rows.push({ index, kind, family: style.fontFamily, weight: style.fontWeight,
          size: style.fontSize, lineHeight: style.lineHeight, width: rect.width, height: rect.height })
      })
      return rows
    }, selector)
    const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
    const issues = []
    for (const row of samples) {
      const nodeId = nodeIds[row.index]
      if (!nodeId) throw Error('H5 navigation changed during font inspection')
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId })
      row.painted = fonts.filter(font => font.glyphCount > 0)
      const expected = row.kind === 'icon' ? 'Mobile Pro Icons' : embedded ? 'TMS Sans SC' : null
      if (!row.painted.length) issues.push('No painted ' + row.kind + ' glyphs at ' + row.index)
      else if (expected && (row.family.split(',')[0].trim().replace(/["']/g, '') !== expected ||
          row.painted.some(font => !font.isCustomFont))) {
        issues.push('Unexpected fallback for ' + expected + ' at ' + row.index)
      }
    }
    if (!samples.some(row => row.kind === 'label')) issues.push('Missing painted tab labels')
    return { embedded, samples, issues }
  } finally {
    await session.detach()
  }
}
