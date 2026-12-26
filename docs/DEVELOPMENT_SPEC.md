# Project Bahnhof — Development Specification

**Status:** Initial architecture and MVP specification  
**Repository:** `SiPrentice/project_bahnhof`  
**Initial delivery:** Local-first browser application with one reusable flashcard module.

## 1. Objective

Build **Project Bahnhof**, a modular language-learning platform. The central platform hosts independent learning modules, while language-specific content is supplied separately. Every compatible module should work with every available learning language without needing language-specific module code.

The initial product runs locally in a web browser; its architecture should allow future deployment on the web.

## 2. Design principles

1. **Platform owns infrastructure:** application shell, routing, language selection, module registration, persistence, preferences and learning progress.
2. **Modules own learning mechanics:** e.g. a single vocabulary-flashcard implementation.
3. **Content owns language data:** vocabulary, translations, examples and optional linguistic metadata.
4. Modules interact with platform services through documented interfaces, **not directly with SQLite**.
5. New languages can be added via content and metadata; new modules can be registered without manually editing navigation routes.
6. The core experience works offline after installation and local startup.
7. Keep the first version simple, typed, tested and extensible.

## 3. Suggested technology stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend/API | Python, FastAPI, REST |
| Persistence | SQLite |
| Frontend tests | Vitest + React Testing Library |
| Backend tests | Pytest |
| Version control | Git |

No third-party cloud accounts or API keys should be required. The frontend and backend are independent local processes for development.

## 4. Core platform capabilities

### Language management

- Register supported learning languages (initially German `de` and French `fr`).
- Configure a reference language (initially English `en`).
- Select an active learning language.
- Make module availability dependent on compatible content being present.
- Keep progress separate per learning language, module and content item.

### Module registry

Define a typed manifest for each module:

```ts
interface LearningModuleManifest {
  id: string;
  name: string;
  description: string;
  version: string;
  icon: string;
  requiredContentTypes: string[];
  supportedLanguageCodes?: string[]; // omit for language-agnostic modules
  route: string;
}
```

Expose a platform-level module registry that supplies navigation and module cards. Route registrations may be derived from the registry; avoid embedding module-specific decisions in the application shell. For the MVP, modules can be bundled with the app and statically registered; downloadable plugins and runtime code loading are out of scope.

### Platform services

Provide interfaces for:

- Querying language and learning content
- Loading/saving module settings
- Starting/ending learning sessions
- Recording per-item progress and results
- Reading aggregate statistics
- Exporting and importing local user data

Specify stable IDs and data contracts shared between UI and API.

## 5. User interface

Use a clean, responsive browser interface inspired by Swiss railway information design: legible typography, consistent navigation, neutral backgrounds and a restrained red accent.

**Application shell:** branding, collapsible navigation sidebar, active language picker, main content region and settings access.

**Main views:**

| Page | Requirements |
|---|---|
| Dashboard | Active language, available learning modules, recent activity and progress summary |
| Languages | View and select available languages; display content availability |
| Modules | Cards from the module registry, with descriptions and launch actions |
| Progress | Per-language and per-module session metrics |
| Settings | Reference language, UI preferences and local data controls |

Handle loading, errors, missing content and empty module lists explicitly. Preserve keyboard accessibility and responsive layouts.

## 6. MVP module: Vocabulary Flashcards

Build one reusable module with no hardcoded German/French branching.

**User flow:**

1. Select a learning language.
2. Launch **Flashcards** from the module list.
3. Load flashcards for the active learning/reference-language pair.
4. Show the target-language word or expression.
5. Reveal the reference-language translation on click or keyboard activation.
6. Mark the card **Known** or **Still learning**.
7. Show card number, session progress and known/unknown counts.
8. At completion, show a summary; offer **Practice again** and **Retry missed**.
9. Allow sequential or shuffled sessions.

Persist the results locally through platform APIs. Distinguish a learning session's results from cumulative item progress; avoid counting an unrevealed card as a correct answer.

### Initial language content

Use English as the reference language. Provide at least 10 flashcards each for German and French, including these examples:

| German | English | French |
|---|---|---|
| der Bahnhof | railway station | la gare |
| der Zug | train | le train |
| das Haus | house | la maison |
| das Wasser | water | l’eau |
| lernen | to learn | apprendre |

Model each vocabulary entry with a stable identifier, learning language code, reference language code, prompt, translation and optional metadata (e.g. part of speech, article, example or pronunciation).

A language switch must load a different dataset into the **same** Flashcards component.

## 7. Suggested repository structure

```text
project_bahnhof/
├── frontend/
│   └── src/
│       ├── core/
│       ├── components/
│       ├── layouts/
│       ├── pages/
│       ├── modules/
│       │   └── flashcards/
│       ├── services/
│       ├── types/
│       └── styles/
├── backend/
│   ├── api/
│   ├── core/
│   ├── models/
│   ├── repositories/
│   └── services/
├── content/
│   ├── de/
│   └── fr/
├── data/
├── tests/
├── docs/
│   └── DEVELOPMENT_SPEC.md
└── README.md
```

This is a target structure, not a requirement to create empty directories ahead of implementation.

## 8. Data model and API

SQLite should support:

- Language definitions
- Module registration/configuration (if persisted)
- Vocabulary/content records
- User preferences
- Learning sessions and session answers
- Per-language/module/item progress

Implement database initialization and versioned schema migrations. Use a repository/service layer between modules and the database. Make session writes consistent, validate language codes and stable IDs, and keep user data separable from shipped seed content.

Possible REST endpoints (refine during implementation):

- `GET /api/languages`
- `GET /api/modules?language=de`
- `GET /api/content/vocabulary?language=de&reference=en`
- `POST /api/sessions`
- `POST /api/sessions/{id}/answers`
- `POST /api/sessions/{id}/complete`
- `GET /api/progress?language=de`
- `GET /api/settings`, `PUT /api/settings`

For local development, bind the backend to localhost, configure explicit CORS origins for Vite, and do not expose the API publicly by default.

## 9. Out of scope for the MVP

User authentication, cloud sync, subscriptions, multiplayer, AI features, a third-party module marketplace and advanced spaced-repetition scheduling.

Later modules might cover grammar, verb conjugation, sentence building, dictation, reading, conversation, spaced repetition and assessment.

## 10. Acceptance criteria

- [ ] Frontend and backend start locally with documented commands.
- [ ] Dashboard, Languages, Modules, Progress and Settings routes render.
- [ ] German and French can be selected.
- [ ] One flashcard implementation operates with both datasets.
- [ ] At least 10 seed flashcards per learning language are provided.
- [ ] Reveal/known/unknown/retry-missed/summary flows work.
- [ ] Results and preferences survive an application restart.
- [ ] Progress remains isolated by language and module.
- [ ] New language content works without modifying Flashcards.
- [ ] A new registered module appears through the registry without manually editing navigation.
- [ ] Empty-content and API-error states are handled.
- [ ] Tests cover core services, API operations and key flashcard interactions.
- [ ] README documents prerequisites, setup, startup, test commands, module registration, language content and data format.

## 11. Implementation sequence

1. Initialize frontend, backend, formatting and test setup.
2. Build the responsive app shell and shared UI primitives.
3. Define module manifests, module registry and shared types.
4. Implement content loading and seed German/French vocabulary.
5. Build the flashcard session UI and evaluation flow.
6. Add SQLite persistence, migrations and API services.
7. Implement dashboard/progress/settings using persisted data.
8. Add automated tests and documentation; verify local restart and language/module extensibility.

**Architectural rule:** *Languages provide content; modules provide learning mechanics; the platform provides infrastructure.*
