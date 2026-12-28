# Bahnhof

**Bahnhof** is a language-learning app inspired by the German expression
**„Ich verstehe nur Bahnhof.“** — literally “I only understand the train station,”
and idiomatically “That is complete gibberish to me.”

The project aims to turn confusing, unfamiliar language into clear, memorable
learning moments.

## Why Bahnhof?

Language learners often encounter phrases that do not make sense until they
learn the words, idioms, context, and cultural meaning behind them. Bahnhof
helps turn those moments of confusion into understandable and reusable
knowledge.

## Project goal

Build an approachable learning experience for exploring:

- Everyday vocabulary
- Idioms and fixed expressions
- Contextual meanings
- Translation
- Pronunciation
- Short, memorable practice sessions

## Status

The local-first MVP includes a browser dashboard, reusable vocabulary flashcards
for German and French, and SQLite-backed learning sessions, settings and progress.
German has six everyday topics with 20 cards each. See the
[development specification](docs/DEVELOPMENT_SPEC.md).

## Getting started

**Prerequisites:** Python 3.11+ and Node.js 22+ with npm. Internet access is needed
for dependency installation only; the installed application works locally.

### Install Node.js on Windows

Node.js is separate from Python and includes npm, which is needed to install and
run the frontend. If `node` and `npm` are not recognized in PowerShell:

1. Download the **Windows Installer (.msi)** for the **LTS** release from
   [nodejs.org/en/download](https://nodejs.org/en/download).
2. Run the installer with the default options. Make sure the Node.js option to
   add it to `PATH` remains enabled.
3. Close and reopen PowerShell so it picks up the updated `PATH`, then verify:

   ```powershell
   node --version
   npm --version
   ```

If those commands still aren't recognized, restart Windows and check again.
You do not need to activate the Python virtual environment in the frontend
terminal.


From the repository root, set up the backend:

```bash
python -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows PowerShell instead: .venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:create_app --factory --host 127.0.0.1 --port 8000
```

In a second terminal, start the frontend:

```bash
cd frontend
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The backend OpenAPI documentation is available
at http://127.0.0.1:8000/docs. Both processes must remain running. Stop them
with Ctrl+C; restarting them retains your progress.

To run a production frontend build locally (with the backend still running):

```bash
cd frontend
npm run build
npm run preview
```

### Tests

From the repository root with the Python environment activated:

```bash
python -m pytest -q
cd frontend
npm test
npm run build
```

### Local data and architecture

The backend creates `data/bahnhof.sqlite3` automatically. The database is
ignored by Git; use Settings to export or restore a JSON backup. Restore
replaces local settings and learning results after validation. Set the
`BAHNHOF_DB` environment variable before starting the backend to choose a
different database file.

See [architecture and extension guide](docs/ARCHITECTURE.md) for adding
modules and languages, the content format and API contracts.

## Planned features

- Language and proficiency selection
- Vocabulary and phrase collections
- Idiom explanations with example sentences
- Quizzes and spaced repetition
- Progress tracking
- Text-to-speech and audio practice
- Localized explanations for multiple learner languages

Feature details may change as the project develops.

## Contributing

Contributions are welcome. Before submitting a change, please keep it focused,
document new behavior, and add or update tests when an implementation is
present.

## License

No license has been selected yet.

