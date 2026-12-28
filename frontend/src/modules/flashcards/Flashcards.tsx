import { useEffect, useRef, useState } from 'react'
import { api, errorMessage, type Card } from '../../core/api'
import type { ModuleProps } from '../../core/module'

export function shuffled<T>(items:T[], random=Math.random):T[] {
  const copy=[...items]
  for(let i=copy.length-1;i>0;i--){ const j=Math.floor(random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]] }
  return copy
}
export function Flashcards({manifest,preferences,language,topicId,topicTitle,onProgress}:ModuleProps) {
  const [cards,setCards]=useState<Card[]|null>(null), [deck,setDeck]=useState<Card[]>([])
  const [order,setOrder]=useState(preferences.order), [session,setSession]=useState('')
  const [index,setIndex]=useState(0), [revealed,setRevealed]=useState(false), [missed,setMissed]=useState<Card[]>([])
  const [completed,setCompleted]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const lock=useRef(false), cardButton=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    let alive=true; setCards(null); setError('')
    api.content('vocabulary',preferences,topicId).then(data=>{if(alive)setCards(data)}).catch(e=>{if(alive)setError(errorMessage(e))})
    return ()=>{alive=false}
  },[preferences.language,preferences.reference,topicId,attempt])
  useEffect(()=>{ if(session && index<deck.length) cardButton.current?.focus() },[session,index,deck.length])
  async function perform(fn:()=>Promise<void>) {
    if(lock.current)return
    lock.current=true; setBusy(true); setError('')
    try{await fn()}catch(e){setError(errorMessage(e))}finally{lock.current=false;setBusy(false)}
  }
  function start(items:Card[]) {
    void perform(async()=>{
      const next=order==='shuffled'?shuffled(items):[...items]
      const result=await api.start(preferences,manifest.id,next.map(c=>c.id),topicId)
      setDeck(next);setSession(result.id);setIndex(0);setMissed([]);setRevealed(false);setCompleted(false)
    })
  }
  function finish(id:string) {
    return api.complete(id).then(()=>{setCompleted(true);onProgress()})
  }
  function answer(known:boolean) {
    if(!revealed || index>=deck.length)return
    void perform(async()=>{
      await api.answer(session,deck[index].id,known)
      if(!known)setMissed(old=>[...old,deck[index]])
      setIndex(index+1);setRevealed(false);onProgress()
      if(index+1===deck.length)await finish(session)
    })
  }
  const errorBox=error&&<p role="alert" className="error">{error}</p>
  return <section className="practice">
    <a className="back" href="#modules">← All modules</a>
    <div className="eyebrow">{language.name} / {topicTitle??'Vocabulary'}</div>
    <h1>Flashcards</h1>
    {errorBox}
    {cards===null ? (error?<button onClick={()=>setAttempt(n=>n+1)}>Retry loading</button>:<p role="status">Loading vocabulary…</p>) :
      cards.length===0?<div className="panel">No vocabulary is available for this language pair.</div>:
      !session?<div className="panel setup">
        <h2>Ready to practise?</h2><p>{cards.length} words · {language.name} to {preferences.reference.toUpperCase()}</p>
        <label>Card order<select value={order} onChange={e=>setOrder(e.target.value as typeof order)}><option value="sequential">In order</option><option value="shuffled">Shuffled</option></select></label>
        <button className="primary" disabled={busy} onClick={()=>start(cards)}>Start session →</button>
      </div>:index===deck.length ? <div className="panel summary">
        <div className="eyebrow">{completed?'Session complete':'Saving session'}</div>
        <div className="score">{deck.length-missed.length}<span> / {deck.length}</span></div><h2>Words marked known</h2><p>{missed.length} still learning</p>
        {completed?<div className="actions"><button className="primary" disabled={busy} onClick={()=>start(cards)}>Practice again</button>{missed.length>0&&<button disabled={busy} onClick={()=>start(missed)}>Retry missed ({missed.length})</button>}</div>:<button disabled={busy} onClick={()=>void perform(()=>finish(session))}>Finish session</button>}
      </div>:<>
        <div className="session-label"><span>Card {index+1} of {deck.length}</span><span>{index-missed.length} known · {missed.length} still learning</span></div>
        <progress value={index} max={deck.length} aria-label="Session progress"/>
        <button ref={cardButton} className="flashcard" onClick={()=>setRevealed(v=>!v)} disabled={busy} aria-label={revealed?'Show word':'Reveal translation'}>
          <span className="eyebrow">{revealed?preferences.reference.toUpperCase():language.nativeName}</span>
          <strong lang={revealed?preferences.reference:language.code}>{revealed?deck[index].translation:deck[index].prompt}</strong>
          {revealed&&deck[index].plural&&<span className="muted">Plural: <span lang={language.code}>{deck[index].plural}</span></span>}
          {revealed&&deck[index].example&&<span className="example"><span lang={language.code}>{deck[index].example}</span><span className="muted">{deck[index].exampleTranslation}</span></span>}
          <span className="muted">{revealed?'Show word ↻':'Reveal translation ↻'}</span>
        </button>
        <div className="actions"><button disabled={!revealed||busy} onClick={()=>answer(false)}>Still learning</button><button className="primary" disabled={!revealed||busy} onClick={()=>answer(true)}>I know this</button></div>
      </>}
  </section>
}

