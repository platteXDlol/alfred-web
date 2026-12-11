# AGENTS.md – alfred-web

The main frontend of **Alfred**: the web dashboard (setup wizard, settings, devices, memory,
timings, push-to-talk). It is built by this repo and served by `alfred-server`.

Project overview, personas, user stories and all decisions:
<https://github.com/platteXDlol/alfred-server/tree/main/docs> (`SPEC.md`, `STORIES.md`).
Work items: [docs/TICKETS.md](docs/TICKETS.md).

## Repos

| Repo                                                              | Role                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [alfred-protocol](https://github.com/platteXDlol/alfred-protocol) | **Contract**: `openapi.yaml` (HTTP API), `PROTOCOL.md` (devices incl. browser push-to-talk) |
| [alfred-server](https://github.com/platteXDlol/alfred-server)     | Backend in Go; serves this dashboard                                                        |
| `alfred-web` (this)                                               | Dashboard in Svelte 5                                                                       |

## Stack (decided)

- **Svelte 5** – small bundle, fast; components can be reused later in the Tauri desktop app.
- **SvelteKit + `adapter-static`** as a single-page app (`ssr = false`, fallback `index.html`); the build in `build/` is served by `alfred-server`.
- **TypeScript**, **pnpm** (version pinned in `packageManager`), Node 24.
- **Vitest + Testing Library + jsdom** for unit and component tests (no real browser); test files next to the code as `*.test.ts`.
- **ESLint + Prettier** (config from the official `sv` template), **svelte-check** for types.
- API generator and mocking are decided in W2 (ask first).

## Working rules (all Alfred repos – mandatory)

1. **Test-driven development.** Write or change a test first, run it, see it fail, then write the code. A bug fix starts with a test that reproduces the bug.
2. **Ask before any decision.** Design, naming, dependencies, behaviour, tools: offer 2–3 options with a recommendation and wait for the owner's answer. Do not invent requirements. Record decisions in the PR description (and in `alfred-server/docs/SPEC.md` → Decision Log when they are project-wide).
3. **One branch per thing.** Branch names: `feat/…`, `fix/…`, `docs/…`, `refactor/…`, `test/…`, `chore/…`, `ci/…`. Never put two unrelated things in one branch. Branch from an up-to-date `main`.
4. **Every change goes through a pull request. Never merge yourself** – the owner reviews and merges. Never commit or push to `main`. Never force-push. Never rewrite pushed history.
5. **Commits:** `type(scope): short summary` in English; small, one logical step each. Before committing run `git status` and `git diff --staged`; no secrets, no unrelated files.
6. **Verify before saying done:** run the full test suite, linter and type/contract checks yourself and read the output. The PR description says what changed, which tests prove it, and what was not checked.
7. **Secrets** never go into tracked files. Use `.env` (gitignored) and `.env.example` with placeholders.
8. Code, identifiers, comments, commit messages and PR text are in English.

## Rules specific to this repo

- **The contract leads.** Use only endpoints and fields from `alfred-protocol/openapi.yaml`. If something is missing, stop and propose a PR to `alfred-protocol` first.
- Develop and test against the **mock server** generated from the contract; never require a running backend.
- English UI text in v1. Every form field has a short plain-language help text; technical fields go under "Advanced".
- Accessibility: keyboard usable, visible focus, WCAG AA contrast in light and dark.
- Secrets (API keys, tokens) are write-only: show "saved" state, never the value.

## Commands

```sh
pnpm install     # once after clone
pnpm dev         # dev server
pnpm check       # everything CI runs: typecheck, lint, test, build – must pass before a PR
pnpm typecheck   # svelte-check
pnpm lint        # Prettier check + ESLint
pnpm format      # fix formatting
pnpm test        # Vitest once (pnpm test:watch while working)
pnpm build       # static site in build/
```
