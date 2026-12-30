# Style guide

This is the chalk variant: a warm off-white page with a faint grain and two co-primary brand colors, green (`#7ee96f`) and hot pink (`#ff4fd8`). It keeps the layouts, paired glows, frosted glass, looping background video, cursor light and title glitch of the black version. Tokens live in `:root` at the top of `style.css`. The float layer in `float.js` + the float styles in `style.css` own the surfaces, lights and glitch.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| `--page` | `#f4f1ea` | Chalk page background, with an inline SVG grain on `html` |
| `--ink` | `#1a1a18` | Main text and the Menu button |
| `--panel` | `#fffcf6` | Cards and raised surfaces |
| `--line` | `#d4cec2` | Borders |
| `--nav-bg` | `#f8f5ee` | Side nav |
| `--text-muted` | `#55524b` | Secondary text |
| `--green` | `#7ee96f` | **Primary** brand color: button fills, card edges, glows, glitch splits |
| `--green-text` | `#0b6614` | Green text, links and icons on chalk |
| `--green-soft` | `rgba(126, 233, 111, 0.2)` | Soft green fills |
| `--green-dim` | `rgba(60, 170, 50, 0.5)` | Green glows and borders |
| `--pink` | `#ff4fd8` | **Primary** brand color, equal weight with green: fills, edges, glows, glitch splits |
| `--pink-text` | `#a01288` | Pink text, links and icons on chalk |
| `--pink-soft` | `rgba(255, 79, 216, 0.12)` | Soft pink fills |
| `--pink-dim` | `rgba(255, 79, 216, 0.5)` | Pink glows and borders |
| `--accent`, `--accent-text`, `--accent-soft`, `--accent-dim`, `--accent-rgb` | green by default | What components read. Pink zones switch these to pink |
| `--accent-pair` | the other brand color | Hover/focus glow and offset edge on buttons |
| `--brand-gradient` | green → pink | Dividers and section-title rules |

`--green-text` and `--pink-text` on chalk are each about 6.3:1, above WCAG AA. Use the `-text` tokens (or `--accent-text`) for any colored text. Put black text on filled green or pink buttons.

Green and pink share the page about 50/50:

- The header sets "SOLUTIONS" in pink over a green-to-pink hairline.
- Each hero has green light on the left and pink light on the right. "Simple." runs green to pink, and titles carry a pink/green channel split.
- The headshot has a green edge and a pink offset glow.
- Primary buttons are filled with their zone's color and edged in the other. Hover and focus glow in the other color; links glow pink.
- Eyebrows and section labels are pink. Learn / Consult / Build, service cards, values, FAQ rows and other repeated cards alternate green and pink.
- To make a new block pink, add its selector to the pink-zone list at the end of `style.css`.

Glows are softer than on black. Glass, the background video (inverted so it reads on chalk), cursor light/aura and title glitch stay part of the identity. Videos, the 3D model stage and the Playground canvases keep their dark backdrops.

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
- Learn / Consult / Build, service cards and other page bands keep the chalk, green and pink treatment.

## Placeholders

A dashed green outline marks illustrations waiting for real screenshots. Replace the `src` and the outline goes away.

- `videos/cbhs-chatbot.svg` — CBHS Information Chatbot (`services/automation.html`, `order.html`). Keep `cbhs-chatbot` in the new file name.
- `videos/price-model.svg` — Price Optimization Model
- `videos/cyberdeck.svg` — Email Response Cyberdeck

## Editing

Edit the readable `.css` / `.js` files, then run `python3 tools/minify.py` and `python3 tools/check_site.py`. The site chat lives in `chat.js` (loaded by `nav.js`). For a visual-only change, `python3 tools/seo_parity_check.py` confirms content and SEO are unchanged.
