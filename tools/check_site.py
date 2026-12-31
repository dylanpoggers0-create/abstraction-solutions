"""Site checks that run on every push (GitHub Actions: .github/workflows/site-checks.yml). Run locally: python3 tools/check_site.py
Checks: every page has a Content-Security-Policy, admin/order pages forbid inline scripts, every JavaScript file and
inline script parses, every JSON file and JSON-LD block parses, and every local link/src points at a file that exists.
Prints one line per problem (file:line: problem) so failures are easy to find and fix."""
import json, os, re, subprocess, sys, tempfile
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {".git", "node_modules", "hydro-cart", "chat-index"}
problems = []

def rel(p): return os.path.relpath(p, ROOT)
def js_error(stderr):
    lines = [l for l in stderr.strip().splitlines() if l.strip()]
    hit = [l for l in lines if "Error" in l and not l.startswith("Node.js")]
    where = [l for l in lines if re.search(r":\d+$", l)]
    return ((where[0].rsplit(":", 1)[-1] + ": ") if where else "") + (hit[0] if hit else (lines[-1] if lines else "?"))
def bad(path, line, msg): problems.append(f"{rel(path)}:{line}: {msg}")

def node_check(code, where, line):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f: f.write(code); tmp = f.name
    r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True); os.unlink(tmp)
    if r.returncode: bad(where, line, "inline script, line " + js_error(r.stderr))

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True); self.path = path; self.csp = None; self.links = []; self.scripts = []; self._in = None
    def handle_starttag(self, tag, attrs):
        a = dict(attrs); line = self.getpos()[0]
        if tag == "meta" and (a.get("http-equiv") or "").lower() == "content-security-policy": self.csp = a.get("content", "")
        for k in ("href", "src", "poster", "data-poster"):
            if a.get(k): self.links.append((a[k], line))
        if tag == "script" and not a.get("src"): self._in = [a.get("type") or "", line, ""]
    def handle_data(self, d):
        if self._in is not None: self._in[2] += d
    def handle_endtag(self, tag):
        if tag == "script" and self._in is not None: self.scripts.append(tuple(self._in)); self._in = None

for dirpath, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
    for name in files:
        path = os.path.join(dirpath, name)
        if name.endswith(".js"):
            r = subprocess.run(["node", "--check", path], capture_output=True, text=True)
            if r.returncode: bad(path, 1, "JavaScript, line " + js_error(r.stderr))
        elif name.endswith(".json"):
            try: json.load(open(path, encoding="utf-8"))
            except Exception as e: bad(path, 1, f"invalid JSON: {e}")
        elif name.endswith(".html"):
            page = Page(path); page.feed(open(path, encoding="utf-8").read())
            # *.snippet.html are fragments fetched into a page (e.g. the office tour): the page's own CSP covers them
            if (rel(path).count(os.sep) == 0 or not rel(path).startswith(("videos", "tools"))) and not name.endswith(".snippet.html"):
                if page.csp is None: bad(path, 1, "no Content-Security-Policy meta tag")
            ss = (page.csp or "").split("script-src")[1].split(";")[0] if page.csp and "script-src" in page.csp else ""
            if page.csp is not None and "'unsafe-inline'" in ss:
                bad(path, 1, "script-src allows 'unsafe-inline' (run: python3 tools/strict_csp.py)")
            for typ, line, code in page.scripts:
                if typ == "application/ld+json":
                    try: json.loads(code)
                    except Exception as e: bad(path, line, f"invalid JSON-LD: {e}")
                elif typ in ("", "text/javascript", "module"):
                    if code.strip() != 'if (window.top !== window.self) document.documentElement.style.visibility = "hidden";':
                        bad(path, line, "inline <script> will be blocked by the security policy (run: python3 tools/strict_csp.py)")
                    node_check(code, path, line)
            for url, line in page.links:
                u = urlparse(url)
                if u.scheme or url.startswith(("#", "//", "mailto:", "tel:", "data:", "javascript:")) or "{" in url: continue
                target = unquote(u.path)
                if not target: continue
                full = os.path.join(ROOT, target.lstrip("/")) if target.startswith("/") else os.path.normpath(os.path.join(dirpath, target))
                if os.path.isdir(full): full = os.path.join(full, "index.html")
                if not os.path.exists(full): bad(path, line, f"broken link: {url}")

