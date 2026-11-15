# AI / Super Intelligence (SI) Tools Disclosure

Per the NASA Space Apps transparency rules, this documents the AI ("Super Intelligence")
assistance used while building this project. **Code and documentation in this repository were
produced with AI assistance.**

## Tools used

- **Kiro (AI coding assistant / LLM)** — used to plan the project (requirements, design, task
  breakdown) and to write and iterate the TypeScript modules, configuration, tests, and these
  documentation files.

## Where SI was used

- **Code** — the application source (config loader, data provider with timeout + fallback,
  CesiumJS Mars globe renderer, camera fly-to, POI/marker system, survival-report logic, UI
  shell) and the test suite were written with AI assistance.
- **Text** — the spec documents (requirements, design, tasks) and these submission docs
  (`summary.md`, `description.md`, `data-sources.md`, `demo-script.md`, this file) were drafted
  with AI assistance.
- **Images / audio** — none AI-generated. The UI marker icons are hand-authored SVG vector
  art; Mars imagery is NASA Mars Trek (public domain). No AI-generated images, video, or audio
  are included.

## No NASA branding in SI output

No AI-generated content uses, contains, or modifies NASA logos, flags, or mission identifiers.
Mars imagery comes directly from NASA Mars Trek and is credited in `docs/data-sources.md`.

## Human oversight

- All direction (challenge choice, scope, stack, UX, data decisions) was made by the
  participant.
- Generated code was reviewed, type-checked (`tsc`), and verified with 66 passing tests,
  including property-based tests for the core logic.

## Data

No AI model generated or fabricated scientific data. All Mars locations are real, well-known
features (see `docs/data-sources.md`). Fields without a real value are shown as
"data unavailable" rather than guessed.
