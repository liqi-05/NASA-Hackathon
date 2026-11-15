# Technology

## Current State

No tech stack has been committed yet — the repository contains no source code, build
configuration, or dependency manifests. This document should be updated the moment the
stack is chosen (ideally in the first commit that adds code).

## Choosing a Stack

Pick the lightest stack that gets a working demo fastest for the team's skills. Common
fits for a NASA data hackathon:

- **Web app / dashboard**: a JS/TS frontend (React, Vue, or plain Vite) with an optional
  lightweight backend (Node/Express or Python/FastAPI).
- **Data / science**: Python with pandas, numpy, and a plotting or notebook layer
  (matplotlib, plotly, Jupyter).
- **Map / geospatial**: Leaflet, Mapbox GL, deck.gl, or CesiumJS for 3D/globe views.

Once chosen, record here: languages, frameworks, major libraries, package manager,
and any external NASA APIs with where their keys/config live.

## Conventions

- Pin dependency versions (exact or lockfile-committed) so the demo is reproducible.
- Keep secrets (API keys, tokens) out of source — use a `.env` file and commit a
  `.env.example` documenting required variables.
- Never hardcode a NASA API key; read it from the environment.

## Common Commands

Define these once the stack exists so anyone (and any AI assistant) can run the project.
Placeholders to replace:

```bash
# Install dependencies
<install cmd>        # e.g. npm install  |  pip install -r requirements.txt

# Run locally (dev)
<dev cmd>            # e.g. npm run dev   |  uvicorn app:app --reload

# Build for production
<build cmd>          # e.g. npm run build

# Run tests
<test cmd>           # e.g. npm test      |  pytest

# Lint / format
<lint cmd>           # e.g. npm run lint  |  ruff check .
```

> Keep this list accurate — it is the fastest way for a collaborator or AI assistant to
> get the project running.
