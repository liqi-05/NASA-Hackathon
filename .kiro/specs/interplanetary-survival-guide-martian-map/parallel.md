# Parallel Execution Plan — Interplanetary Survival Guide: Martian Map

Derived from the Task Dependency Graph in `tasks.md`. Tasks are grouped into **waves**:
every task in a wave can run at the same time, and a wave only starts once all earlier
waves finish. Tasks that touch the same file are kept in separate waves so parallel work
never collides.

> Solo note: you don't literally run these simultaneously, but each wave is a safe batch —
> anything inside a wave can be done in any order (or handed to parallel AI task runs)
> without waiting on a sibling.

## Legend

- `*` = optional task (tests + additive Hazards/Resources/Climate layers). The required
  set alone ships a complete, demoable Essentials product plus submission docs.
- "Touches" lists the primary files/modules so you can see why the batch is collision-free.

## Waves

### Wave 0 — Foundation (blocks everything)
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 1.1 | Initialize Vite + TypeScript project with CesiumJS | `package.json`, `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `index.html`, folder skeleton | |

Run alone. Nothing else can start until the project scaffold exists.

### Wave 1 — Shared types & static assets
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 1.2 | Define shared TypeScript types and geodesy helpers | `src/types.ts`, `src/geo/geodesy.ts` | |
| 1.4 | Create `.env.example` and bundled sample datasets | `.env.example`, `src/data/samples/*.geojson`, `src/data/pois.json`, `.gitignore`, `README.md` | |

Independent: one defines types/math, the other writes config + data files.

### Wave 2 — Pure module cores
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 1.3 | Property test for great-circle distance helper | `src/geo/*.test.ts` | * |
| 2.1 | Implement pure `loadConfig(env)` → `AppConfig` | `src/config/` | |
| 3.1 | Implement pure `resolveSource` + imagery/terrain resolvers | `src/data/` (selection) | |

All consume the shared types from Wave 1; each writes to a separate module.

### Wave 3 — Config/data tests, async fetch, globe init
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 2.2 | Property test: configured values originate from env | `src/config/*.test.ts` | * |
| 2.3 | Property test: startup tolerates absent ion token | `src/config/*.test.ts` | * |
| 2.4 | Example tests: config warnings + `.env.example` coverage | `src/config/*.test.ts` | * |
| 3.2 | Property test: source resolution fallback | `src/data/*.test.ts` | * |
| 3.3 | Async `getLayerData` with bounded-timeout fetch + fallback | `src/data/` (async) | |
| 4.1 | Mars globe init with imagery + terrain + fallbacks | `src/globe/` | |

Config tests (2.2-2.4) all touch config test files — run them as one batch or sequence
within this wave if you want to avoid editing the same test file concurrently.

### Wave 4 — Component logic layer
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 3.4 | Property test: unavailable-remote fallback resolution | `src/data/*.test.ts` | * |
| 4.2 | Implement `sampleElevation`, `flyTo`, `onSurfaceClick` | `src/globe/` | |
| 6.1 | Layer_Manager registry + pure visibility state | `src/layers/` | |
| 7.1 | POI_System markers, popups, selection | `src/poi/` | |
| 8.1 | nearest-water-ice + hazard-rating derivation | `src/report/` (pure) | |

Five separate modules — the widest parallel wave in the plan.

### Wave 5 — Tests, UI shell, report assembly
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 4.3 | Integration/smoke tests: globe init + camera focus | `src/globe/*.test.ts` | * |
| 6.2 | Property test: essentials default visibility | `src/layers/*.test.ts` | * |
| 6.3 | Property test: visibility reflects last toggle | `src/layers/*.test.ts` | * |
| 6.4 | UI shell: layer toggles + side-panel container | `src/ui/`, `index.html` | |
| 7.2 | Property test: POI-to-marker bijection | `src/poi/*.test.ts` | * |
| 7.3 | Property test: popup content | `src/poi/*.test.ts` | * |
| 7.4 | Property test: single-open popup invariant | `src/poi/*.test.ts` | * |
| 8.2 | Property test: nearest water-ice | `src/report/*.test.ts` | * |
| 8.3 | Property test: hazard rating validity + monotonicity | `src/report/*.test.ts` | * |
| 8.4 | Implement pure `buildReport(input)` → view | `src/report/` | |

Tests sit next to the implementations they check. Where several tests share one test file
(e.g. 6.2/6.3, 7.2-7.4, 8.2/8.3), treat that sub-group as sequential.

### Wave 6 — Wiring + additive layers
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 6.5 | Example test: essentials layer registry contents | `src/layers/*.test.ts` | * |
| 8.5 | Property test: report assembly | `src/report/*.test.ts` | * |
| 8.6 | Wire click handling + report + replacement semantics | `src/report/`, `src/globe/` glue | |
| 10.1 | Register/render Hazards layers | `src/layers/` (hazards) | * |
| 11.1 | Register/render Resources layer | `src/layers/` (resources) | * |
| 11.2 | Register/render Climate temperature overlay | `src/layers/` (climate) | * |

Additive layers (10.1, 11.1, 11.2) each register a distinct layer group; keep them in
separate files or coordinate the shared registry edit.

### Wave 7 — Final tests + submission docs
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 8.7 | Property test: report replacement | `src/report/*.test.ts` | * |
| 8.8 | Example/edge-case tests: report inputs | `src/report/*.test.ts` | * |
| 10.2 | Example test: hazards layer registry | `src/layers/*.test.ts` | * |
| 11.3 | Example test: resources/climate layer registry | `src/layers/*.test.ts` | * |
| 12.1 | Write data-sources + AI-tools disclosure docs | `docs/data-sources.md`, `docs/ai-tools.md` | |
| 12.2 | Write summary, description, demo-script docs | `docs/summary.md`, `docs/description.md`, `docs/demo-script.md` | |

Submission docs (12.1, 12.2) are pure documentation and fully independent of the test tasks —
a good batch to run in parallel with final testing, or to hand off while code finishes.

### Wave 8 — Integration
| Task | Title | Touches | Opt |
|------|-------|---------|-----|
| 13.1 | Wire all modules together in `src/main.ts` | `src/main.ts` | |

Must run last — it imports every module, so it waits on all prior waves.

## Checkpoints (sequential gates, not parallelizable)

These are manual verification points in `tasks.md`; run them on the boundary shown:

- **Task 5** — after Wave 3: interactive Mars globe demoable.
- **Task 9** — after Wave 5: Essentials demo complete (globe + essentials + POIs + report).
- **Task 13.2** — after Wave 8: final full verification, all tests pass.

## Fastest path to a submittable demo (solo, deadline-aware)

If time is tight, the **required-only** critical path is:

```
1.1 -> (1.2, 1.4) -> (2.1, 3.1) -> (3.3, 4.1) -> 4.2 -> (6.1, 7.1, 8.1)
     -> (6.4, 8.4) -> 8.6 -> (12.1, 12.2 docs) -> 13.1
```

Skip every `*` task first; the above delivers the interactive globe, essentials layers,
POI narrative, click-anywhere report, and the submission docs. Add tests and the
Hazards/Resources/Climate layers only if time remains.
