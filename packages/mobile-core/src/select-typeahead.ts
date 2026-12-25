// A short, non-editable picker can receive physical keyboard input without
// opening a text field. Keep the buffer local to the picker, with no timers.
function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function createSelectTypeahead() {
  let query = "";
  let expires = 0;
  function reset() {
    query = "";
    expires = 0;
  }
  function find(labels: readonly string[], current: number, key: string, now: number) {
    if (now >= expires) reset();
    if (key.length !== 1 || (!query && key === " ")) return -1;
    expires = now + 500;
    const letter = fold(key);
    query += letter;
    function scan(prefix: string, start: number) {
      for (let offset = 0; offset < labels.length; offset++) {
        const index = (start + offset) % labels.length;
        if (fold(labels[index].trim()).startsWith(prefix)) return index;
      }
      return -1;
    }
    // Two identical letters can be either a real prefix or a request to
    // cycle. Prefer an exact prefix before cycling to the next matching row.
    const hit = scan(query, query.length === 1 ? current + 1 : Math.max(0, current));
    return hit < 0 && query.length > 1 && query === letter.repeat(query.length)
      ? scan(letter, current + 1) : hit;
  }
  return { find, reset };
}
