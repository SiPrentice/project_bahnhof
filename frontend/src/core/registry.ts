import type { LearningModule } from './module'
// Vite discovers bundled module entry points; platform navigation has no module-specific imports.
const entries = import.meta.glob<{learningModule:LearningModule}>('../modules/*/index.ts', {eager:true})
export const registry = new Map<string,LearningModule>()
for(const {learningModule} of Object.values(entries)) {
  if(registry.has(learningModule.id))throw new Error('Duplicate module: '+learningModule.id)
  registry.set(learningModule.id,learningModule)
}
