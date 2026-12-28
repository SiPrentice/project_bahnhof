# Bahnhof MVP architecture

## Components

- **Frontend**: React/TypeScript, Vite, Tailwind CSS plus a small theme stylesheet. The central shell uses hash-based routes so direct navigation and refresh work without a server-side router.
- **Backend**: FastAPI application factory, standard-library SQLite, Pydantic request validation. `Catalog` loads read-only content and manifests from disk; `Store` owns SQL, transactions and schema versioning.
- **Content**: version-controlled JSON files. Modules are bundled rather than third-party executable plugins.
- **German topics**: `content/de/topics.json` defines topic IDs and learner-facing titles. Each topic has a same-ID vocabulary file such as `content/de/food-groceries.json`. Records include the German prompt, English translation, example and translation; nouns include plural forms when useful. German ships six everyday collections with 20 entries each. The original untagged German collection remains as a general deck.
- **Progress**: persisted session rows, planned item IDs, and one answer per session/item. Counts are calculated from these rows; "known" is a self-assessment, not a verified test score. Completed sessions require every planned item to have an answer. Partial session answers contribute to progress. Sessions are not resumed after leaving the practice view; a new practice session can be started instead.
- **Settings**: active language, reference language, appearance and default card ordering. English is the only shipped reference language.

The UI talks to the backend through `frontend/src/core/api.ts`. German topic cards link to topic-filtered practice; retries, sessions and progress retain the topic ID. French remains a general deck. Modules have no database access. Vite proxies `/api` to the local backend. Both services bind to loopback; there is no authentication, and the MVP must not be exposed on a network or hosted publicly as-is.

## Add a language

Create `content/<code>/language.json`:

```json
{"code":"it","name":"Italian","nativeName":"Italiano"}
```

Add `content/<code>/vocabulary.json`:

```json
[
  {"id":"it-station","language":"it","reference":"en","prompt":"la stazione","translation":"railway station"}
]
```

- Each item ID must be globally unique and stable across releases.
- The language code must match its language manifest. The reference code identifies the translation language.
- Other content types can use separate JSON arrays named for their type. Each item needs the same identity and language fields; its activity-specific fields are defined by its consuming module.
- For topics, add a `topics.json` array containing unique objects with `id`, `title`, `description`, `language` and `reference`. Add a same-ID JSON array file for each topic; each card must carry the topic ID. IDs are stable so routes and progress continue to refer to the same collection.
- Restart the backend after changes. The language appears in the selector automatically if its manifest is valid. Flashcards become available when matching vocabulary content exists.
- Retain IDs and existing content when learners have saved sessions. Removing old content may prevent importing backups that refer to it.

## Add a module

1. Add a manifest to `content/modules.json` with unique `id`, `name`, `description`, `version`, `icon`, `route` (e.g. `modules/grammar`), and `requiredContentTypes`. Optionally declare `supportedLanguageCodes`.
2. Add any new content collections to the language directories.
3. Implement a React component in `frontend/src/modules/<id>/`. It receives the platform's `ModuleProps`: preferences, manifest, active language, and a progress refresh callback.
4. Export a named `learningModule` from `index.ts` with the same manifest ID and its React component. Vite discovers these entry points automatically; no core navigation edits are needed.
5. Use the platform API for content and session results; call `onProgress()` after successful writes. The initial grading contract supports binary known/unknown responses. More advanced learning formats may require a versioned extension to the shared API.
6. Add tests and restart the backend/rebuild the frontend.

## REST API

| Method | Endpoint | Meaning |
| --- | --- | --- |
| GET | /api/languages | Available learning languages and reference codes |
| GET | /api/modules?language=de&reference=en | Registered manifests with availability |
| GET | /api/topics?language=de&reference=en | Topics and vocabulary counts for this language pair |
| GET | /api/content/vocabulary?language=de&reference=en&topic=food-groceries | Items in an optional topic-filtered collection |
| GET / PUT | /api/settings | Current preferences / replace preferences |
| POST | /api/sessions | Start with language, reference, module ID, ordered item IDs |
| POST | /api/sessions/{id}/answers | Record item_id and known boolean; identical repeats are idempotent |
| POST | /api/sessions/{id}/complete | Complete when all planned items are graded (idempotent) |
| GET | /api/progress?language=de&reference=en&topic=food-groceries | Aggregated module/topic counts and five recent completed sessions |
| GET / PUT | /api/backup | Export / replace learner data using versioned JSON |

Invalid or unknown language/module/item combinations are rejected. Conflict responses indicate an answer mismatch or incomplete session. The interactive OpenAPI explorer at `/docs` provides schemas and allows local API testing.

## Persistence

SQLite schema v2 is initialized on first launch. Existing v1 databases migrate by adding a nullable topic column to sessions, preserving earlier history. `sessions` and `answers` store exercise results; `settings` stores JSON values. A uniqueness constraint prevents duplicate answers; transactions prevent race conditions and partial backup restores. Future schema changes should add sequential migrations using `PRAGMA user_version`, not delete the database.

## Current scope

German and French vocabulary, single local learner, English reference language, sequential and shuffled card order, manual recall grading, retry missed, dashboard, settings, and backup. No advanced spaced repetition, audio, authentication, cloud sync, runtime plugin installation or interrupted-session resumption.

