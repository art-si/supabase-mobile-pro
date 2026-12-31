// Compile once per query. Separate fields so a term cannot span a group
// heading and the start of the next label.
export function searchTerms(query: string) {
  const text = query.trim().toLowerCase()
  if (!text) return
  const terms = text.split(/\s+/)
  return (...fields: (string | undefined)[]) => {
    const entry = fields.join('\n').toLowerCase()
    return terms.every(term => entry.includes(term))
  }
}
