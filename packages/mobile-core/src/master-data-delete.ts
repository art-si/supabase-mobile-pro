export type DeleteReference={name:string;summary:string;status:string;url?:string}
type Query=(path:string,body:Record<string,unknown>)=>Promise<unknown>
export type DeleteResource='menu'|'attachment'|'dictionary'|'dict_type'|'sys_param'|'sys_notification_rule'|'notes'|'ai_prompt_template'|`mdm_${string}`
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
export async function readDeleteReferences(request:Query,resource:DeleteResource,ids:string[],link:(table:string,id:string)=>string|undefined) {
  if(!ids.length||ids.some(id=>!uuid.test(id))||new Set(ids).size!==ids.length)throw Error('请重新选择记录')
  const governed=['menu','attachment','dictionary','dict_type'].includes(resource)
  let reader='get_governed_delete_dependency_details'
  let body:Record<string,unknown>={p_resource_ids:ids}
  if(resource==='attachment')reader='get_attachment_delete_dependency_details'
  else if(governed)body.p_resource_type=resource
  else {
    const admin=await request('/rest/v1/rpc/current_is_super',{})
    if(typeof admin!=='boolean')throw Error('无法核实租户权限')
    reader=admin?'get_platform_record_delete_dependency_details':'get_record_delete_dependency_details'
    body={p_table:resource,p_ids:ids,p_constraint:null}
  }
  const refs:DeleteReference[]=[]
  for(let page=0;page<100;page++){
    const result=await request('/rest/v1/rpc/'+reader+'?limit=200&offset='+refs.length,body)
    if(!Array.isArray(result))throw Error('引用检查结果不完整')
    if(!result.length)return refs
    for(const entry of result){
      if(!entry||typeof entry!=='object'||!ids.includes(entry.resource_id??entry.resourceId))throw Error('引用记录不匹配')
      const value=(k:string)=>String(entry[k]??entry[k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())]??'').trim()
      const key=value('targetId')||value('recordId'),source=value('sourceTable')||value('dependencyCode')
      refs.push({name:value('recordNo')||value('recordSummary')||source||'关联记录',
        summary:value('recordNo')?value('recordSummary'):key,status:value('recordStatus'),url:uuid.test(key)?link(source,key):undefined})
    }
  }
  throw Error('关联记录过多，请减少选择后重试')
}
