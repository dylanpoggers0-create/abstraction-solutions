"""Check that a visual change left the site's content and SEO untouched.

    python3 tools/seo_parity_check.py                 # working tree against origin/main
    python3 tools/seo_parity_check.py --base main

For every HTML page it compares the title, every <meta> tag, canonical and alternate links,
JSON-LD, the full heading outline, image alt text, every link, form fields and the visible text.
It also compares the list of pages, redirects, sitemap.xml, robots.txt, CNAME and data files.
Exits 1 and lists each difference when anything changed.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ("node_modules/", "vendor/", "tools/", "booking-worker/", ".github/")
DATA_EXT = (".json", ".xml", ".txt", ".csv", ".webmanifest")
DATA_NAMES = {"CNAME", "_redirects", "_headers", ".nojekyll"}


def git(*args: str) -> bytes:
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True).stdout


def ws(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


class Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.d = {k: [] for k in ("title", "meta", "links_head", "jsonld", "headings", "alt", "hrefs", "forms", "media")}
        self.text: list[str] = []
        self.stack: list[str] = []
        self.buf: list[str] | None = None
        self.kind = ""

    def handle_starttag(self, tag, attrs):
        a = {k: (v if v is not None else "") for k, v in attrs}
        if tag == "title":
            self.kind, self.buf = "title", []
        elif tag == "meta":
            self.d["meta"].append(sorted(a.items()))
        elif tag == "link" and a.get("rel") in ("canonical", "alternate", "icon", "apple-touch-icon", "manifest"):
            self.d["links_head"].append(sorted(a.items()))
        elif tag == "script":
            self.stack.append("script")
            if a.get("type") == "application/ld+json":
                self.kind, self.buf = "jsonld", []
            if a.get("src"):
                self.d["media"].append(("script", a["src"]))
        elif tag == "style":
            self.stack.append("style")
        elif re.fullmatch(r"h[1-6]", tag):
            self.kind, self.buf = tag, []
        elif tag == "a" and "href" in a:
            self.d["hrefs"].append(a["href"])
        elif tag in ("form", "input", "select", "textarea", "button", "option", "label"):
            self.d["forms"].append((tag, sorted(a.items())))
        if tag in ("img", "video", "source", "iframe"):
            self.d["media"].append((tag, a.get("src", ""), a.get("poster", ""), a.get("srcset", "")))
        for key in ("alt", "aria-label", "title", "placeholder"):
            if key in a:
                self.d["alt"].append((tag, key, a[key]))

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.stack:
            self.stack.pop()
        if self.buf is None:
            return
        raw = "".join(self.buf)
        if tag == "title" and self.kind == "title":
            self.d["title"].append(ws(raw))
        elif tag == "script" and self.kind == "jsonld":
            self.d["jsonld"].append(json.loads(raw))
        elif tag == self.kind:
            self.d["headings"].append((tag, ws(raw)))
        else:
            return
        self.buf = None

    def handle_data(self, data):
        if self.buf is not None:
            self.buf.append(data)
        if not self.stack:
            self.text.append(data)


def snapshot(html: str) -> dict:
    p = Page()
    p.feed(html)
    p.close()
    out = dict(p.d)
    out["text"] = ws(" ".join(p.text))
    out["redirects"] = re.findall(r"location\.(?:replace|href|assign)\s*[(=]\s*['\"][^'\"]+['\"]", html)
    return out


def tracked(path: str) -> bool:
    if path.startswith(SKIP):
        return False
    return path.endswith((".html", ".htm") + DATA_EXT) or os.path.basename(path) in DATA_NAMES


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="origin/main", help="git ref to compare against (default origin/main)")
    args = ap.parse_args()

    base_files = {f for f in git("ls-tree", "-r", "--name-only", args.base).decode().splitlines() if tracked(f)}
    now_files = {f for f in git("ls-files", "--cached", "--others", "--exclude-standard").decode().splitlines()
                 if tracked(f) and os.path.exists(os.path.join(ROOT, f))}

    problems = [f"removed: {f}" for f in sorted(base_files - now_files)]
    problems += [f"added: {f}" for f in sorted(now_files - base_files)]
    pages = data = 0
    totals = {"headings": 0, "meta": 0, "jsonld": 0, "hrefs": 0, "alt": 0, "forms": 0}
    for f in sorted(base_files & now_files):
        old = git("show", f"{args.base}:{f}")
        with open(os.path.join(ROOT, f), "rb") as fh:
            new = fh.read()
        if f.endswith((".html", ".htm")):
            pages += 1
            a = snapshot(old.decode("utf-8", "replace"))
            b = snapshot(new.decode("utf-8", "replace"))
            for k in totals:
                totals[k] += len(b[k])
            for k in a:
                if a[k] != b[k]:
                    problems.append(f"{f}: {k} changed")
        else:
            data += 1
            if old != new:
                problems.append(f"{f}: content changed")

    print(f"Compared with {args.base}: {pages} HTML pages and {data} data/route files")
    print("  " + ", ".join(f"{v} {k}" for k, v in totals.items()))
    for p in problems:
        print("  DIFF " + p)
    print("PASS: no content, SEO or URL changes" if not problems else f"FAIL: {len(problems)} difference(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
