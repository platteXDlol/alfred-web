# alfred-web – tickets M1a

One ticket = one branch = one PR, test first, the owner merges. Each ticket ≈ half a day.
**Q** = open decision: ask the owner before implementing.
Contract: [alfred-protocol](https://github.com/platteXDlol/alfred-protocol) `openapi.yaml`.
The dashboard is developed **against a mock server generated from the contract** – it never
needs a running `alfred-server`.

**W1 Project skeleton** – `chore/skeleton`
Svelte 5 app, test setup, lint/format, type check, GitHub Actions CI, production build output
that `alfred-server` can serve. Q: SvelteKit with static adapter vs. plain Svelte + Vite;
test runner (recommended: Vitest + Testing Library); package manager.

Decided: SvelteKit + adapter-static (SPA), TypeScript, Vitest + Testing Library + jsdom, pnpm,
ESLint + Prettier; `pnpm check` runs everything.

- Given a fresh clone, when I run the check command, then type check, lint, tests and build pass.
  Deps: none.

**W2 API client + mock server** – `feat/api-client`
Typed API client generated from `openapi.yaml` (pinned version) and a mock server/handlers for
dev and tests. Q: generator (e.g. openapi-typescript) and mocking (e.g. MSW vs. Prism).

Decided: openapi-typescript + openapi-fetch, MSW + openapi-msw, contract copied into `api/openapi.yaml`
with `pnpm contract x.y.z` (like alfred-server).

- Given the contract changes a field, when types are regenerated, then the type check catches every use.
  Deps: W1, protocol P4.

**W3 Layout + design tokens** – `feat/layout`
Calm neutral design, one accent colour, light/dark following the OS with a remembered toggle,
navigation, consistent empty/loading/error states, keyboard accessible, WCAG AA.
Q: accent colour and style (show 2–3 options).
Deps: W1.

**W4 Setup wizard + login** – `feat/setup-login`
First visit → setup wizard (`/setup`), afterwards login; logout; change password.

- Given the mock says setup is required, then only the wizard is shown.
  Deps: W2, W3.

**W5 Providers page** – `feat/providers-page`
List/add/edit/remove providers, test button with discovered models; keys are write-only.
Deps: W4.

**W6 Rooms + devices page** – `feat/devices-page`
Rooms CRUD; create pairing code; rename/move/revoke devices; online state.
Deps: W4.

**W7 Settings page** – `feat/settings-page`
Assistant name, form of address, model choices (STT, TTS, fast model, full model),
Home Assistant and web search with test buttons. Every field has a plain-language help text.
Deps: W5.

**W8 Memory page** – `feat/memory-page`
View and edit USER.md / MEMORY.md with size bar, export, delete conversations (with confirmation).
Deps: W4.

**W9 Turn timings page** – `feat/turns-page`
Recent turns with path and timings (STT, first token, first audio, total).
Deps: W4.

**W10 Push-to-talk** – `feat/push-to-talk`
Talk to Alfred in the browser: hold a button (or Space), mic → server, play the answer,
show the state (circle/wave) and streamed text. Uses the browser transport from protocol P3.
Q: circle vs. wave visual for the first version.
Decided: circle (the hold button is the state visual); a list of this visit's answers (gone after
reload); the browser resamples the microphone to 16 kHz; a dev proxy to a real server only on request.
Deps: W4, protocol P3.

## Server catch-up (added 2026-12-21)

The server implemented contract v0.3.0–v0.6.0; the dashboard pins v0.6.0 (`chore/contract-0.6.0`).

**W12 Fast model answers** – `feat/settings-fields`
Checkbox "Fast model may answer small talk itself" next to the fast model (`models.fastModelAnswers`, default off).
Deps: contract v0.3.0.

**W13 Answer language** – `feat/settings-fields`
Field "Answer language" (`language`: empty = the language the user speaks, or a two-letter code like de/en).
Deps: contract v0.4.0.

**W14 Memory and conversation settings** – `feat/settings-fields`
Memory size (`memorySize`: small / medium / large), conversation window (`sessionIdleMinutes`, 1–120, default 15)
and, under "Advanced", the context size per LLM (`contextTokens`, empty = detect).
Deps: contract v0.5.0, v0.6.0.

W12–W14: one PR, one commit per ticket (decided 2026-12-21: same page, one review). W8 (memory page) and W9
(turn timings) follow in their own PRs; W8 also shows `sizeBytes` over `limitBytes` after a lowered memory size.

## Custom voices (added 2026-12-13)

**W11 Custom voices** – `feat/custom-voices`
A "Custom voices" list in Settings → Models: upload a 5–30 s recording with a name, edit the
reference text (words spoken in the clip), play, rename and delete (with confirmation).
Custom voices appear in the text-to-speech voice choice next to the provider's voices.
Q: also record with the microphone in the browser (needs HTTPS or localhost) or upload only;
show custom voices for every TTS model or only for models marked as voice cloning.
Decided: upload and record in the browser (record / stop / preview; the microphone already works for W10);
custom voices appear for every TTS model (the contract has no voice-cloning flag, other models ignore
`voice_ref`), with a help text that only voice-cloning models (CosyVoice3, VoxCPM2) use them.

- Given a too short or too long clip, then the upload shows the server's field error and the list is unchanged.
  Deps: W7, protocol P6.

## M1b (planned 2026-12-21)

**W15 Personality** – `feat/personality`
Settings → Assistant: "Personality" choice Butler / Friendly / Brief / Custom, with a text field
(max 2000 characters) only for Custom and a short description per preset.
Deps: contract v0.7.0 (P15).

**W16 Weather location** – `feat/weather-location`
Settings → Assistant: "Location for the weather" (place name; after saving shows the found place and
country; empty clears it). Help: Home Assistant's weather is used first; Open-Meteo gets only the
coordinates.
Deps: contract v0.7.0 (P15).

**W17 Flashcards page** – `feat/flashcards`
New page "Flashcards" in the menu: decks (name, cards, due today), create/rename/delete (confirmation),
cards per deck (front/back, add, edit, delete), CSV import (file; result or line errors), hint
"Say: Quiz me on <deck>".
Deps: contract v0.8.0 (P16).
