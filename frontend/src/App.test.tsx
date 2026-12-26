import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from './App'
import { api, type Preferences } from './core/api'

afterEach(()=>{cleanup();vi.restoreAllMocks();location.hash=''})
it('loads module cards from registry and switches language via preferences',async()=>{
  location.hash='#dashboard'
  const base:Preferences={language:'de',reference:'en',appearance:'light',order:'sequential'}
  vi.spyOn(api,'settings').mockResolvedValue(base)
  vi.spyOn(api,'languages').mockResolvedValue({languages:[{code:'de',name:'German',nativeName:'Deutsch'},{code:'fr',name:'French',nativeName:'Français'}],references:['en']})
  vi.spyOn(api,'modules').mockResolvedValue([{id:'flashcards',name:'Vocabulary flashcards',description:'Practice',version:'0.1.0',icon:'cards',requiredContentTypes:['vocabulary'],route:'modules/flashcards',available:true}])
  vi.spyOn(api,'progress').mockResolvedValue({modules:[],recent:[]})
  vi.spyOn(api,'save').mockImplementation(async p=>p)
  render(<App/>)
  await screen.findByText('Vocabulary flashcards')
  fireEvent.change(screen.getByRole('combobox',{name:'Learning language'}),{target:{value:'fr'}})
  await waitFor(()=>expect(api.modules).toHaveBeenLastCalledWith({...base,language:'fr'}))
  await screen.findByText('Français / Learning')
})
