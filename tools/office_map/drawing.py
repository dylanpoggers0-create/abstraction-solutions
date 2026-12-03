"""Generates the isometric office floor (SVG) and the matching hit-area CSS for office.html.
Plan units: the floor is 24 x 14, six rooms of 8 x 7. Iso projection, painter's order back to front.
Writes drawing.svg.html (SVG markup), hits.css and data.json next to this file. Run: python3 tools/office_map/drawing.py
(then python3 tools/office_map/build.py to put them into the site)."""
import math, os

OUT = os.path.dirname(os.path.abspath(__file__))
S = 26.0                     # pixels per plan unit
C = math.cos(math.radians(30))


def P(x, y, z=0.0):
    return ((x - y) * C * S, (x + y) * 0.5 * S - z * S)


# palette: (top, left face, right face). Dark, quiet, on-brand; green only for light (screens, edges)
M = {
    "slab":    ("#0d1510", "#09100b", "#060b08"),
    "ext":     ("#3a4d40", "#1a251e", "#131b16"),
    "wall":    ("#33453a", "#1c2820", "#151e18"),
    "desk":    ("#3d4d42", "#28342c", "#1d2620"),
    "dark":    ("#2b362f", "#1c241e", "#151b17"),
    "chair":   ("#4a5a4f", "#303b33", "#252d27"),
    "cab":     ("#4b5a50", "#323d35", "#262e28"),
    "counter": ("#5a6b5f", "#3b473e", "#2e3730"),
    "paper":   ("#e6ede4", "#c3cbc1", "#b2b9b0"),
    "screen":  ("#26332a", "#6fd862", "#1b231d"),
    "board":   ("#d9e1d7", "#b9c1b7", "#a8b0a6"),
    "accent":  ("#7ee96f", "#5fbf55", "#4a9a43"),
    "wood":    ("#5b5547", "#3d392f", "#302d25"),
    "tv":      ("#26332a", "#1c3320", "#18211b"),
    "glow":    ("#7ee96f", "#7ee96f", "#5fbf55"),
}

shapes = []   # (room or None, depth, svg, layer)   layers: wall, base (props), detail, fx (ambient loops)


def raw(room, svg, layer="fx"):
    shapes.append((room, 999, svg, layer))


def poly(pts, fill, cls=None):
    p = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    c = f' class="{cls}"' if cls else ""
    return f'<polygon{c} points="{p}" fill="{fill}"/>'


def box(x, y, z, w, d, h, mat, room=None, layer="base", depth_bias=0.0, cls=None):
    top, left, right = M[mat]
    t = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)]
    lf = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)]
    rf = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)]
    svg = poly(lf, left) + poly(rf, right) + poly(t, top)
    if cls:
        svg = f'<g class="{cls}">{svg}</g>'
    shapes.append((room, x + w + y + d + depth_bias + z * 0.01, svg, layer))


ROOMS = [
    # id, name, x0, y0
    ("manager",    "Manager's office",           0, 0),
    ("accounting", "Accounting and back office", 8, 0),
    ("files",      "File room",                  16, 0),
    ("training",   "Break room and training",    0, 7),
    ("sales",      "Sales and marketing",        8, 7),
    ("front",      "Front desk",                 16, 7),
]
W, D = 8, 7
GAP = 1.7      # doorway width in the low partitions


def walls_for(rid, x0, y0):
    T = 0.24
    # back side (y = y0)
    if y0 == 0:
        box(x0, -0.3, 0, W, 0.3, 3.0, "ext", rid, layer="wall", depth_bias=-50)
    else:
        mid = x0 + W / 2
        box(x0, y0 - T / 2, 0, W / 2 - GAP / 2, T, 1.15, "wall", rid, layer="wall", depth_bias=-20)
        box(mid + GAP / 2, y0 - T / 2, 0, W / 2 - GAP / 2, T, 1.15, "wall", rid, layer="wall", depth_bias=-20)
    # left side (x = x0)
    if x0 == 0:
        box(-0.3, y0, 0, 0.3, D, 3.0, "ext", rid, layer="wall", depth_bias=-50)
    else:
        mid = y0 + D / 2
        box(x0 - T / 2, y0, 0, T, D / 2 - GAP / 2, 1.15, "wall", rid, layer="wall", depth_bias=-20)
        box(x0 - T / 2, mid + GAP / 2, 0, T, D / 2 - GAP / 2, 1.15, "wall", rid, layer="wall", depth_bias=-20)
    if y0 == 0 and x0 == 0:   # the corner post
        box(-0.3, -0.3, 0, 0.3, 0.3, 3.0, "ext", rid, layer="wall", depth_bias=-60)


