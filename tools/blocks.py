"""Shared page blocks: text that appears on many pages is written once here and stamped into each page.

A page marks where a block goes:
    <!-- block:book-end -->
    ...anything (replaced)...
    <!-- /block -->
Run `python3 tools/blocks.py` after editing a block below to update every page. tools/check_site.py fails if a page's
copy doesn't match (it calls check()). tools/office_map/build.py uses CLARIFIER for the room cards.
Links are root-relative (/consult.html...) so the same block works in every folder."""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PHONE, TEL = "(901) 203-7209", "tel:+19012037209"
EMAIL = "dylanpogue@abstraction-solutions.com"
CLARIFIER = "The visit is free. Designing solutions around your workflows is billed by the hour, and I'll email the rate before it starts."
CLARIFIER_ES = ("La visita es gratuita. Diseñar soluciones a partir de sus procesos se cobra por hora, y le envío la tarifa por "
                "correo electrónico antes de empezar.")
MAILTO_ES = ("mailto:dylanpogue@abstraction-solutions.com?subject=Solicitud%20de%20consulta%20gratuita&body=Hola%20Dylan%2C%0A%0A"
             "Nombre%3A%0AOrganizaci%C3%B3n%3A%0AEn%20qu%C3%A9%20necesito%20ayuda%3A%0ACiudad%3A%0A%C2%BFEn%20persona%20en%20"
             "Memphis%20o%20Gainesville%2C%20por%20tel%C3%A9fono%2C%20o%20por%20Google%20Meet%3F%0A")

BLOCKS = {
    # the closing call to action at the bottom of most English pages
    "book-end": [
        '<a class="pill primary" href="/consult.html#book">Book a free consultation</a>',
        f'<a class="pill" href="{TEL}">Call {PHONE}</a>',
        f'<p class="ff-clarifier">{CLARIFIER}</p>',
        '<a class="ww-phone" href="/order.html">Get a free instant estimate</a>',
        f'<a class="ww-email" href="mailto:{EMAIL}">{EMAIL}</a>',
    ],
    # the same, on the Spanish pages (the booking form is English-only for now, so it's email or phone)
    "book-end-es": [
        f'<a class="pill primary" href="{MAILTO_ES}">Solicitar una consulta gratuita</a>',
        f'<a class="pill" href="{TEL}">Llamar al {PHONE}</a>',
        f'<p class="ff-clarifier">{CLARIFIER_ES}</p>',
        f'<a class="ww-phone" href="{TEL}">Llame o agende una cita: {PHONE}</a>',
        f'<a class="ww-email" href="mailto:{EMAIL}">{EMAIL}</a>',
    ],
    "clarifier": [f'<p class="ff-clarifier">{CLARIFIER}</p>'],
    "clarifier-es": [f'<p class="ff-clarifier">{CLARIFIER_ES}</p>'],
}

MARK = re.compile(r'([ \t]*)<!-- block:([a-z0-9-]+) -->\n.*?<!-- /block -->', re.S)


def pages():
    for f in glob.glob(os.path.join(ROOT, "**", "*.html"), recursive=True):
        if not any(p in f for p in ("node_modules", "/.git/", "hydro-cart")):
            yield f


def render(text):
    def rep(m):
        ind, name = m.group(1), m.group(2)
        if name not in BLOCKS:
            raise KeyError(name)
        body = "".join(f"{ind}{line}\n" for line in BLOCKS[name])
        return f"{ind}<!-- block:{name} -->\n{body}{ind}<!-- /block -->"
    return MARK.sub(rep, text)


def check():
    """[(file, problem)] for pages whose blocks are out of date or unknown."""
    out = []
    for f in pages():
        s = open(f, encoding="utf-8").read()
        if "<!-- block:" not in s:
            continue
        try:
            if render(s) != s:
                out.append((f, "a shared block is out of date: run python3 tools/blocks.py"))
        except KeyError as e:
            out.append((f, f"unknown shared block {e}"))
    return out


def main():
    n = 0
    for f in pages():
        s = open(f, encoding="utf-8").read()
        if "<!-- block:" not in s:
            continue
        new = render(s)
        if new != s:
            open(f, "w", encoding="utf-8").write(new)
            n += 1
            print("updated", os.path.relpath(f, ROOT))
    print(f"{n} page(s) updated")


if __name__ == "__main__":
    sys.exit(main())
