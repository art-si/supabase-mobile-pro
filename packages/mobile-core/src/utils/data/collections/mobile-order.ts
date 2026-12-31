import { UserFacingError } from '../../errors/user-facing-error.ts'
import { buildMobileTree, mobileTreeAncestors, type MobileTreeNode } from './mobile-tree.ts'

export type OrderItem = MobileTreeNode & {
  container?:boolean
  group?:string
  requiresParent?:boolean
  batchable?:boolean
}
export type OrderPosition = 'before'|'inside'|'after'
export type OrderUpdate = {id:string;parentId:string|null;sort:number}

export function indexOrder(source:readonly OrderItem[]) {
  const tree=buildMobileTree(source)
  if(tree.rows.length!==source.length || source.some(node=>node.parentId && !tree.byId.has(node.parentId))) {
    throw new UserFacingError('目录有缺失、重复或循环节点，请刷新后再操作')
  }
  return tree
}

/** Preserve subtrees and the original relative order of a multi-selection. */
export function moveOrder(source:readonly OrderItem[],ids:readonly string[],target:string,position:OrderPosition):OrderItem[] {
  const tree=indexOrder(source)
  const byId=new Map(source.map(row=>[row.id,row]))
  const chosen=new Set(ids)
  const dest=byId.get(target)
  const selected=tree.rows.filter(row=>chosen.has(row.id)).map(row=>byId.get(row.id)!)
  if(!dest || !selected.length || selected.length!==ids.length || chosen.size!==ids.length ||
    selected.some(row=>row.disabled || (chosen.size>1 && !row.batchable))) throw new UserFacingError('请选择可移动的节点')
  if(chosen.has(target) || mobileTreeAncestors(tree,target).some(id=>chosen.has(id)) ||
    selected.some(row=>mobileTreeAncestors(tree,row.id).some(id=>chosen.has(id)))) {
    throw new UserFacingError('不能移到自身或下级节点')
  }
  const parentId=position==='inside'?target:dest.parentId||null
  if(position==='inside' && !dest.container)throw new UserFacingError('此节点不能包含下级')
  if(selected.some(row=>row.group!==dest.group || (parentId && byId.get(parentId)?.group!==row.group))) {
    throw new UserFacingError('不能跨范围移动')
  }
  if(!parentId && selected.some(node=>node.requiresParent))throw new UserFacingError('此节点必须放在目录下')
  const rest=tree.rows.filter(row=>!chosen.has(row.id)).map(row=>byId.get(row.id)!)
  let at=rest.findIndex(row=>row.id===target)
  if(position==='after')at++
  if(position==='inside')at=rest.length
  rest.splice(at,0,...selected.map(node=>({...node,parentId})))
  const sorted=new Map(rest.map(row=>[row.id,row]))
  return indexOrder(rest).rows.map(row=>sorted.get(row.id)!)
}

export function orderUpdates(source:readonly OrderItem[]):OrderUpdate[]{
  const siblingCounts=new Map<string,number>()
  return indexOrder(source).rows.map(({id,parentId})=>{
    const sort=(siblingCounts.get(parentId)||0)+1
    siblingCounts.set(parentId,sort)
    return {id,parentId:parentId||null,sort}
  })
}

export function dragDestination(from:number,delta:number,rowHeight:number,items:readonly OrderItem[]) {
  if(!Number.isFinite(delta)||rowHeight<=0||Math.abs(delta)<7)return
  const offset=delta/rowHeight
  const index=from+Math.round(offset)
  const item=items[index]
  if(!item || index===from)return
  const zone=offset-Math.round(offset)
  const position:OrderPosition=item.container && Math.abs(zone)<0.24?'inside':
    (item.container ? zone<0 : offset<0)?'before':'after'
  return {target:item.id,position}
}