def desk_with_screen(rid, x, y, w=2.6, d=1.2, screens=1, facing="y", flicker=False):
    box(x, y, 0, w, d, 1.0, "desk", rid)
    for i in range(screens):
        sx = x + 0.35 + i * (w - 0.7) / max(1, screens)
        box(sx, y + 0.2, 1.0, 0.95, 0.1, 0.62, "screen", rid, depth_bias=0.2, cls=f"om-flicker om-flicker-{i + 1}" if flicker else None)
    box(x + 0.3, y + 0.75, 1.0, 0.7, 0.35, 0.03, "paper", rid, layer="detail", depth_bias=0.3)


def chair(rid, x, y):
    box(x, y, 0, 0.7, 0.7, 0.5, "chair", rid)
    box(x, y, 0.5, 0.7, 0.12, 0.65, "chair", rid, depth_bias=-0.4)


def furnish():
    # Manager's office: big desk, chair, shelf, small meeting table, a chart on the wall
    rid, X, Y = "manager", 0, 0
    box(X + 0.5, Y + 0.15, 0, 3.2, 0.55, 2.4, "wood", rid)                  # bookshelf on the back wall
    for i in range(3):
        box(X + 0.65 + i * 0.95, Y + 0.7, 2.0, 0.7, 0.04, 0.3, "paper", rid, layer="detail")
    box(X + 4.4, Y + 0.12, 1.2, 2.6, 0.06, 1.3, "board", rid)               # chart board
    box(X + 4.7, Y + 0.2, 1.45, 0.25, 0.04, 0.4, "accent", rid, layer="fx", depth_bias=0.1, cls="om-bar om-bar-1")
    box(X + 5.2, Y + 0.2, 1.45, 0.25, 0.04, 0.7, "accent", rid, layer="fx", depth_bias=0.1, cls="om-bar om-bar-2")
    box(X + 5.7, Y + 0.2, 1.45, 0.25, 0.04, 1.0, "accent", rid, layer="fx", depth_bias=0.1, cls="om-bar om-bar-3")
    desk_with_screen(rid, X + 2.0, Y + 2.6, w=3.4, d=1.4, screens=1)
    chair(rid, X + 3.2, Y + 1.6)
    box(X + 5.6, Y + 4.4, 0, 1.6, 1.6, 0.85, "dark", rid)                   # meeting table
    chair(rid, X + 5.0, Y + 4.9); chair(rid, X + 6.0, Y + 6.1)

    # Accounting: two desks, a printer, a tall cabinet
    rid, X, Y = "accounting", 8, 0
    box(X + 0.6, Y + 0.2, 0, 1.0, 0.7, 2.1, "cab", rid)
    desk_with_screen(rid, X + 2.2, Y + 0.6, w=2.6, d=1.2, screens=2, flicker=True)
    chair(rid, X + 3.1, Y + 2.0)
    desk_with_screen(rid, X + 2.2, Y + 3.6, w=2.6, d=1.2, screens=1)
    chair(rid, X + 3.1, Y + 5.0)
    box(X + 6.0, Y + 1.0, 0, 1.3, 1.0, 0.85, "dark", rid)                   # printer stand
    box(X + 6.1, Y + 1.1, 0.85, 1.1, 0.8, 0.4, "counter", rid)              # printer
    box(X + 6.3, Y + 1.3, 1.25, 0.7, 0.45, 0.03, "paper", rid, layer="fx", cls="om-print")

    # File room: a run of filing cabinets, a sorting table with stacks
    rid, X, Y = "files", 16, 0
    for i in range(5):
        box(X + 0.5 + i * 1.3, Y + 0.2, 0, 1.15, 0.75, 1.9, "cab", rid)
        box(X + 0.6 + i * 1.3, Y + 0.95, 0.5, 0.95, 0.02, 0.06, "paper", rid, layer="detail")
        box(X + 0.6 + i * 1.3, Y + 0.95, 1.3, 0.95, 0.02, 0.06, "paper", rid, layer="detail")
    box(X + 0.6 + 2 * 1.3, Y + 0.95, 0.7, 0.95, 0.32, 0.42, "cab", rid, layer="fx", cls="om-drawer")   # a drawer that slides
    box(X + 2.0, Y + 3.0, 0, 3.6, 1.6, 0.95, "desk", rid)                   # sorting table
    for i, h in enumerate((0.35, 0.55, 0.25)):
        box(X + 2.3 + i * 1.1, Y + 3.3, 0.95, 0.8, 0.6, h, "paper", rid, layer="detail")
    box(X + 3.45, Y + 3.35, 1.5, 0.75, 0.55, 0.04, "paper", rid, layer="fx", cls="om-shuffle")      # top sheet
    box(X + 6.4, Y + 4.8, 0, 0.9, 0.9, 0.7, "dark", rid)                    # boxes
    box(X + 6.5, Y + 4.9, 0.7, 0.7, 0.7, 0.5, "wood", rid)

    # Break room / training: long table, chairs, coffee counter, a screen for training
    rid, X, Y = "training", 0, 7
    box(X + 0.4, Y + 0.6, 0, 0.8, 3.2, 1.0, "counter", rid)                 # counter along the left wall
    box(X + 0.55, Y + 1.0, 1.0, 0.5, 0.45, 0.55, "dark", rid)               # coffee machine
    box(X + 0.6, Y + 2.0, 1.0, 0.25, 0.25, 0.25, "paper", rid, layer="detail")
    for k, dx in enumerate((0.0, 0.12)):
        a = P(X + 0.70 + dx, Y + 2.12, 1.32); b = P(X + 0.70 + dx, Y + 2.12, 1.75); c = P(X + 0.70 + dx, Y + 2.12, 2.15)
        raw(rid, f'<path class="om-steam om-steam-{k + 1}" d="M{a[0]:.1f},{a[1]:.1f} Q{a[0] + 5:.1f},{b[1]:.1f} {a[0]:.1f},{(b[1] + c[1]) / 2:.1f} T{c[0]:.1f},{c[1]:.1f}" fill="none" stroke="#e6ede4" stroke-width="1.6" stroke-linecap="round"/>')
    box(X + 2.6, Y + 0.3, 0.9, 2.8, 0.1, 1.5, "tv", rid)                    # training screen on the wall
    for i, ww in enumerate((1.8, 1.2, 1.5)):
        box(X + 2.9, Y + 0.42, 1.95 - i * 0.3, ww, 0.02, 0.07, "glow", rid, layer="detail", depth_bias=0.05)
    box(X + 2.5, Y + 2.6, 0, 3.6, 1.5, 0.85, "wood", rid)                   # table
    for i in range(3):
        chair(rid, X + 2.7 + i * 1.15, Y + 4.3)
    box(X + 2.8, Y + 2.9, 0.85, 0.5, 0.35, 0.02, "paper", rid, layer="detail")
    box(X + 4.4, Y + 3.2, 0.85, 0.5, 0.35, 0.02, "paper", rid, layer="detail")

    # Sales and marketing: two facing desks, a whiteboard
    rid, X, Y = "sales", 8, 7
    box(X + 1.0, Y + 0.18, 0.9, 3.2, 0.06, 1.4, "board", rid)               # whiteboard on the back partition
    for i, (dx, h) in enumerate(((1.3, 0.5), (2.2, 0.8), (3.1, 0.6))):
        box(X + dx, Y + 0.24, 1.2, 0.5, 0.03, 0.08, "accent", rid, layer="detail", depth_bias=0.05)
    desk_with_screen(rid, X + 1.2, Y + 2.2, w=2.4, d=1.2, screens=1, flicker=True)
    chair(rid, X + 2.0, Y + 3.6)
    desk_with_screen(rid, X + 4.4, Y + 2.2, w=2.4, d=1.2, screens=1, flicker=True)
    chair(rid, X + 5.2, Y + 3.6)
    box(X + 5.9, Y + 5.3, 0, 1.4, 1.0, 0.7, "dark", rid)                    # side table

    # Front desk: reception counter, bench, the entrance gap on the front edge
    rid, X, Y = "front", 16, 7
    box(X + 1.6, Y + 2.0, 0, 3.6, 1.0, 1.15, "counter", rid)                # reception counter
    box(X + 4.4, Y + 0.8, 0, 0.8, 1.2, 1.15, "counter", rid, depth_bias=-0.5)  # its return (L shape)
    box(X + 2.0, Y + 2.15, 1.15, 0.95, 0.1, 0.55, "screen", rid, depth_bias=0.2)
    box(X + 3.4, Y + 2.3, 1.15, 0.45, 0.45, 0.25, "dark", rid, layer="detail")   # desk phone
    box(X + 3.52, Y + 2.42, 1.4, 0.16, 0.16, 0.05, "glow", rid, layer="fx", cls="om-blink")   # its light
    chair(rid, X + 2.6, Y + 0.9)
    box(X + 1.0, Y + 5.2, 0, 3.0, 0.8, 0.5, "chair", rid)                   # waiting bench
    box(X + 6.7, Y + 0.6, 0, 0.35, 0.35, 1.9, "dark", rid)                  # floor lamp post, in the corner
    box(X + 6.45, Y + 0.35, 1.9, 0.85, 0.85, 0.35, "paper", rid)            # lamp shade


