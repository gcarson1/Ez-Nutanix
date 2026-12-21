# Design tokens

All tokens live in `src/styles/tokens.css`. Dark is the default theme (projector first); light is available from the theme toggle (T).

## Landing slide colors

The landing page reproduces the "One Platform For All Apps, Data & AI Anywhere" slide. The reference screenshot (`docs/reference/platform-reference.png`) is not in the repository, so these values could not be re-sampled in this pass; they are the values the original build chose. If you add the screenshot, sample it and update the table and `tokens.css` together.

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--slide-bg` | `#050507` | `#f6f5fa` | Page background behind the slide |
| `--slide-outer` | `#33227f` | `#3a2a8c` | Nutanix Central container |
| `--slide-outer-line` | `#4a37a6` | `#4b3aa8` | Inner edge of the Central container |
| `--slide-card` | `#1f1458` | `#22175e` | Cards inside Nutanix Central |
| `--slide-card-hover` | `#2c1f75` | `#2f2280` | Their hover state |
| `--slide-svc` | `#5235cf` | (same) | Services band cards |
| `--slide-svc-hover` | `#6447e6` | (same) | Their hover state |
| `--slide-nci` | `#7855fa` | (same) | Nutanix Cloud Infrastructure block |
| `--slide-nci-hover` | `#6a45f0` | (same) | Its hover state (darker than the block, so its small white text keeps 4.5:1) |
| `--slide-gray` | `#e2e2e7` | `#e4e3ea` | Cloud and bare-metal panels |
| `--slide-gray-text` | `#16161b` | (same) | Text on the gray panels |
| `--slide-text` | `#ffffff` | (same) | Text on purple |
| `--slide-sub` | `rgba(255,255,255,.74)` | (same) | Card subtitles |

## App colors

- Brand / structure: `--ink` `#7855fa` (dark) / `#6a45f0` (light), with `--ink-soft`, `--ink-line` and `--ink-fg` (purple used as text on the page background).
- Status, always paired with an icon and a word: `--ok` healthy, `--warn` degraded or rebuilding, `--bad` failed or data at risk, `--flow` data in motion. Each has a `-bg` tint.
- Neutrals: `--bg`, `--bg-2`, `--bg-3`, `--sel`, `--line`, `--line-2`, `--text`, `--text-2`, `--muted`, `--faint`, `--track`, `--s2`, `--s3`. Text tokens (`--muted`, `--faint`, `--ok`, `--warn`, `--bad`, `--flow`) should reach 4.5:1 on the page and card greys; the axe sweep in `tests/smoke/a11y.spec.ts` checks it on every page and tab at 1440 px.
- Pictures (decision 79): flat fills, no outlines. `--ground` is the stage, `--zone` an area or band, `--card` a machine, `--part` what is in it; `--bad-part` a broken part. Inside `.diagram`, `--ink` is a neutral near-black (near-white in the dark theme), not the brand purple. The part the step is about fills solid with `--ink`; `lit` on its group turns the text written on it light. `--flow-alt` is a second thing moving at the same time.

## Type, space and motion

Animations draw what moves with the parts in `src/ui/components/trail.tsx`: `Trail`/`Fly` (a line that stays until its step ends), `Trip` (a request and its answer), `Stream` (steady traffic), `Capsule` (separate requests), `Fly` with `refused` (hits a wall and bounces back), `Stop` (a cut link) and `Snap` (broken; `whole` for a node or site that goes down). A VM that moves appears in its new place when its line lands; many copies at once get a thin line each. Draw lines before boxes and text, so they pass underneath, and keep routes to right angles.

Inter and JetBrains Mono are inlined as woff2 subsets (`src/fonts`). Sizes (`--fs-*`) and spacing (`--sp-*`, 4px grid) are rem on a fluid root, so the layout scales from laptop to a 4K projector. Motion uses `--ease`, `--t-fast`, `--t-med`, `--t-slow`, and everything continuous stops under `prefers-reduced-motion`.
