function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export type SelectOption = { id: string; name: string; secondaryLabel?: string; group?: string; disabled?: boolean };
type Match = { before: string; hit: string; after: string };
export type SelectResult = SelectOption & { match?: Match; secondaryMatch?: Match };

// GlassSelect treats the query as one phrase. Return the original spelling
// rather than slicing a lowercased label (İ can expand into two code units).
export function glassSelectResults(options: readonly SelectOption[], query: string): readonly SelectResult[] {
  const word = query.trim();
  if (!word) return options;
  const collator = typeof Intl !== "undefined" && typeof Intl.Collator === "function"
    ? new Intl.Collator(undefined, { usage: "search", sensitivity: "base" })
    : undefined;
  const needle = fold(word);
  function position(text: string) {
    for (let i = 0; i + word.length <= text.length; i++) {
      const part = text.slice(i, i + word.length);
      if (collator ? collator.compare(part, word) === 0 : fold(part) === needle) return i;
    }
    return -1;
  }
  function match(text: string): Match | undefined {
    const start = position(text);
    if (start < 0) return;
    const end = start + word.length;
    return { before: text.slice(0, start), hit: text.slice(start, end), after: text.slice(end) };
  }
  const filtered: SelectResult[] = [];
  for (const option of options) {
    const name = match(option.name);
    const secondary = option.secondaryLabel && match(option.secondaryLabel);
    if (secondary) filtered.push({ ...option, match: name, secondaryMatch: secondary });
    else if (name) filtered.push({ ...option, match: name });
    else if (option.group && position(option.group) >= 0) filtered.push(option);
  }
  return filtered;
}

// A short, non-editable picker can receive physical keyboard input without
// opening a text field. Keep the buffer local to the picker, with no timers.
export function createSelectTypeahead() {
  let query = "";
  let expires = 0;
  function reset() {
    query = "";
    expires = 0;
  }
  function find(labels: readonly (string | SelectOption)[], current: number, key: string, now: number) {
    if (now >= expires) reset();
    if (key.length !== 1 || (!query && key === " ")) return -1;
    expires = now + 500;
    const letter = fold(key);
    query += letter;
    function scan(prefix: string, start: number) {
      for (let offset = 0; offset < labels.length; offset++) {
        const index = (start + offset) % labels.length;
        const option = labels[index];
        const name = typeof option === "string" ? option : option.name;
        if (fold(name.trim()).startsWith(prefix)) return index;
        if (typeof option !== "string" && option.secondaryLabel && fold(option.secondaryLabel.trim()).startsWith(prefix)) return index;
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
