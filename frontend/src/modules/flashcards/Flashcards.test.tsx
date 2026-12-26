import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { api, type Card } from '../../core/api'
import { Flashcards, shuffled } from './Flashcards'
import type { ModuleProps } from '../../core/module'

const props:ModuleProps={
  manifest:{id:'flashcards',name:'Vocabulary flashcards',description:'Practice',version:'0.1.0',icon:'cards',requiredContentTypes:['vocabulary'],route:'modules/flashcards',available:true},
  preferences:{language:'de',reference:'en',appearance:'light',order:'sequential'},
  language:{code:'de',name:'German',nativeName:'Deutsch'},onProgress:vi.fn()
}
const cards:Card[]=[{id:'de-station',language:'de',reference:'en',prompt:'der Bahnhof',translation:'railway station'},{id:'de-train',language:'de',reference:'en',prompt:'der Zug',translation:'train'}]
beforeEach(()=>{
  vi.spyOn(api,'content').mockResolvedValue(cards)
  vi.spyOn(api,'start').mockResolvedValue({id:'session'})
  vi.spyOn(api,'answer').mockResolvedValue({ok:true})
  vi.spyOn(api,'complete').mockResolvedValue({ok:true})
})
afterEach(()=>{cleanup();vi.restoreAllMocks()})
describe('Flashcards',()=>{
  it('reveals and grades cards, saves session, and retries missed cards',async()=>{
    render(<Flashcards {...props}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Start session →'}))
    await screen.findByText('der Bahnhof')
    const known=screen.getByRole('button',{name:'I know this'}) as HTMLButtonElement
    expect(known.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button',{name:'Reveal translation'}))
    screen.getByText('railway station')
    fireEvent.click(known)
    await screen.findByText('der Zug')
    fireEvent.click(screen.getByRole('button',{name:'Reveal translation'}))
    fireEvent.click(screen.getByRole('button',{name:'Still learning'}))
    await screen.findByText('Session complete')
    expect(api.answer).toHaveBeenCalledWith('session','de-train',false)
    expect(api.complete).toHaveBeenCalledWith('session')
    fireEvent.click(screen.getByRole('button',{name:'Retry missed (1)'}))
    await screen.findByText('der Zug')
    expect(api.start).toHaveBeenLastCalledWith(props.preferences,'flashcards',['de-train'])
  })
  it('retains card after failed save and permits retry',async()=>{
    vi.mocked(api.answer).mockRejectedValueOnce(new Error('Offline'))
    render(<Flashcards {...props}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Start session →'}))
    fireEvent.click(await screen.findByRole('button',{name:'Reveal translation'}))
    fireEvent.click(screen.getByRole('button',{name:'I know this'}))
    await screen.findByRole('alert')
    expect(screen.getByText('railway station')).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:'I know this'}))
    await screen.findByText('der Zug')
  })
  it('handles empty content without starting a session',async()=>{
    vi.mocked(api.content).mockResolvedValue([])
    render(<Flashcards {...props}/>)
    await screen.findByText('No vocabulary is available for this language pair.')
    expect(api.start).not.toHaveBeenCalled()
  })
  it('shuffles without modifying source order',()=>{
    expect(shuffled([1,2,3],()=>0)).toEqual([2,3,1])
    expect(cards[0].id).toBe('de-station')
  })
})
