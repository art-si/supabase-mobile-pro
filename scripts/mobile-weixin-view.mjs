// Vue scopes a direct-child wildcard as "parent > *.data-v-xxx". The type
// wildcard is redundant before a class and wcsc rejects it. Only change
// these compiled selectors, never a multiplication or a declaration string.
export function normalizeScopedWxss(source, parse) {
  if (!source.includes('*.data-v-')) return source
  const root = parse(source, { from: undefined })
  root.walkRules(rule => {
    rule.selector = rule.selector.replace(/(^|[\s>,+~])\*(?=\.data-v-[\w-]+)/g, '$1')
  })
  return root.toString()
}

// A WeChat wx:if field is serialized by setData. A Pinia store contains
// cyclic references, even when Vue only needs the truthiness of the field.
export function verifyViewConditions(descriptor, id) {
  const setup = descriptor.scriptSetup?.content
  if (!setup || !descriptor.template?.ast) return
  const stores = new Set()
  for (const binding of setup.matchAll(/\b(?:const|let)\s+(\w+)\s*=\s*(?:computed\(\s*\(\)\s*=>\s*(?:[^;\n?]+\?\s*)?)?use\w*(?:Store|Theme)\(\s*\)\s*(?=[:);\r\n]|$)/g)) {
    stores.add(binding[1])
  }
  if (!stores.size) return
  function visit(node) {
    for (const prop of node.props || []) {
      if (prop.type !== 7 || !['if', 'else-if', 'show'].includes(prop.name)) continue
      const name = prop.exp?.content.trim()
      if (stores.has(name)) {
        throw Error(`${id}:${prop.loc.start.line} 微信视图不能直接绑定整个 ${name}。请用布尔值或所需的基本类型字段，避免 setData 循环引用。`)
      }
    }
    for (const child of node.children || []) visit(child)
  }
  visit(descriptor.template.ast)
}

export function prepareWeixinView(source, id, parse) {
  if (!/\.u?vue$/.test(id) || /[/\\](?:node_modules|uni_modules|_wot)[/\\]/.test(id)) return
  if (!source.includes('apply-shared') && !/use\w*(Store|Theme)\(/.test(source)) return
  const { descriptor } = parse(source, { filename: id })
  verifyViewConditions(descriptor, id)
  // An apply-shared parent receives global styles but its own WXSS cannot
  // style the button inside a nested virtual host. Only share selectors
  // already namespaced by the SFC compiler. Never export unscoped CSS.
  const { styles, scriptSetup, template } = descriptor
  if (!scriptSetup || !template?.content.includes('<MobileAction') || !styles.length ||
      !styles.every(s => s.scoped && !s.src && !/:global\(/.test(s.content)) ||
      !styles.some(s => /\.mobile-action\b|@include auth\.login\(/.test(s.content))) return
  const setup = scriptSetup.content
  const patched = setup.replace(/(styleIsolation:\s*)['"]apply-shared['"]/, "$1'shared'")
  if (patched !== setup) return source.slice(0, scriptSetup.loc.start.offset) + patched + source.slice(scriptSetup.loc.end.offset)
}
