export type Language = {code:string; name:string; nativeName:string}
export type Preferences = {language:string; reference:string; appearance:'light'|'dark'; order:'sequential'|'shuffled'}
export type Manifest = {id:string; name:string; description:string; version:string; icon:string; requiredContentTypes:string[]; route:string; available:boolean}
export type Card = {id:string; language:string; reference:string; prompt:string; translation:string}
export type Stats = {module:string; sessions:number; reviewed:number; known:number; unique_items:number}
export type Recent = {id:string; module:string; completed:string; reviewed:number; known:number}
export type Progress = {modules:Stats[]; recent:Recent[]}

async function request<T>(path:string, method='GET', data?:unknown):Promise<T> {
  const response = await fetch('/api'+path, {method, headers: data === undefined ? undefined : {'Content-Type':'application/json'}, body:data===undefined?undefined:JSON.stringify(data)})
  if (!response.ok) {
    const body = await response.json().catch(()=>null)
    throw new Error(typeof body?.detail==='string'?body.detail:'Request failed ('+response.status+').')
  }
  return response.json()
}
export const pair = (p:Preferences)=> new URLSearchParams({language:p.language,reference:p.reference}).toString()
export const api = {
  languages:()=>request<{languages:Language[]; references:string[]}>('/languages'),
  settings:()=>request<Preferences>('/settings'),
  save:(p:Preferences)=>request<Preferences>('/settings','PUT',p),
  modules:(p:Preferences)=>request<Manifest[]>('/modules?'+pair(p)),
  content:(kind:string,p:Preferences)=>request<Card[]>('/content/'+encodeURIComponent(kind)+'?'+pair(p)),
  progress:(p:Preferences)=>request<Progress>('/progress?'+pair(p)),
  start:(p:Preferences,module:string,items:string[])=>request<{id:string}>('/sessions','POST',{language:p.language,reference:p.reference,module,items}),
  answer:(id:string,item_id:string,known:boolean)=>request('/sessions/'+id+'/answers','POST',{item_id,known}),
  complete:(id:string)=>request('/sessions/'+id+'/complete','POST'),
  backup:()=>request<unknown>('/backup'),
  restore:(data:unknown)=>request('/backup','PUT',data),
}
export const errorMessage = (e:unknown)=>e instanceof Error?e.message:'Something went wrong.'
