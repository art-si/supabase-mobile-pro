import { searchTerms } from '../../forms/search-terms.ts'
import type { MobileStatusTone } from '../../../stores/appearance/theme'

export type MobileTreeNode = {
  id: string
  parentId?: string | null
  label: string
  description?: string
  keywords?: string
  accessibleLabel?: string
  icon?: string
  badge?: string
  badgeTone?: MobileStatusTone
  disabled?: boolean
}

type Branch = MobileTreeNode & { depth: number; parentId: string; branch: boolean }
export type MobileTreeModel = { rows: readonly Branch[]; byId: ReadonlyMap<string, Branch> }

/** Build in source sibling order. Unreachable cycles are not selectable. */
export function buildMobileTree(nodes: readonly MobileTreeNode[]): MobileTreeModel {
  const supplied = new Map<string, MobileTreeNode>()
  for (const node of nodes) if (node.id && !supplied.has(node.id)) supplied.set(node.id, node)
  const children = new Map<string, MobileTreeNode[]>()
  for (const node of supplied.values()) {
    if (node.parentId === node.id) continue
    const parent = node.parentId && supplied.has(node.parentId) ? node.parentId : ''
    const list = children.get(parent)
    if (list) list.push(node)
    else children.set(parent, [node])
  }
  const stack = (children.get('') ?? []).slice().reverse().map(node=>({node,depth:0,parentId:''}))
  const rows: Branch[] = []
  const byId = new Map<string, Branch>()
  while (stack.length) {
    const item = stack.pop()!
    if (byId.has(item.node.id)) continue
    const branches = children.get(item.node.id) ?? []
    const row = { ...item.node, parentId:item.parentId, depth:item.depth, branch:branches.length>0 }
    rows.push(row)
    byId.set(row.id,row)
    for(let i=branches.length-1;i>=0;i--) stack.push({node:branches[i],depth:row.depth+1,parentId:row.id})
  }
  return { rows, byId }
}

export function mobileTreeAncestors(tree: MobileTreeModel, id: string) {
  const parents: string[] = []
  let parent = tree.byId.get(id)?.parentId
  while (parent) {
    parents.push(parent)
    parent = tree.byId.get(parent)?.parentId
  }
  return parents
}

export function filterMobileTree(tree: MobileTreeModel, expanded: ReadonlySet<string>, query = '') {
  const matchesSearch = searchTerms(query)
  if (matchesSearch) {
    const visible = new Set<string>(), matches = new Set<string>()
    for (let i=tree.rows.length-1;i>=0;i--) {
      const row = tree.rows[i]
      if (matchesSearch(row.label, row.description, row.keywords)) {
        matches.add(row.id)
        visible.add(row.id)
      }
      if (row.parentId && visible.has(row.id)) visible.add(row.parentId)
    }
    return tree.rows.filter(row=>visible.has(row.id)).map(row=>({...row,match:matches.has(row.id)}))
  }
  const visible = new Set<string>()
  return tree.rows.filter(row=>{
    if (row.parentId && (!visible.has(row.parentId) || !expanded.has(row.parentId))) return false
    visible.add(row.id)
    return true
  }).map(row=>({...row,match:false}))
}
