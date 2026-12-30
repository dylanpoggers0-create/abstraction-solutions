# Style guide (chalk variant)

This branch is an **alternate** light theme of the studio redesign. Layout, content, glitch, and accent roles match the black PR; the page surface is chalky warm off-white instead of pure black.

Tokens live in `:root` at the top of `style.css`. The float layer in `float.js` + float styles in `style.css` still own glowing surfaces, lights and glitch. Chalk-specific remaps sit in the “Chalk variant adaptations” block at the end of `style.css`.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| `--page` | `#f4f1ea` | Primary chalk background (subtle CSS noise grain) |
| `--ink` | `#1a1a18` | Near-black body text |
| `--panel` | `#fffcf6` | Cards and raised surfaces |
| `--line` | `#d4cec2` | Borders |
| `--nav-bg` | `#ebe6dc` | Side nav |
| `--text-muted` | `#5c5a54` | Secondary text on chalk |
| `--green` | `#7ee96f` | **Primary** bright accent: fills, glows, glitch offsets |
| `--green-ink` | `#0d7a18` | Green **text** on chalk (~4.9:1, WCAG AA) |
| `--green-soft` / `--green-dim` | soft / dim greens | Fills and softened glows |
| `--pink` | `#ff4fd8` | **Secondary** bright accent: glitch channel-split, hover sparks |
| `--pink-ink` | `#a01288` | Pink **text**/hover spark on chalk (~6.3:1, WCAG AA) |
| `--pink-soft` / `--pink-dim` | soft / dim pinks | Soft hover glows |

Bright `--green` / `--pink` stay for fills, glows and chromatic offsets. Do not use the bright values as small body text on chalk — use the `--*-ink` tokens instead.

Green stays the brand. Pink is a spark only (glitch split, hover/active edges). Do not fill large surfaces with pink.

## Type

- **Schibsted Grotesk** — body and most UI.
- **Unbounded** — brand name, path names, chat title.
- **Glitch faces** — `fonts/glitch/*`, only while the title glitch runs.

## Float layer (`float.js`)

- Surfaces, buttons, cursor light and aura stay; glows are softened for chalk in CSS.
- Title glitch keeps pink+green channel-split; glyph fill uses `--green-ink` on chalk.
- Off under `prefers-reduced-motion`.
- `.bg-loop` is quieter (multiply + lower opacity) so it reads as texture on chalk.

## Layout and structure

Same as the black studio branch: floating chrome, larger headshot, CBHS featured panel, mobile clearance (hide bottom chrome while the cookie bar is open on phones).

## Editing

Edit readable `.css` / `.js`, then `python3 tools/minify.py` and `python3 tools/check_site.py`. For visual-only changes, `python3 tools/seo_parity_check.py` confirms content and SEO are unchanged.
