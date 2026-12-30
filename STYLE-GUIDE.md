# Style guide

The site is a warm charcoal page with off-white type and one muted sage accent. Layout comes from type size, whitespace and thin rules. Tokens live in `:root` at the top of `style.css`.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#161614` | Page background |
| `--panel` | `#22221E` | Raised surfaces: forms, service cards, the cookie strip |
| `--line` | `#33332E` | Hairlines and dividers |
| `--line-strong` | `#4A4942` | Control borders and section rules |
| `--ink` | `#EDEBE4` | Headings, links, primary buttons |
| `--body` | `#D2CFC6` | Running text |
| `--text-muted` | `#A6A297` | Secondary text and labels |
| `--green` | `#8FA887` | The single accent: focus rings, hover states, live dots |

Keep the accent rare. Avoid glows, gradients, frosted glass and background video.

## Type

Schibsted Grotesk (`fonts/schibsted-grotesk-latin-wght-normal.woff2`) is the only face on most pages. Newsreader italic (`--serif`) appears only on Home, for "Simple." and the rotating quote. `nav.js` adds Newsreader right after the first paint. Matched fallback faces in `style.css` hold the layout while either face loads.

| Role | Size | Weight | Tracking |
| --- | --- | --- | --- |
| Page title | `clamp(2.6rem, 6vw, 7rem)` | 500 | -0.05em |
| Section title | `clamp(1.9rem, 3.4vw, 2.9rem)` | 550 | -0.035em |
| Subheading | `1.1rem` to `1.4rem` | 600 | -0.02em |
| Body | `1rem` to `1.15rem`, line height 1.6 | 400 | 0 |
| Label | `0.85rem` to `0.95rem` | 500 | 0 |

Keep paragraphs near 60 characters wide. Labels are sentence case in `--text-muted`.

## Spacing and layout

- `--wrap`: 1240px content width. `--gutter`: `clamp(20px, 4vw, 56px)` side padding.
- `--section`: `clamp(72px, 9vw, 136px)` between sections.
- Inside a component, use steps of 8, 12, 16, 24, 32 and 48px.
- `--radius`: 4px on buttons, inputs, cards and photos.
- `--header-h`: 68px, 60px at 860px and below. `#site-nav` reserves this space, so pages need no extra top offset.
- Give each page its own arrangement. Home, Services and Work With Me each lay out the Learn / Consult / Build band differently.

## Components

- **Buttons** (`.pill`): outlined in `--line-strong`. `.pill.primary` is filled `--ink` and turns `--green` on hover. Use one primary button per view.
- **Text links** (`.ff-more`, `.ww-link`, `.ff-path-go`): `--ink` with a thin underline.
- **Lists and rows**: separate items with a 1px `--line` rule instead of boxing each one.
- **Cards**: `--panel` with a `--line` border. Use them sparingly.
- **Inputs**: `--panel` or `--bg` fill, `--line-strong` border, `--ink` border on focus.
- **Icons**: no tinted tiles behind them.
- **Badges** (`.badge`): small muted text. `.live` adds a 6px accent dot.
- **Header**: one fixed bar. At 860px and below the site chat button sits in the bar, and the cookie strip (`.consent-bar`) sits in the page flow under it. Do not add floating buttons on phones.
- **Portrait**: Dylan's `dylan.jpg` is shown large and rectangular inside a `<span class="resume-photo">`, which `resume.js` turns into the resume button in place.

## Motion

Use short fades and small movements with `--ease-out`. `motion.js` runs the GSAP entrances and never hides content before it plays. Every animation must stop under `prefers-reduced-motion`.

## Placeholders

A dashed outline around a project illustration marks work that still needs a real screenshot or photo. Replace the image `src` and the outline goes away.

- `videos/cbhs-chatbot.svg`: CBHS Information Chatbot (`services/automation.html`, `order.html`). Keep `cbhs-chatbot` in the new file name so the featured layout stays.
- `videos/price-model.svg`: Price Optimization Model (`services/automation.html`, `services/models.html`)
- `videos/cyberdeck.svg`: Email Response Cyberdeck (`services/automation.html`)

## Editing

Edit the readable `.css` and `.js` files, then run `python3 tools/minify.py` and `python3 tools/check_site.py`. The site chat lives in `chat.js`, which `nav.js` loads after the first paint. For a visual-only change, `python3 tools/seo_parity_check.py` confirms that content and SEO are unchanged.
