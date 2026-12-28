import { useEffect, useState } from 'react'
import { api, errorMessage, type Preferences, type Language, type Manifest, type Progress, type Topic } from './core/api'
import { registry } from './core/registry'

const pages=[['dashboard','Dashboard','⌂'],['languages','Languages','◎'],['modules','Modules','▦'],['progress','Progress','↗'],['settings','Settings','⚙']]
function getRoute(){return location.hash.slice(1)||'dashboard'}
const referenceName=(code:string)=>({en:'English'}[code]||code.toUpperCase())

export function App(){
  const [route,setRoute]=useState(getRoute), [collapsed,setCollapsed]=useState(false)
  const [preferences,setPreferences]=useState<Preferences|null>(null), [catalog,setCatalog]=useState<{languages:Language[];references:string[]}|null>(null)
  const [data,setData]=useState<{modules:Manifest[];progress:Progress;topics:Topic[]}|null>(null)
  const [error,setError]=useState(''), [dataError,setDataError]=useState(''), [notice,setNotice]=useState('')
  const [refresh,setRefresh]=useState(0), [initial,setInitial]=useState(0), [busy,setBusy]=useState(false)
  const topicId=route.startsWith('modules/flashcards/')?route.split('/')[2]:undefined
  useEffect(()=>{const handler=()=>{setRoute(getRoute());setNotice('')};window.addEventListener('hashchange',handler);return()=>window.removeEventListener('hashchange',handler)},[])
  useEffect(()=>{let active=true;setError('');Promise.all([api.languages(),api.settings()]).then(([c,p])=>{if(active){setCatalog(c);setPreferences(p)}}).catch(e=>{if(active)setError(errorMessage(e))});return()=>{active=false}},[initial])
  useEffect(()=>{
    if(!preferences)return
    let active=true;setDataError('')
    Promise.all([api.modules(preferences),api.progress(preferences,topicId),preferences.language==='de'?api.topics(preferences):Promise.resolve([])]).then(([modules,progress,topics])=>{if(active)setData({modules,progress,topics})}).catch(e=>{if(active)setDataError(errorMessage(e))})
    return()=>{active=false}
  },[preferences,refresh,topicId])
  async function save(p:Preferences){
    setBusy(true);setError('')
    try{const updated=await api.save(p);if(updated.language!==preferences?.language||updated.reference!==preferences?.reference)setData(null);if(updated.language!==preferences?.language&&topicId){location.hash='#dashboard';setRoute('dashboard')}setPreferences(updated)}catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }
  async function exportData(){
    setBusy(true);setError('')
    try{const value=await api.backup();const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='bahnhof-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Backup exported.')}catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }
  async function importData(file:File){
    if(!confirm('Replace local learning progress and settings with this backup? Export a backup first if needed.'))return
    setBusy(true);setError('')
    try{await api.restore(JSON.parse(await file.text()));setData(null);setPreferences(await api.settings());setRefresh(n=>n+1);setNotice('Backup restored.')}catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }
  if(!preferences||!catalog)return <main className="loading"><h1>Bahnhof</h1>{error?<><p role="alert">{error} Check that the local backend is running.</p><button onClick={()=>setInitial(n=>n+1)}>Retry</button></>:<p role="status">Connecting to your learning station…</p>}</main>
  const language=catalog.languages.find(l=>l.code===preferences.language)
  if(!language)return <main><h1>Language unavailable</h1><p>Choose another language to continue.</p>{catalog.languages.map(l=><button disabled={busy} onClick={()=>void save({...preferences,language:l.code})} key={l.code}>{l.name}</button>)}</main>
  const active=data?.modules.find(m=>route===m.route||route.startsWith(m.route+'/'))
  const Component=active&&registry.get(active.id)?.Component
  const total=(key:'reviewed'|'known'|'sessions')=>data?.progress.modules.reduce((n,m)=>n+m[key],0)??0
  const name=(id:string)=>data?.modules.find(m=>m.id===id)?.name??id
  const cards=<div className="module-grid">{data?.modules.flatMap(m=>m.id==='flashcards'&&language.code==='de'&&data.topics.length?data.topics.map(t=><article className="panel module topic-card" key={t.id}><div className="module-icon" aria-hidden="true">▤</div><div className="eyebrow">{t.count} words</div><h2>{t.title}</h2><p>{t.description}</p><a className="primary button" href={'#'+m.route+'/'+t.id}>Study topic →</a></article>):[<article className="panel module" key={m.id}><div className="module-icon" aria-hidden="true">▤</div><h2>{m.name}</h2><p>{m.description}</p>{m.available&&registry.has(m.id)?<a className="primary button" href={'#'+m.route}>Start practice →</a>:<span className="muted">Unavailable for this language</span>}</article>])}</div>
  const topicName=(id:string|null|undefined)=>id?data?.topics.find(t=>t.id===id)?.title??id:null
  const recent=<div className="panel">{data?.progress.recent.length?data.progress.recent.map(s=><div className="recent" key={s.id}><div><b>{topicName(s.topic)??name(s.module)}</b><div className="muted">{new Date(s.completed).toLocaleDateString()}</div></div><span>{s.known}/{s.reviewed} known</span></div>):<p>No completed sessions yet.</p>}</div>
  return <div className={'app '+(preferences.appearance==='dark'?'dark ':'')+(collapsed?'collapsed':'')}>
    <header><a href="#dashboard" className="brand"><span className="logo">B</span><span>BAHNHOF</span></a><button className="menu" aria-label="Toggle navigation" aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>☰</button><div className="top-spacer"/><label className="language-select"><span>Learning</span><select aria-label="Learning language" disabled={busy} value={preferences.language} onChange={e=>void save({...preferences,language:e.target.value})}>{catalog.languages.map(l=><option value={l.code} key={l.code}>{l.name}</option>)}</select></label></header>
    <aside><nav aria-label="Main navigation">{pages.map(([id,label,icon])=><a key={id} href={'#'+id} title={label} aria-current={(route===id||id==='modules'&&route.startsWith('modules/'))?'page':undefined}><span aria-hidden="true">{icon}</span><span>{label}</span></a>)}</nav><div className="local"><i/> Local workspace</div></aside>
    <main>
      {error&&<p className="error" role="alert">{error}</p>}
      {notice&&<p role="status" className="notice">{notice}</p>}
      {dataError&&<p className="error" role="alert">{dataError} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}
      {route==='languages'?<><div className="eyebrow">Your languages</div><h1>Choose a language</h1><p className="intro">Switch between courses without losing your progress.</p><div className="module-grid">{catalog.languages.map(l=><article className="panel language-card" key={l.code}><div className="language-code">{l.code.toUpperCase()}</div><h2>{l.name}</h2><p>{l.nativeName}</p><button className={l.code===language.code?'selected':'primary'} disabled={busy||l.code===language.code} onClick={()=>void save({...preferences,language:l.code})}>{l.code===language.code?'Selected':'Select language'}</button></article>)}</div></>:
      route==='settings'?<><h1>Settings</h1><p className="intro">Personalise your local learning workspace.</p><section className="panel settings"><h2>Learning preferences</h2><label>Reference language<select disabled={busy} value={preferences.reference} onChange={e=>void save({...preferences,reference:e.target.value})}>{catalog.references.map(r=><option key={r} value={r}>{referenceName(r)}</option>)}</select></label><label>Appearance<select disabled={busy} value={preferences.appearance} onChange={e=>void save({...preferences,appearance:e.target.value as Preferences['appearance']})}><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Default card order<select disabled={busy} value={preferences.order} onChange={e=>void save({...preferences,order:e.target.value as Preferences['order']})}><option value="sequential">In order</option><option value="shuffled">Shuffled</option></select></label></section><section className="panel settings"><h2>Local data</h2><p>Progress is stored on this computer. Export a backup before moving or restoring data.</p><button disabled={busy} onClick={()=>void exportData()}>Export backup</button><label>Restore backup (replaces current data)<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void importData(file)}}/></label></section></>:
      !data?<p role="status">{dataError?'Unable to load learning data.':'Loading learning data…'}</p>:
      route==='dashboard'||route==='modules'?<><div className="eyebrow">{language.nativeName} / Learning</div><h1>{route==='dashboard'?'Your learning station':'Learning modules'}</h1><p className="intro">{route==='dashboard'?'Build confidence, one word at a time.':'Choose an activity to practise '+language.name+'.'}</p>{route==='dashboard'&&<><div className="stats">{[['Cards reviewed',total('reviewed')],['Words marked known',total('known')],['Sessions completed',total('sessions')]].map(([label,value])=><div className="panel stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><h2 className="section-title">Continue learning</h2></>}{data.modules.length?cards:<p>No modules registered.</p>}{route==='dashboard'&&<><h2 className="section-title">Recent activity</h2>{recent}</>}</>:
      route==='progress'?<><div className="eyebrow">{language.name} / Learning</div><h1>Your progress</h1><p className="intro">Results for your selected language and reference language.</p><div className="stats">{[['Reviewed',total('reviewed')],['Known',total('known')],['Completed sessions',total('sessions')]].map(([label,value])=><div className="panel stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><h2 className="section-title">By topic</h2>{data.progress.modules.length?data.progress.modules.map(m=><article className="panel" key={m.module+':'+(m.topic??'')}><h2>{topicName(m.topic)??name(m.module)}</h2><p>{m.known} of {m.reviewed} answers marked known · {m.unique_items} distinct items</p><progress aria-label="Known answer ratio" value={m.known} max={m.reviewed||1}/></article>):<div className="panel">No practice recorded yet.</div>}<h2 className="section-title">Recent sessions</h2>{recent}</>:
      active&&Component&&active.available?<><Component key={active.id+':'+preferences.language+':'+preferences.reference+':'+(topicId??'')} manifest={active} preferences={preferences} language={language} topicId={topicId} topicTitle={data.topics.find(t=>t.id===topicId)?.title} onProgress={()=>setRefresh(n=>n+1)}/>{topicId&&data.topics.find(t=>t.id===topicId)&&<a href="#modules" className="back">← All German topics</a>}</>:<><h1>Module unavailable</h1><p>Choose an available learning module.</p><a href="#modules" className="button primary">All modules</a></>}
    </main>
  </div>
}