for rid, name, x0, y0 in ROOMS:
    walls_for(rid, x0, y0)
furnish()

# slab
slab_t, slab_l, slab_r = M["slab"]
x, y, z, w, d, h = -0.5, -0.5, -0.7, 25.0, 15.0, 0.7
slab = (poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], slab_l)
        + poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], slab_r)
        + poly([P(x, y, 0), P(x + w, y, 0), P(x + w, y + d, 0), P(x, y + d, 0)], slab_t))

# bounds
allpts = [P(-0.5, -0.5, 3.0), P(24.5, -0.5, 3.0), P(24.5, 14.5, -0.7), P(-0.5, 14.5, -0.7), P(-0.5, 14.5, 3), P(24.5, -0.5, -0.7)]
minx = min(p[0] for p in allpts) - 12; maxx = max(p[0] for p in allpts) + 12
miny = min(p[1] for p in allpts) - 14; maxy = max(p[1] for p in allpts) + 12
VW, VH = maxx - minx, maxy - miny

out = [f'<svg class="om-svg" viewBox="{minx:.1f} {miny:.1f} {VW:.1f} {VH:.1f}" data-home="{minx:.1f} {miny:.1f} {VW:.1f} {VH:.1f}" role="img" aria-labelledby="omSvgTitle" focusable="false">',
       '<title id="omSvgTitle">An office floor seen from above at an angle, with six rooms: manager\'s office, accounting, file room, break room, sales and marketing, and front desk</title>',
       f'<g class="om-slab">{slab}</g>']
