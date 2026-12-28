import type { ComponentType } from 'react'
import type { Manifest, Preferences, Language } from './api'
export type ModuleProps = {manifest:Manifest; preferences:Preferences; language:Language; topicId?:string; topicTitle?:string; onProgress:()=>void}
// A module exports its ID and a component implementing the shared platform props.
export type LearningModule = {id:string; Component:ComponentType<ModuleProps>}