summary = os.environ.get("GITHUB_STEP_SUMMARY")
# condensed copies (tools/minify.py): they must exist; if one is older than its source, say so
# (GitHub rebuilds them automatically after a push, so this is a note, not a failure)
import hashlib
import glob as _glob
_page_css = sorted(os.path.relpath(f, ROOT) for f in _glob.glob(os.path.join(ROOT, "**", "*.page*.css"), recursive=True) if ".min." not in f)
for src in ["style.css", "nav.js", "chat.js", "ux.js", "float.js", "feel.js", "gideon.js", "account.js", "rewards.js"] + _page_css:
    base, ext = os.path.splitext(src); mn = os.path.join(ROOT, base + ".min" + ext)
    if not os.path.exists(mn):
        bad(mn, 1, f"missing: run python3 tools/minify.py to build it from {src}"); continue
    first = open(mn, encoding="utf-8").readline()
    want = hashlib.sha256(open(os.path.join(ROOT, src), "rb").read()).hexdigest()[:12]
    if ("src:" + want) not in first:
        print(f"note: {rel(mn)} is older than {src} (GitHub rebuilds it after the push; or run python3 tools/minify.py)")

# Lesson videos: every <video controls> on an AI Education page must be in the quote engine's video registry
# (quote-engine/education_videos.json: title, seconds, topics). That one entry is what pays its coins (rounded up to the
# next 30 s: up to 30 s = 5, 31-60 s = 10, longer = 15, once, at 100% watched) and feeds the recommendations, so adding
# a video needs no per-video code. The registry is read from a quote-engine checkout next to this repo (or
# QUOTE_ENGINE_DIR), otherwise from the live /api/rewards/config; with neither, the check is skipped with a note.
def video_registry():
    for d in [os.environ.get("QUOTE_ENGINE_DIR"), os.path.join(ROOT, "..", "quote-engine")]:
        f = d and os.path.join(d, "education_videos.json")
        if f and os.path.exists(f):
            return {k: v.get("seconds") for k, v in json.load(open(f, encoding="utf-8"))["videos"].items()}, rel(f)
    try:
        import urllib.request
        with urllib.request.urlopen("https://abstraction-quote-engine.onrender.com/api/rewards/config", timeout=20) as r:
            coins = json.load(r).get("video_coins") or {}
        return {k: (30 if c else None) for k, c in coins.items()}, "the live /api/rewards/config"
    except Exception:
        return None, None
_reg, _where = video_registry()
_lessons = []
for _dp, _ds, _fs in os.walk(os.path.join(ROOT, "services")):
    for _f in _fs:
        if _f.startswith("education") and _f.endswith(".html"):
            _p = os.path.join(_dp, _f)
            for _n, _l in enumerate(open(_p, encoding="utf-8"), 1):
                for _m in re.finditer(r"<video\b[^>]*\bcontrols\b[^>]*>", _l):
                    if "data-not-lesson" in _m.group(0): continue      # an explainer about the page, not a lesson (no coins)
                    _id = re.search(r'data-video-id="([^"]+)"', _m.group(0))
                    if not _id: bad(_p, _n, "lesson video without data-video-id: it can't earn coins or be recommended")
                    else: _lessons.append((_p, _n, _id.group(1)))
if _reg is None:
    print("note: video registry not reachable (no quote-engine checkout, no network): lesson video check skipped")
else:
    for _p, _n, _id in _lessons:
        if _id not in _reg: bad(_p, _n, f'video "{_id}" is not in the video registry ({_where}): add it with its seconds')
        elif not _reg[_id] or float(_reg[_id]) <= 0: bad(_p, _n, f'video "{_id}" has no duration in the video registry ({_where})')

# Shared blocks (tools/blocks.py): every page's copy must match the one definition
sys.path.insert(0, os.path.join(ROOT, "tools"))
import blocks as _blocks
for _f, _msg in _blocks.check():
    bad(_f, 1, _msg)

if problems:
    print("\n".join(problems)); print(f"\n{len(problems)} problem(s) found.")
    if summary: open(summary, "a").write("## Site checks failed\n\n" + "\n".join(f"- `{p}`" for p in problems) + "\n")
    sys.exit(1)
print("All site checks passed.")
if summary: open(summary, "a").write("## Site checks passed ✅\n")
