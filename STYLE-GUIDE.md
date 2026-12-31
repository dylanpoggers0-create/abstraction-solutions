# Style guide

The site is pure black with two co-primary brand colors, neon green (`#7ee96f`) and hot pink (`#ff4fd8`), paired green and pink glows, frosted glass on floating chrome, a looping background video, cursor light, and title glitch. Layout still uses the page structure and shared components below. Tokens live in `:root` at the top of `style.css`. The float layer in `float.js` + the float styles at the end of `style.css` own the glowing surfaces, lights and glitch.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| page background | `#000` (`body`) | Pure black |
| `--panel` | `#0b100c` | Cards and raised surfaces |
| `--line` | `#1e2a20` | Borders |
| `--nav-bg` | `#121212` | Side nav |
| `--text-muted` | `#9aa69c` | Secondary text |
| `--green` | `#7ee96f` | **Primary** brand color: CTAs, links, highlights, card edges |
| `--green-soft` | `rgba(126, 233, 111, 0.12)` | Soft green fills |
| `--green-dim` | `rgba(126, 233, 111, 0.35)` | Green glows and borders |
| `--pink` | `#ff4fd8` | **Primary** brand color, equal weight with green |
| `--pink-soft` | `rgba(255, 79, 216, 0.12)` | Soft pink fills |
| `--pink-dim` | `rgba(255, 79, 216, 0.4)` | Pink glows and borders |
| `--accent`, `--accent-text`, `--accent-soft`, `--accent-dim`, `--accent-rgb` | green by default | What components read. Pink zones switch these to pink |
| `--accent-pair` | the other brand color | Hover/focus glow and offset edge on buttons |
| `--brand-gradient` | green → pink | Dividers and section-title rules |

`--green` on black is about 13:1 and `--pink` on black about 7.4:1, both above WCAG AA. Put black text on filled green or pink buttons.

Green and pink share the page about 50/50:

- The header sets "SOLUTIONS" in pink over a green-to-pink hairline.
- Each hero has green light on the left and pink light on the right. "Simple." runs green to pink, and titles carry a pink/green channel split.
- The headshot has a green edge and a pink offset glow.
- Primary buttons are filled with their zone's color and edged in the other. Hover and focus glow in the other color; links glow pink.
- Eyebrows and section labels are pink. Learn / Consult / Build, service cards, values, FAQ rows and other repeated cards alternate green and pink.
- To make a new block pink, add its selector to the pink-zone list at the end of `style.css`.

Do not mute the green or replace the black with a warm charcoal. Glows, glass, the background video, cursor light/aura and title glitch are part of the identity.

## Type

- **Schibsted Grotesk** — body and most UI (`fonts/schibsted-grotesk-latin-wght-normal.woff2`).
- **Unbounded** — brand name, path names, chat title (`fonts/unbounded-latin-wght-normal.woff2`).
- **Glitch faces** — `fonts/glitch/*`, used only while the title glitch runs.

## Float layer (`float.js`)

- Surfaces get `data-af="surface"` with green-tinted glass and glow shadows.
- Buttons get `data-af="btn"` variants (`accent`, `solid`, `ghost`, `lead`).
- `.af-light` follows the cursor; `.af-aura` is a drifting green glow.
- Title glitch (`FX.titleGlitch` / `FX.titleLoop`) scrambles the brand through the glitch faces. Glitching letters use a pink+green chromatic split (`--pink` / `--green` text-shadow). The home headline keeps a split at rest and glitches every few seconds; under `prefers-reduced-motion` only the still split remains. It must stay off under `prefers-reduced-motion` (float.js already bails out early).
- `.bg-loop` is the silent network video behind the page (`nav.js`).

## Layout and structure

- Floating header, Menu / Account / Cart tabs, and the chat bubble are intentional. On small screens, keep them, but clear the hero: pad the first viewport under the chrome row. While the cookie bar is open on phones, that bottom chrome is hidden. Phones also use tighter hero spacing so the hero's buttons and links sit above the chrome.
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
