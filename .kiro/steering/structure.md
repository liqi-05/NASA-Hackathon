# Project Structure

## Current Layout

The project is new. The only existing directory is Kiro's configuration:

```
NASA Hackathon/
└── .kiro/
    └── steering/        # AI assistant guidance (product.md, tech.md, structure.md)
```

## Proposed Organization

Grow the tree below as code is added, and keep this document in sync. A typical
hackathon web/data project settles into something like:

```
NASA Hackathon/
├── .kiro/               # Kiro steering, hooks, and specs
├── src/                 # Application source code
├── public/ or assets/   # Static assets (images, icons, sample data)
├── data/                # Datasets or cached NASA API responses (gitignore large files)
├── tests/               # Automated tests
├── docs/                # Notes, challenge statement, demo script
├── .env.example         # Documented environment variables (no real secrets)
└── README.md            # Setup, run instructions, and demo overview
```

## Conventions

- Keep source under a single top-level code directory (`src/`) rather than scattering
  files at the repo root.
- Group by feature where practical; keep shared utilities in a clearly named `lib/`
  or `utils/` folder.
- Do not commit large datasets or generated output — add them to `.gitignore` and
  document how to fetch or regenerate them.
- Add a `README.md` early with how to install, run, and demo the project.

> Update this file whenever the real structure diverges from the plan above.
