# AI Tools Disclosure

In the spirit of the NASA Space Apps Challenge transparency guidelines, this documents the
AI assistance used while building this project.

## Tools used

- **Kiro (AI coding assistant)** — used to help plan the project (requirements, design, and
  task breakdown) and to scaffold and implement the TypeScript modules, configuration, and
  documentation.

## How it was used

- Generating the spec documents (requirements, design, implementation plan).
- Writing boilerplate and module code (config loader, data provider with fallback, CesiumJS
  globe setup, layer manager, POI system, survival-report logic, UI shell).
- Drafting these submission documents.

## Human oversight

- All design decisions (challenge choice, scope, CesiumJS, essentials-first strategy) were
  directed by the participant.
- Generated code was reviewed, type-checked, and verified with tests where applicable.

## Data

No AI model was used to generate or fabricate scientific data. All Mars locations in the
bundled datasets are real, well-known features; see `docs/data-sources.md`.
