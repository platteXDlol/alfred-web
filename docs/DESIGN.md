# Design

Chosen in ticket W3 from three directions: **"Compact indigo", cleaned up**. Calm and neutral,
like a normal admin tool: grey surfaces, thin dividers, medium font weights, one accent colour.
The approved mockup is [design/mockup.html](design/mockup.html) (open it in a browser).

## Rules

- **One accent colour (indigo).** Only for primary buttons, the selected nav icon, links and the
  focus ring. Everything else is grey. Danger and success are only for status.
- **Few boxes.** Lists are tables with thin dividers. Frames only for forms and state cards.
- **Type:** system font stack, 14 px body, 18 px page title, weights 400 and 500/600, no bold walls.
- **Icons:** [Lucide](https://lucide.dev) via `@lucide/svelte`, 16–18 px, always next to text or
  with an `aria-label`. Decorative icons get `aria-hidden`.
- **Meaning never by colour alone:** status always has text (and an icon or dot), e.g. "Online".
- **Plain language.** Every form field has a one-line help text; technical fields go under "Advanced".

## Colour tokens

Defined as CSS variables in `src/app.css`, used as `var(--name)`. Never hard-code a colour in a
component. `src/lib/theme/tokens.test.ts` fails if a pair below drops under WCAG AA.

| Token        | Use                               | Light     | Dark      |
| ------------ | --------------------------------- | --------- | --------- |
| `--bg`       | Page background                   | `#ffffff` | `#0e0e11` |
| `--rail`     | Sidebar, table head, panel footer | `#f7f7f8` | `#141417` |
| `--subtle`   | Hover, selected                   | `#efeff2` | `#222227` |
| `--border`   | Dividers (decorative)             | `#e4e4e7` | `#2a2a30` |
| `--control`  | Input and button border           | `#8b8b94` | `#71717c` |
| `--text`     | Text                              | `#18181b` | `#f4f4f5` |
| `--muted`    | Secondary text, help text         | `#5c5c66` | `#a1a1aa` |
| `--accent`   | Primary button, focus ring        | `#4f46e5` | `#8b93f8` |
| `--onAccent` | Text on the accent                | `#ffffff` | `#11123a` |
| `--danger`   | Errors                            | `#c81e1e` | `#f87171` |
| `--success`  | Connected, online                 | `#137333` | `#4ade80` |

Contrast: all text colours ≥ 4.5:1 on `--bg`, `--rail` and `--subtle`; `--onAccent` ≥ 4.5:1 on
`--accent`; `--control` and `--accent` ≥ 3:1 on `--bg` (borders and focus ring).

## Theme

System / Light / Dark switch in the header, remembered in `localStorage` (`theme`). "System"
follows the OS and updates live. A small script in `src/app.html` sets `data-theme` on `<html>`
before the first paint, so dark mode never flashes white.

## Layout and mobile

- **≥ 768 px:** narrow icon rail on the left (icon above a short label), header on top.
- **< 768 px:** top bar with a menu button; the menu opens the same navigation as a drawer
  (native `<dialog>`: focus stays inside, Escape and a click outside close it).
- Works from **320 px** wide without sideways scrolling.
- **Lists below 768 px:** each table row becomes a stacked block (name, details, then its
  buttons), so actions stay visible without swiping. Values whose column header is hidden get a
  short inline label, e.g. "API key: Saved". Decided in ticket W5.
- Tap targets are at least **44 × 44 px** on touch screens.

## Shared states

Every page that loads data uses the same three components from `src/lib/components/`:

- `EmptyState`: icon, short title, one sentence, optional action button.
- `Loading`: skeleton rows, `aria-busy`, announced as "Loading" to screen readers.
- `ErrorState`: alert with a plain message and a **Retry** button.

## Accessibility

Keyboard usable everywhere, visible focus ring (2 px accent), WCAG AA contrast in light and
dark, `aria-current="page"` on the active nav item, animations off with `prefers-reduced-motion`.
