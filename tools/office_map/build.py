"""The office tour's text and shared pieces, from one room list (ROOMS below). Run from the repo root:
    python3 tools/office_map/drawing.py   # only if the drawing changed
    python3 tools/office_map/build.py
    python3 tools/minify.py
Writes office-map.snippet.html (the map, hit areas, tags and room cards), the room list in office.html (between the
GENERATED ROOMS markers; the rest of office.html is edited by hand), and the generated tail of office-map.page.css."""
import html, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
import sys
sys.path.insert(0, os.path.dirname(HERE))
from blocks import CLARIFIER as CLAR   # the shared wording (tools/blocks.py)
SVG = open(os.path.join(HERE, "drawing.svg.html")).read()
HITS = open(os.path.join(HERE, "hits.css")).read()
TEL = '<p class="om-call">Request a visit from our AI receptionist: <a href="tel:+19012037209">(901) 203-7209</a>. Dylan confirms by email.</p>'

# id, name, short tag line, problem (<= 12 words), 3 tools (2-5 words), example (<= 15 words), extra
ROOMS = [
    ("front", "Front desk", "Calls and booking",
     "Missed calls and slow booking eat into your day.",
     ["AI phone receptionist", "Website chatbot", "Auto-booking"],
     "Voicemails become short call summaries and meetings already on your calendar.", TEL),
    ("files", "File room", "Files and email",
     "Scattered files, messy spreadsheets and an inbox that never empties.",
     ["Data cleanup", "Document reading (OCR)", "Email sorting and drafts"],
     "Scanned forms land in one spreadsheet, ready for you to check.", ""),
    ("sales", "Sales and marketing", "Follow-ups and posts",
     "Follow-ups slip, and every post starts from a blank page.",
     ["Follow-up reminders", "CRM updates", "Social post drafts"],
     "Each post starts as a draft that only needs your edits.", ""),
    ("accounting", "Accounting", "Receipts and reports",
     "Receipts, invoices and reports typed in by hand.",
     ["Invoice and receipt reading", "Reports by department", "Self-updating dashboards"],
     "Month-end receipts arrive as a list that's already filled in.", ""),
    ("manager", "Manager's office", "Plans and numbers",
     "Planning next month without a clear view of the numbers.",
     ["Sales forecasts", "Pricing models", "KPI dashboard"],
     "One page shows the trend before your planning meeting.", ""),
    ("training", "Break room and training", "Safe, useful AI",
     "Your team is curious about AI but unsure what's safe.",
     ["Plain-English workshops", "Lunch-and-learns", "Safe-use basics"],
     "Your team learns the safe, useful basics together in one session.",
     '<p class="om-call"><a href="/services/education.html">Free AI lessons</a></p>'),
]

for r in ROOMS:   # keep to the word budget (name + problem + tools + example <= ~45)
    n = sum(len(t.split()) for t in [r[1], r[3], r[5]] + r[4])
    assert len(r[3].split()) <= 12 and len(r[5].split()) <= 15 and n <= 46, (r[0], n)


def card_inner(r, cta_href, book_attr="", title_tag="h3", title_id=""):
    rid, name, short, problem, tools, example, extra = r
    chips = "".join(f"<li>{html.escape(t, quote=False)}</li>" for t in tools)
    tid = f' id="{title_id}"' if title_id else ""
    return (f'<{title_tag} class="om-card-title"{tid}>{name}</{title_tag}>'
            f'<p class="om-card-task">{html.escape(problem, quote=False)}</p>'
            f'<ul class="om-chips" aria-label="What could help">{chips}</ul>'
            f'<p class="om-saved"><span class="om-saved-k">Example:</span> {html.escape(example, quote=False)}</p>'
            f'{extra}'
            f'<div class="ff-cta om-card-cta"><a class="pill primary" href="{cta_href}"{book_attr}>Book a free consultation</a>'
            f'<p class="ff-clarifier">{CLAR}</p></div>')


# ---------------- the shared snippet (fetched by office-map.page.js into each [data-office-map]) ----------------
hits = "\n".join(
    f'    <button type="button" class="om-hit om-hit--{r[0]}" data-room="{r[0]}" aria-expanded="false" aria-label="{html.escape(r[1])}: {html.escape(r[2][0].lower() + r[2][1:])}"></button>'
    for r in ROOMS)
tags = "\n".join(f'    <span class="om-tag om-tag--{r[0]}" data-room="{r[0]}"><strong>{r[1]}</strong><span>{r[2]}</span></span>' for r in ROOMS)
templates = "\n".join(f'<template data-room="{r[0]}">{card_inner(r, "/consult.html#book")}</template>' for r in ROOMS)
snippet = f"""<!-- The office tour, shared by office.html, index.html and services/automation.html.
     office-map.page.js fetches this file and fills each <section data-office-map>. Generated: edit the room list in the
     generator, not this file by hand. Links are root-relative so they work from any folder. -->
<div class="om-stage" data-state="floor">
  <div class="om-bob">
{SVG}
  </div>
  <div class="om-hits" role="group" aria-label="Rooms">
{hits}
  </div>
  <div class="om-tags" aria-hidden="true">
{tags}
  </div>
  <span class="om-chip" aria-hidden="true">Tap a room</span>
  <button type="button" class="pill om-back" hidden>Back to the office</button>
  <div class="om-card" role="dialog" aria-modal="false" hidden></div>
</div>
{templates}
"""
open("office-map.snippet.html", "w", encoding="utf-8").write(snippet)

# ---------------- office.html: only the room list (the plain version shown without JavaScript) ----------------
cards = "\n".join(f'            <article class="om-card om-list-card" id="room-{r[0]}">{card_inner(r, "consult.html#book")}</article>' for r in ROOMS)
page = open("office.html", encoding="utf-8").read()
A, B = "<!-- GENERATED ROOMS (tools/office_map/build.py) -->", "<!-- /GENERATED ROOMS -->"
if A not in page or B not in page:
    raise SystemExit("office.html: the GENERATED ROOMS markers are missing")
page = page[:page.index(A) + len(A)] + "\n" + cards + "\n            " + page[page.index(B):]
open("office.html", "w", encoding="utf-8").write(page)

# the generated part of the stylesheet: hit areas and tag positions that match the drawing
css = open("office-map.page.css", encoding="utf-8").read()
marker = "/* ---------- generated: room hit areas and tag positions"
head_css = css.split(marker)[0] if marker in css else css
open("office-map.page.css", "w", encoding="utf-8").write(
    head_css.rstrip() + "\n\n" + marker + " (tools/office_map; keep in step with the drawing) ---------- */\n" + HITS)
print("office-map.snippet.html, office.html room list and office-map.page.css tail written")
for r in ROOMS:
    print(" ", r[0], sum(len(t.split()) for t in [r[1], r[3], r[5]] + r[4]), "words")
