# Style guide

The site is pure black with neon green (`#7ee96f`), green glows, frosted glass on floating chrome, a looping background video, cursor light, and title glitch. Layout still uses the page structure and shared components below. Tokens live in `:root` at the top of `style.css`. The float layer in `float.js` + the float styles at the end of `style.css` own the glowing surfaces, lights and glitch.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| page background | `#000` (`body`) | Pure black |
| `--panel` | `#0b100c` | Cards and raised surfaces |
| `--line` | `#1e2a20` | Borders |
| `--nav-bg` | `#121212` | Side nav |
| `--text-muted` | `#9aa69c` | Secondary text |
| `--green` | `#7ee96f` | **Primary** brand accent: CTAs, links, highlights, focus, live dots |
| `--green-soft` | `rgba(126, 233, 111, 0.12)` | Soft green fills |
| `--green-dim` | `rgba(126, 233, 111, 0.35)` | Glows and borders |
| `--pink` | `#ff4fd8` | **Secondary** accent only — glitch color-split, hover/active sparks |
| `--pink-soft` | `rgba(255, 79, 216, 0.14)` | Soft pink fills / outer hover glow |
| `--pink-dim` | `rgba(255, 79, 216, 0.4)` | Pink glow edges |

`--green` on black clears WCAG AA (about 13:1). `--pink` on black is about 7.4:1 (AA/AAA) when used as text. Put dark text on filled green buttons.

Green stays the brand. Pink is a spark: the glitch effect’s pink+green channel offset, hover/active link and button edges, and at most one or two tiny highlights. Do not fill large surfaces with pink or let it compete with green.

Do not mute the green or replace the black with a warm charcoal. Glows, glass, the background video, cursor light/aura and title glitch are part of the identity.

## Type

- **Schibsted Grotesk** — body and most UI (`fonts/schibsted-grotesk-latin-wght-normal.woff2`).
- **Unbounded** — brand name, path names, chat title (`fonts/unbounded-latin-wght-normal.woff2`).
- **Glitch faces** — `fonts/glitch/*`, used only while the title glitch runs.

## Float layer (`float.js`)

- Surfaces get `data-af="surface"` with green-tinted glass and glow shadows.
- Buttons get `data-af="btn"` variants (`accent`, `solid`, `ghost`, `lead`).
- `.af-light` follows the cursor; `.af-aura` is a drifting green glow.
- Title glitch (`FX.titleGlitch` / `FX.titleLoop`) scrambles the brand through the glitch faces. Glyph frames use a pink+green chromatic split (`--pink` / `--green` text-shadow). It must stay off under `prefers-reduced-motion` (float.js already bails out early).
- `.bg-loop` is the silent network video behind the page (`nav.js`).

## Layout and structure

- Floating header, Menu / Account / Cart tabs, and the chat bubble are intentional. On small screens, keep them, but clear the hero: pad the first viewport under the chrome row. When the cookie bar is open on phones, hide that bottom chrome instead of lifting it into the hero; desktop still lifts with `--consent-h`.
- Dylan's headshot should stay large (home hero column up to ~420px, About ~320px).
- The CBHS Information Chatbot on `services/automation.html` is a featured case study: full-width panel, larger title, green glow. Use only existing copy.
- Learn / Consult / Build, service cards and other page bands keep the black/green/glow treatment.

## Placeholders

A dashed green outline marks illustrations waiting for real screenshots. Replace the `src` and the outline goes away.

- `videos/cbhs-chatbot.svg` — CBHS Information Chatbot (`services/automation.html`, `order.html`). Keep `cbhs-chatbot` in the new file name.
- `videos/price-model.svg` — Price Optimization Model
- `videos/cyberdeck.svg` — Email Response Cyberdeck

## Editing

Edit the readable `.css` / `.js` files, then run `python3 tools/minify.py` and `python3 tools/check_site.py`. The site chat lives in `chat.js` (loaded by `nav.js`). For a visual-only change, `python3 tools/seo_parity_check.py` confirms content and SEO are unchanged.