hits_css, data = [], {}
FLOOR = {"manager": "#121c16", "accounting": "#0f1913", "files": "#111a15", "training": "#131d17", "sales": "#101914", "front": "#141f18"}
order = sorted(ROOMS, key=lambda r: (r[2] + r[3], r[2]))
for rid, name, x0, y0 in order:
    fl = [P(x0, y0), P(x0 + W, y0), P(x0 + W, y0 + D), P(x0, y0 + D)]
    out.append(f'<g class="om-room" data-room="{rid}">')
    out.append(poly(fl, "#000", "om-shadow"))
    out.append('<g class="om-lift">')
    out.append(poly(fl, FLOOR[rid], "om-floor"))
    mine = sorted([s for s in shapes if s[0] == rid], key=lambda s: s[1])
    out.append('<g class="om-walls">' + "".join(s[2] for s in mine if s[3] == "wall") + "</g>")
    out.append('<g class="om-props">' + "".join(f'<g class="om-prop">{s[2]}</g>' for s in mine if s[3] == "base")
               + '<g class="om-prop om-detail">' + "".join(s[2] for s in mine if s[3] == "detail") + "</g></g>")
    out.append('<g class="om-fx">' + "".join(s[2] for s in mine if s[3] == "fx") + "</g>")
    out.append(poly(fl, "none", "om-edge"))
    out.append("</g></g>")
    # hit area: the floor diamond plus the wall height above its back edges, as a % of the drawing
    hp = [P(x0, y0, 0), P(x0 + W, y0, 0), P(x0 + W, y0 + D, 0), P(x0, y0 + D, 0)]
    bx0 = min(p[0] for p in hp); bx1 = max(p[0] for p in hp); by0 = min(p[1] for p in hp); by1 = max(p[1] for p in hp)
    cl = ", ".join(f"{(px - bx0) / (bx1 - bx0) * 100:.2f}% {(py - by0) / (by1 - by0) * 100:.2f}%" for px, py in hp)
    L, T, Wp, Hp = (bx0 - minx) / VW * 100, (by0 - miny) / VH * 100, (bx1 - bx0) / VW * 100, (by1 - by0) / VH * 100
    cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
    lx, ly = P(x0 + W / 2, y0 + D / 2, 0)
    hits_css.append(f".om-hit--{rid} {{ left: {L:.2f}%; top: {T:.2f}%; width: {Wp:.2f}%; height: {Hp:.2f}%; clip-path: polygon({cl}); }}")
    hits_css.append(f".om-tag--{rid} {{ left: {(lx - minx) / VW * 100:.2f}%; top: {(by0 - miny) / VH * 100 + 2:.2f}%; }}")
    data[rid] = dict(cx=(cx - minx) / VW, cy=(cy - miny) / VH, w=(bx1 - bx0) / VW, h=(by1 - by0) / VH)
out.append("</svg>")

open(os.path.join(OUT, "drawing.svg.html"), "w").write("\n".join(out))
open(os.path.join(OUT, "hits.css"), "w").write(
    f"/* generated by office_gen.py: hit areas and tag positions match the drawing (viewBox {VW:.0f} x {VH:.0f}) */\n"
    f".om-stage {{ --om-ar: {VW / VH:.4f}; aspect-ratio: {VW:.1f} / {VH:.1f}; }}\n" + "\n".join(hits_css) + "\n")
import json
open(os.path.join(OUT, "data.json"), "w").write(json.dumps(data))
print("viewBox", round(VW), round(VH), "shapes", len(shapes))
print(json.dumps({k: {a: round(b, 3) for a, b in v.items()} for k, v in data.items()}))
