"""Point the booking form at the deployed booking backend.

consult.html names the backend's address twice, and both must match: in the page's Content-Security-Policy (so the
browser may call it and show its satellite picture) and in the form's data-api attribute. After the first
`npx wrangler deploy` (see booking-worker/README.md), run:

    python3 tools/set_booking_api.py https://abstraction-booking.<your-subdomain>.workers.dev

then `python3 tools/check_site.py`, and commit. Run it again with the new address if the Worker ever moves.
"""
import re
import sys

PAGE = "consult.html"


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    url = sys.argv[1].rstrip("/")
    if not re.fullmatch(r"https://[a-z0-9-]+(\.[a-z0-9-]+)+", url):
        sys.exit("Give just the https:// origin, with no path, for example https://abstraction-booking.dylan.workers.dev")
    html = open(PAGE, encoding="utf-8").read()
    csp = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', html)
    old = re.search(r'<form class="bk-form" data-api="([^"]+)"', html)
    if not csp or not old:
        sys.exit("Couldn't find the CSP or the booking form in consult.html")
    before = old.group(1)
    if before not in csp.group(1):
        sys.exit("The CSP and the form disagree already; fix consult.html by hand first")
    new_csp = csp.group(0).replace(before, url)
    html = html.replace(csp.group(0), new_csp).replace(f'data-api="{before}"', f'data-api="{url}"')
    open(PAGE, "w", encoding="utf-8").write(html)
    print(f"consult.html: booking backend {before} -> {url} (CSP connect-src and img-src, and the form)")


if __name__ == "__main__":
    main()
