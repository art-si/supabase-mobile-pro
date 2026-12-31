// Match the ordering in GlassSearch. Keep typed text intact for v-model,
// especially while the IME is still composing a word.
export type GlassSearchItem = { id:string; label:string; description?:string; keywords?:readonly string[] }

function fold(text:string) {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g,'i').toLowerCase()
}

export function searchScore(item:GlassSearchItem, query:string, matchDescriptions = true) {
  const word = fold(query.trim())
  if (!word) return 0
  const label = fold(item.label)
  if (label.startsWith(word)) return 5
  if (label.split(/[\s\-_./]+/).some(part=>part.startsWith(word))) return 4
  if (label.includes(word)) return 3
  if (item.keywords?.some(value=>fold(value).includes(word))) return 2
  return matchDescriptions && item.description && fold(item.description).includes(word) ? 1 : 0
}

export function searchCompletion(value:string, label:string) {
  if (!value || value.length >= 32 || label.length <= value.length) return ''
  return fold(label.slice(0,value.length)) === fold(value) ? label.slice(value.length) : ''
}

// A 48px layer button and its 8px gap must leave 120px for the text field.
export function searchScopeCount(width:number, layers:number) {
  const count = Math.min(4,layers,Math.floor((width - 120) / 56))
  return count >= 2 ? count : 0
}

// A rendered list belongs to the input/scope that produced it. After an
// explicit clear, discard deliveries while there is no new input or scope.
export type ClearedSearchList<T> = { previous: T }
export function advanceClearedSearchList<T>(
  state: ClearedSearchList<T> | undefined, list: T, hasInputOrScope: boolean,
): ClearedSearchList<T> | undefined {
  if (!state || state.previous === list) return state
  return hasInputOrScope ? undefined : { previous: list }
}

export interface SearchLayerSource {
  id:string
  items?:readonly GlassSearchItem[]
  search?:(query:string,signal:AbortSignal)=>Promise<readonly GlassSearchItem[]>
}

// An older request may finish even after cancellation. Never publish it
// into a later query or into a page which has already been dismissed.
export function requestLayers(layers:readonly SearchLayerSource[], query:string, chosen:string,
  accept:(id:string,items:readonly GlassSearchItem[])=>void, pending:(n:number)=>void) {
  const requested = layers.filter(item=>item.search && (!chosen || item.id===chosen))
  let left = requested.length
  pending(left)
  if (!left) return
  const controller = new AbortController()
  const {signal} = controller
  for (const item of requested) {
    Promise.resolve().then(()=>signal.aborted ? [] : item.search!(query,signal))
      .then(rows=>{if (!signal.aborted) accept(item.id,rows)},()=>{})
      .finally(()=>{if (!signal.aborted) pending(--left)})
  }
  return ()=>controller.abort()
}

export function layerMatches(layer:SearchLayerSource, remote:readonly GlassSearchItem[]|undefined, query:string, matchDescriptions = true) {
  const seen = new Set<string>()
  const own = layer.items ?? []
  return [...own,...(remote??[])].flatMap((item,index)=>{
    const score = Math.max(index>=own.length || !query.trim() ? 1 : 0,searchScore(item,query,matchDescriptions))
    if (!score || seen.has(item.id)) return []
    seen.add(item.id)
    return [{...item,score}]
  })
}

export function searchRows<T extends SearchLayerSource & {label:string; glyph?:string}>(
  layers:readonly T[], remote:Record<string,readonly GlassSearchItem[]>, query:string, chosen:string, matchDescriptions = true,
) {
  // GlassSearch activates on raw input. Only scoring trims the search term.
  if (query === '' && !chosen) return []
  return layers.flatMap(group => {
    if (chosen && group.id !== chosen) return []
    return layerMatches(group,remote[group.id],query,matchDescriptions).map(item => ({
      ...item, id:JSON.stringify([group.id,item.id]), itemId:item.id, layer:group.id,
      prefix:chosen ? '' : group.label, glyph:group.glyph as T['glyph'],
    }))
  }).sort((a,b)=>b.score-a.score)
}
