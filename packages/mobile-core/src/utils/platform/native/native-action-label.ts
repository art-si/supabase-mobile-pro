function collectClasses(value: unknown, classes: Set<string>) {
  if (typeof value === 'string') {
    for (const name of value.split(/\s+/)) if (name) classes.add(name)
  } else if (Array.isArray(value)) {
    for (const item of value) collectClasses(item, classes)
  } else if (value && typeof value === 'object') {
    for (const [name, active] of Object.entries(value)) if (active) collectClasses(name, classes)
  }
}

function classTone(classes: Set<string>) {
  const names = [...classes]
  return ['danger', 'secondary', 'primary'].find(kind =>
    names.some(name => name === kind || name.endsWith('-' + kind + '-action')))
}

// The same class binding drives label contrast and the material on the host.
export function nativeActionMaterial(value: unknown): 'clear' | 'tinted' | undefined {
  const classes = new Set<string>()
  collectClasses(value, classes)
  const tone = classTone(classes)
  return tone === 'primary' ? 'tinted' : tone === 'secondary' ? 'clear' : undefined
}

// Native text nodes own their color. Keep the label in step with Vue's bound classes.
export function nativeActionLabelClasses(classValue: unknown, variant?: unknown, disabled?: unknown, explicitTone?: unknown): string[] {
  const classes = new Set<string>()
  collectClasses(classValue, classes)
  const tone = explicitTone === 'primary' || explicitTone === 'danger' ? explicitTone : classTone(classes)
  const label = tone || (classes.has('text-action') ? 'text' : variant === 'link' ? 'link' : '')
  return [
    ...(variant === 'link' && tone === 'danger' ? ['mobile-action__label--link'] : []),
    ...(label ? ['mobile-action__label--' + label] : []),
    ...(disabled ? ['mobile-action__label--disabled'] : []),
  ]
}
