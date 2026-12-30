// Clickjacking guard: GitHub Pages can't send the X-Frame-Options / frame-ancestors headers, so pages
// refuse to be shown inside another website's frame (where hidden buttons could trick visitors into clicks).
if (window.top !== window.self) {
  let sameSite = false;
  try { sameSite = window.top.location.origin === location.origin; } catch (e) {}
  if (!sameSite) {
    document.documentElement.style.visibility = 'hidden';
    try { window.top.location = location.href; } catch (e) {}   // a sandboxed frame can't do this; the page stays hidden
  }
}

// The business phone (an AI receptionist answers it and can book free consultations). Shown in the footer and chat.
const PHONE = '(901) 203-7209', PHONE_TEL = '+19012037209';

// Bad connection: a request on a weak signal can hang forever with the button stuck on "Sending...".
// Every request to our server without its own time limit gets one (60 s: long enough for the free server to
// wake up), so it fails, the page shows its "couldn't reach us" message, and what was typed stays on the page.
// Other sites' downloads (the chat's AI model, Stripe) keep their own timing.
if (window.fetch && window.AbortSignal && AbortSignal.timeout && !window.fetch.__timed) {
  const plainFetch = window.fetch;
  window.fetch = function (resource, options) {
    const url = String(resource && resource.url || resource);
    const ours = url.indexOf('abstraction-quote-engine.onrender.com') >= 0 || !/^[a-z]+:/i.test(url) || url.indexOf(location.origin) === 0;
    if (!ours || (options && options.signal)) return plainFetch.call(this, resource, options);
    return plainFetch.call(this, resource, Object.assign({}, options, { signal: AbortSignal.timeout(60000) }));
  };
  window.fetch.__timed = true;
}

// Always use the secure address: the quote engine only answers https://abstraction-solutions.com,
// so a page opened as http:// would say "offline" even when everything is up.
// Tries once per visit, so if the https address ever sends people back to http (a hosting setting),
// visitors stay on the page instead of bouncing back and forth.
if (location.protocol === 'http:' && /(^|\.)abstraction-solutions\.com$/.test(location.hostname)) {
  let triedHttps = false;
  try { triedHttps = sessionStorage.getItem('triedHttps') === '1'; sessionStorage.setItem('triedHttps', '1'); } catch (e) {}
  if (!triedHttps) location.replace('https://' + location.host + location.pathname + location.search + location.hash);
}

/* =========================================================
   nav.js — builds the header, Menu tab and side nav on EVERY page.

   Each page needs, right after <body>:
       <div id="site-nav"></div>
       <script src="nav.min.js"></script>   (the condensed copy; tools/minify.py builds it from this file)
   and says which page it is on the <body> tag:
       <body data-page="services">

   TO ADD A PAGE: add one line to PAGES below. Every page's menu updates.
   ========================================================= */

// Little icon drawings (SVG paths). Add your own here if you need more.
const ICONS = {
    home:     '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    services: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    contact:  '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
    menu:     '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
    close:    '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    account:  '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3.2"/><path d="M6.2 18.4a7 7 0 0 1 11.6 0"/>',
    about:    '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    order:    '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
    admin:    '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    roi:      '<line x1="4" y1="20" x2="20" y2="20"/><rect x="5" y="12" width="3" height="8"/><rect x="10.5" y="8" width="3" height="12"/><rect x="16" y="4" width="3" height="16"/>',
    cases:    '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="2" y1="13" x2="22" y2="13"/>',
    privacy:  '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    returns:  '<polyline points="1 4 1 10 7 10"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10"/>',
    terms:    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/>',
    changelog: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    memphis:  '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    office:   '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    clubs:    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
};

// Signed in? (the sign-in the Order page and account.js save in this browser). Read now so the
// "Sign in" / "Account" button is right from the first paint; account.js keeps it up to date.
const ACCOUNT_LABEL = (function () {
    try {
        const a = JSON.parse(localStorage.getItem('asAccount') || 'null');
        return a && a.expires * 1000 > Date.now() ? 'Account' : 'Sign in';
    } catch (e) { return 'Sign in'; }
})();
// Signed in: your coin balance is joined to the Account button, one pill (account.js keeps it up to date).
// The last number seen in this browser shows straight away, so nothing jumps when the real one arrives.
const COINS = (function () {
    if (ACCOUNT_LABEL !== 'Account') return null;
    document.documentElement.classList.add('has-coins');     // the title leaves room for the coin button
    try {
        const a = JSON.parse(localStorage.getItem('asAccount')), c = JSON.parse(localStorage.getItem('asCoins') || 'null');
        return c && c.u === a.email ? String(c.b) : '0';
    } catch (e) { return '0'; }
})();

// The menu. "id" must match data-page="..." on that page's <body>.
// hrefs are relative to the main site folder (nav.js adds BASE in front of each one).
const PAGES = [
    { id: 'home',     label: 'Home',     href: '',                   icon: 'home' },     // '' = the main page (abstraction-solutions.com/)
    { id: 'services', label: 'Services', href: 'services.html',      icon: 'services' },
    { id: 'consult',  label: 'Work With Me', href: 'consult.html',   icon: 'about' },   // Learn, Consult or Build
    { id: 'office',   label: 'Office Tour', href: 'office.html',     icon: 'office' },  // click a room, see what AI could take off it
    // hidden: Case Studies now lives at the bottom of the Order page, ROI on the homepage
    { id: 'cases',    label: 'Case Studies', href: 'order.html#case-studies', icon: 'cases', hidden: true },
    { id: 'roi',      label: 'ROI Calculator', href: 'roi.html',        icon: 'roi', hidden: true },
    { id: 'about',    label: 'About Us', href: 'aboutus.html',       icon: 'about' },
    { id: 'order',    label: 'Order',    href: 'order.html',         icon: 'order' },
    { id: 'contact',  label: 'Contact',  href: '#contact',           icon: 'contact' },  // = abstraction-solutions.com/#contact

    // group: 'legal' puts these under their own small LEGAL heading in the menu
    { id: 'privacy',  label: 'Privacy Policy',    href: 'privacy.html', icon: 'privacy', group: 'legal' },
    { id: 'returns',  label: 'Returns & Refunds', href: 'returns.html', icon: 'returns', group: 'legal' },
    { id: 'terms',    label: 'Terms of Service',  href: 'terms.html',   icon: 'terms',   group: 'legal' },
    { id: 'dpa',      label: 'Data Processing (DPA)', href: 'dpa.html', icon: 'terms', group: 'legal', hidden: true },

    // hidden: true = not in the menu (linked from the footer), but still named correctly as the current page
    { id: 'changelog', label: 'Page history', href: 'changelog.html', icon: 'changelog', hidden: true },   // linked only from admin.html
    { id: 'give',      label: 'Give',      href: 'give.html',      icon: 'about',     hidden: true },   // charities we support (footer link only)
    { id: 'recipes',   label: 'Automation Recipes', href: 'recipes/', icon: 'services', hidden: true },
    { id: 'playground', label: 'Playground', href: 'services/education/playground.html', icon: 'services', hidden: true },   // under AI Education in the Services menu (ux.js)
    { id: 'hydrocart', label: 'HydroCart', href: 'hydrocart.html', icon: 'services', hidden: true },
    // plain-English guide pages (linked from the footer and the home page, not the menu)
    { id: 'memphis-ai',     label: 'AI consulting in Memphis',     href: 'ai-consulting-memphis.html',     icon: 'about', hidden: true },
    { id: 'gainesville-ai', label: 'AI consulting in Gainesville', href: 'ai-consulting-gainesville.html', icon: 'about', hidden: true },
    { id: 'nonprofits-ai',  label: 'AI for nonprofits',            href: 'ai-for-nonprofits.html',         icon: 'about', hidden: true },
    { id: 'private-ai',     label: 'Private AI tools',             href: 'private-ai-tools.html',          icon: 'services', hidden: true },
    { id: 'ai-questions',   label: 'AI questions',                 href: 'ai-questions.html',              icon: 'about', hidden: true }
];

// The folder nav.js lives in (your main site folder). Putting BASE in front of
// links and images makes them work from pages inside subfolders too.
// Where the site's files are, taken from this script's own address. It's checked before use, because the menu and
// footer are built as HTML text: an address with quotes or angle brackets in it can never become markup.
const BASE = (function () {
    const base = document.currentScript.src.replace(/nav(\.min)?\.js.*$/, '');   // nav.js or its condensed copy nav.min.js
    return /^https?:\/\/[^\s"'<>`]+\/$/.test(base) ? base : '/';
})();

/* ---------------------------------------------------------
   FREE NEWSLETTER (email only, every 2 weeks)
   1. Make a free account at buttondown.com
   2. Put your Buttondown username between the quotes below (it's public, not a secret).
      Leave it empty and the signup forms stay hidden.
   Any element with data-newsletter gets a signup form (the homepage has one, and so does the footer).
   --------------------------------------------------------- */
const NEWSLETTER_BUTTONDOWN = '';

function fillNewsletters() {
    if (!NEWSLETTER_BUTTONDOWN) return;
    if (!document.getElementById('nl-css')) {
        const css = document.createElement('style');
        css.id = 'nl-css';
        css.textContent =
            '.nl{max-width:560px;margin:0 auto;text-align:center}' +
            '.nl h3{margin:0 0 6px;color:#1a1a18;font-size:1.1rem}' +
            '.nl p{margin:0 auto 14px;color:var(--text-muted,#9aa69c);max-width:none}' +
            '.nl form{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}' +
            '.nl input{flex:1 1 220px;max-width:320px;padding:12px 16px;border-radius:50px;border:1px solid var(--line,#1e2a20);' +
                'background:var(--panel,#0b100c);color:#1a1a18;font:inherit}' +
            '.nl input:focus{outline:none;border-color:var(--green,#7ee96f)}' +
            '.nl button{padding:12px 22px;border-radius:50px;border:1px solid var(--green,#7ee96f);background:var(--green,#7ee96f);' +
                'color:#061006;font:inherit;font-weight:bold;cursor:pointer}' +
            '.nl .nl-thanks{color:var(--green-text,#0b6614);font-weight:bold;margin:0}' +
            '.nl .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}';
        document.head.appendChild(css);
    }
    document.querySelectorAll('[data-newsletter]').forEach(function (box, i) {
        if (box.dataset.ready) return;
        box.dataset.ready = '1';
        box.hidden = false;
        const user = encodeURIComponent(NEWSLETTER_BUTTONDOWN);
        const id = 'nl-email-' + i;
        const frame = 'nl-frame-' + i;
        box.innerHTML =
            '<div class="nl">' +
                '<h3>Get our progress updates</h3>' +
                '<p>A free email every 2 weeks with what Abstraction Solutions is building. Unsubscribe any time.</p>' +
                '<form action="https://buttondown.com/api/emails/embed-subscribe/' + user + '" method="post" target="' + frame + '">' +
                    '<label class="sr" for="' + id + '">Email address</label>' +
                    '<input id="' + id + '" type="email" name="email" required maxlength="200" autocomplete="email" placeholder="you@example.com">' +
                    '<button type="submit">Subscribe</button>' +
                '</form>' +
                '<iframe name="' + frame + '" title="Newsletter signup" hidden></iframe>' +
            '</div>';
        const form = box.querySelector('form');
        let sent = false;
        form.addEventListener('submit', function () {
            sent = true;
            window.trackEvent && trackEvent('newsletter-signup');
        });
        // Buttondown answers inside the hidden frame; when it loads after a submit, show the thank-you
        box.querySelector('iframe').addEventListener('load', function () {
            if (!sent) return;
            form.outerHTML = '<p class="nl-thanks" role="status">Thanks! Check your inbox to confirm your subscription.</p>';
        });
    });
}
// Spanish pages (/es/): Spanish labels; Home and Work With Me go to the Spanish pages, everything else stays on the
// English page (marked "en inglés"). Hrefs still start from the site root (BASE), so nothing resolves under /es/.
const IS_ES = /^\/es(\/|$)/.test(location.pathname);
if (IS_ES) {
    const ES = {
        home: ['Inicio', 'es/'], consult: ['Trabaje conmigo', 'es/consult.html'], contact: ['Contacto', 'es/#contacto'],
        services: ['Servicios (en inglés)'], office: ['Recorrido por la oficina (en inglés)'], about: ['Sobre nosotros (en inglés)'],
        order: ['Pedidos (en inglés)'], privacy: ['Política de privacidad (en inglés)'], returns: ['Devoluciones y reembolsos (en inglés)'],
        terms: ['Términos del servicio (en inglés)'], dpa: ['Tratamiento de datos (en inglés)']
    };
    PAGES.forEach(function (p) { const t = ES[p.id]; if (t) { p.label = t[0]; if (t[1]) p.href = t[1]; } });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fillNewsletters);
else fillNewsletters();

function svg(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
}

// Which page are we on? (falls back to Home if a page forgets data-page)
const currentId = document.body.dataset.page || 'home';
const current = PAGES.find(function (p) { return p.id === currentId; }) || PAGES[0];

// One link per page; the current one gets class="active" (turns green)
function navLink(p) {
    const active = p.id === current.id ? ' class="active" aria-current="page"' : '';
    return '<a href="' + BASE + p.href + '"' + active + '>' + svg(p.icon) + p.label + '</a>';
}
const links = PAGES.filter(function (p) { return !p.group && !p.hidden; }).map(navLink).join('') +
    '<small style="margin-top:14px">Legal</small>' +
    PAGES.filter(function (p) { return p.group === 'legal'; }).map(navLink).join('');

document.getElementById('site-nav').innerHTML =
    // hidden checkbox that remembers open/closed (must come first)
    '<input type="checkbox" id="nav-toggle" class="nav-check" aria-label="Open menu">' +

    // the title at the top: logo + name, takes you to the home page
    '<div class="header-wrapper">' +
        '<a href="' + BASE + '" class="header-container" title="Home" aria-label="Abstraction Solutions home">' +
            '<span class="brand-box">' +
                '<span class="brand-name">Abstraction Solutions</span>' +
                '<img src="' + BASE + 'logo-small.jpg" alt="">' +
            '</span>' +
        '</a>' +
    '</div>' +

    // Menu button (top right; bottom left on phones) — opens the nav
    '<label for="nav-toggle" class="side-tab" title="Open menu">' + svg('menu') + '<span>Menu</span></label>' +

    // Sign in / your account, next to Menu (account.js opens the panel; without JS it's a link to the Order page's sign-in)
    '<a href="' + BASE + 'order.html#signIn" class="acct-tab" data-account-open="login" aria-label="Sign in or sign up">' +
        svg('account') + '<span class="acct-initial" hidden></span><span data-account-label>' + ACCOUNT_LABEL + '</span></a>' +

    // your coins (signed in only): opens the Rewards panel (rewards.js); without JS, the Education page
    '<a href="' + BASE + 'services/education.html#rewards" class="coin-tab" data-rewards-open' + (COINS === null ? ' hidden' : '') +
        ' aria-label="Rewards: ' + (COINS || 0) + ' coins">' +
        '<img src="' + BASE + 'assets/coin.svg" alt="" width="24" height="24" decoding="async"><span class="coin-num">' + (COINS || 0) + '</span></a>' +

    // the cart: straight to placing an order (or checking one) on the Order page
    '<a href="' + BASE + 'order.html#newOrder" class="cart-tab" aria-label="Order: place or check an order" title="Order">' + svg('order') + '</a>' +

    // the side nav itself
    '<aside class="side-nav">' +
        '<div class="side-nav-top">' +
            '<div class="side-brand">' +
                '<img src="' + BASE + 'logo-small.jpg" alt="">' +
                '<span>ABSTRACTION<br>SOLUTIONS</span>' +
            '</div>' +
            '<label for="nav-toggle" class="close-btn" title="Close menu">' + svg('close') + '</label>' +
        '</div>' +
        '<div class="current-page">' +
            '<small>CURRENT PAGE</small>' +
            '<div><span class="icon-badge">' + svg(current.icon) + '</span>' + current.label + '</div>' +
        '</div>' +
        '<a href="' + BASE + 'order.html#signIn" class="acct-side" data-account-open="signup">' +
            '<span class="icon-badge">' + svg('account') + '</span><span class="acct-initial" hidden></span>' +
            '<span data-account-label>' + ACCOUNT_LABEL + '</span></a>' +
        '<nav class="side-links"><small>PAGES</small>' + links + '</nav>' +
        '<div class="side-footer">© 2026 Abstraction Solutions</div>' +
    '</aside>' +

    // dark backdrop — clicking it closes the nav
    '<label for="nav-toggle" class="nav-overlay"></label>';

// Close the nav after clicking a link (needed for links on the same page, like Contact)
document.querySelectorAll('.side-links a').forEach(function (a) {
    a.addEventListener('click', function () {
        document.getElementById('nav-toggle').checked = false;
    });
});

/* UI upgrades (command menu, toasts, gestures, prerendering...): see ux.js.
   Page scripts can wait for it with  window.uxReady.then(function (UX) { ... })  (it loads in the background). */
window.uxReady = new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = BASE + 'ux.js';
    s.onload = function () { resolve(window.UX); };
    s.onerror = reject;
    document.head.appendChild(s);
});
window.uxReady.catch(function () {});

/* The floating look and gentle movement on every page: see float.js (styles at the end of style.css). */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'float.js';
    document.head.appendChild(s);
})();

/* How the site answers what you do (press, errors, progress, shortcuts): see feel.js. */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'feel.js';
    document.head.appendChild(s);
})();

/* Sign in / sign up from any page (the button next to Menu and the top of the side menu): see account.js. */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'account.js';
    document.head.appendChild(s);
})();

/* ---------------------------------------------------------
   LOOPING BACKGROUND VIDEO
   Adds the silent network animation behind every page.
   Skipped for visitors who turned on "reduce motion" on their device.
   --------------------------------------------------------- */
(function () {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const conn = navigator.connection || {};
    const slow = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');   // phones on mobile data often report "3g": they still get the loop
    const small = window.matchMedia('(max-width: 900px)').matches;

    // A still frame (22 KB) shows right away, like a saved snapshot of the screen,
    // so the page looks finished before the moving version arrives.
    const bg = document.createElement('video');
    bg.className = 'bg-loop';
    bg.poster = BASE + 'videos/ml-loop-poster.jpg';
    // muted + playsinline as attributes too: iPhones only autoplay a video that is marked muted in the page itself
    bg.muted = true; bg.defaultMuted = true; bg.setAttribute('muted', '');
    bg.loop = true;
    bg.playsInline = true; bg.setAttribute('playsinline', ''); bg.setAttribute('webkit-playsinline', '');   // no fullscreen on iPhones
    bg.setAttribute('autoplay', '');
    bg.preload = 'none';
    bg.disablePictureInPicture = true;
    bg.setAttribute('aria-hidden', 'true');
    bg.setAttribute('tabindex', '-1');
    document.body.prepend(bg);
    if (reduceMotion || slow) return;          // still frame only: no motion, nothing extra to download

    // The moving loop (gradient descent, a neural network, a classifier, clustering, a loss curve) only starts after
    // the page itself has finished loading, so it never competes with the text, pictures and buttons people came for.
    // Phones get a 720p copy (about half the size).
    function play() { const p = bg.play(); if (p && p.catch) p.catch(retry); }
    // Low Power Mode (iPhone) or Data Saver (Android) can refuse to autoplay: try again on the visitor's first touch or scroll
    let waiting = false;
    function retry() {
        if (waiting) return;
        waiting = true;
        const go = function () {
            ['touchstart', 'pointerdown', 'scroll', 'keydown'].forEach(function (t) { window.removeEventListener(t, go); });
            waiting = false;
            if (bg.paused) bg.play().catch(function () {});
        };
        ['touchstart', 'pointerdown', 'scroll', 'keydown'].forEach(function (t) { window.addEventListener(t, go, { passive: true }); });
    }
    function start() {
        bg.src = BASE + (small ? 'videos/ml-loop-720.mp4' : 'videos/ml-loop.mp4');
        bg.addEventListener('loadedmetadata', function () { try { bg.currentTime = 1; } catch (e) {} }, { once: true });   // the poster is the frame at 1s
        play();
    }
    // coming back to the tab (phones pause background video when you switch apps)
    document.addEventListener('visibilitychange', function () { if (!document.hidden && bg.src && bg.paused) play(); });
    function later() { if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2000 }); else setTimeout(start, 300); }
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
})();

/* ---------------------------------------------------------
   WAKE UP THE SERVER
   The free Render server sleeps after 15 minutes. Poking it from every page
   means it's usually awake by the time someone asks for a quote or orders.
   --------------------------------------------------------- */
(function () {
    const l = document.createElement('link');
    l.rel = 'preconnect';
    l.href = 'https://abstraction-quote-engine.onrender.com';
    l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
})();
fetch('https://abstraction-quote-engine.onrender.com/health').catch(function () {});

/* ---------------------------------------------------------
   SITE FOOTER
   Fills in the <footer> on every page (or adds one if a page has none),
   so the links and email only live here.
   --------------------------------------------------------- */
(function () {
    const css = document.createElement('style');
    css.textContent =
        '.site-footer{max-width:1000px;margin:60px auto 0;padding:34px 24px 40px;border-top:1px solid var(--line,#1e2a20);' +
            'display:flex;flex-wrap:wrap;justify-content:space-between;gap:28px;text-align:left;color:var(--text-muted,#9aa69c);font-size:.9rem}' +
        '.site-footer .f-brand{display:flex;align-items:center;gap:12px;color:#1a1a18;font-weight:bold;letter-spacing:2px;font-size:.85rem}' +
        '.site-footer .f-brand img{width:34px;height:34px;border-radius:8px}' +
        '.site-footer p{margin:10px 0 0;max-width:280px;line-height:1.5}' +
        '.site-footer .f-h{margin:0 0 10px;color:var(--green-text,#0b6614);font-size:.85rem;font-weight:700;letter-spacing:0}' +
        '.site-footer ul{list-style:none;margin:0;padding:0}' +
        '.site-footer li{margin:0}' +
        '.site-footer .f-explore{columns:2;column-gap:32px}' +
        '.site-footer .f-explore li{break-inside:avoid}' +
        '.site-footer .f-legal{margin-top:22px}' +
        '.site-footer a{color:#2c2b27;text-decoration:none}' +
        '.site-footer a:hover{color:var(--green-text,#0b6614)}' +
        '.site-footer .f-copy{flex-basis:100%;padding-top:18px;border-top:1px solid var(--line,#1e2a20);font-size:.8rem;display:flex;flex-wrap:wrap;gap:8px 18px}' +
        '.site-footer .f-admin{color:var(--text-muted,#9aa69c);font-size:.8rem}' +
        '.site-footer .f-news{flex-basis:100%;padding-bottom:26px;border-bottom:1px solid var(--line,#1e2a20)}' +
        '@media(max-width:600px){.site-footer{padding-left:44px}}';
    document.head.appendChild(css);

    function link(href, text) {
        return '<li><a href="' + BASE + href + '">' + text + '</a></li>';
    }

    // newsletter signup at the top of the footer (only once NEWSLETTER_BUTTONDOWN is filled in below)
    function signup() {
        return NEWSLETTER_BUTTONDOWN ? '<div class="f-news" data-newsletter></div>' : '';
    }

    function build() {
        let footer = document.querySelector('footer');
        if (!footer) {
            footer = document.createElement('footer');
            document.body.appendChild(footer);
        }
        footer.className = 'site-footer';
        footer.innerHTML =
            signup() +
            '<div>' +
                '<div class="f-brand"><img src="' + BASE + 'logo-small.jpg" alt="">ABSTRACTION SOLUTIONS</div>' +
                '<p>AI made simple: plain-language AI education, automations and custom AI tools.</p>' +
            '</div>' +
            '<div><h2 class="f-h">Explore</h2><ul class="f-explore">' +
                link('services.html', 'Services') + link('services/education.html', 'AI Education') + link('recipes/', 'Automation Recipes') + link('aboutus.html', 'About Us') +
                link('order.html#case-studies', 'Case Studies') + link('index.html#roi', 'ROI Calculator') + link('index.html#quote', 'Free quote') + link('order.html', 'Order') +
                link('order.html#lookup', 'Check an order') + link('give.html', 'Give') +
                link('consult.html', 'Work With Me') +
            '</ul>' +
            '<h2 class="f-h f-legal">Where I work</h2><ul class="f-explore">' +
                link('ai-consulting-memphis.html', 'Memphis') + link('ai-consulting-gainesville.html', 'Gainesville') +
                link('ai-for-nonprofits.html', 'Nonprofits') + link('private-ai-tools.html', 'Private AI tools') + link('ai-questions.html', 'AI questions') +
            '</ul></div>' +
            '<div class="f-side"><h2 class="f-h">Contact</h2><ul>' +
                '<li><a href="mailto:dylanpogue@abstraction-solutions.com">dylanpogue@abstraction-solutions.com</a></li>' +
                '<li><a href="tel:' + PHONE_TEL + '">Call or book: ' + PHONE + '</a></li>' +   // fixed text, never user input
                '<li><a href="https://www.youtube.com/@abstractionsolutions" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px;margin-right:8px"><rect x="2" y="5" width="20" height="14" rx="4"/><polygon points="10,9 15.5,12 10,15" fill="currentColor" stroke="none"/></svg>@abstractionsolutions</a></li>' +
                '<li><a href="https://www.instagram.com/abstraction.solutions/" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px;margin-right:8px"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.6" cy="6.4" r="1" fill="currentColor" stroke="none"/></svg>@abstraction.solutions</a></li>' +
                '<li><a href="https://www.tiktok.com/@abstraction.soluti" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:8px"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.6 2.6 2.6 4.3 5 4.5"/></svg>@abstraction.soluti</a></li>' +
                '<li><a href="https://www.linkedin.com/company/abstraction-solutions/" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px;margin-right:8px"><rect x="2" y="2" width="20" height="20" rx="4"/><line x1="7" y1="10" x2="7" y2="17"/><circle cx="7" cy="7" r="0.8" fill="currentColor"/><path d="M11 17v-7M11 13a3 3 0 0 1 6 0v4"/></svg>LinkedIn</a></li>' +
                '<li><a href="https://www.linkedin.com/in/dylan-pogue-5543a840a" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px;margin-right:8px"><rect x="2" y="2" width="20" height="20" rx="4"/><line x1="7" y1="10" x2="7" y2="17"/><circle cx="7" cy="7" r="0.8" fill="currentColor"/><path d="M11 17v-7M11 13a3 3 0 0 1 6 0v4"/></svg>Dylan on LinkedIn</a></li>' +
            '</ul>' +
            '<h2 class="f-h f-legal">Legal</h2><ul>' +
                link('privacy.html', 'Privacy Policy') + link('returns.html', 'Returns &amp; Refunds') +
                link('terms.html', 'Terms of Service') +
                link('dpa.html', 'DPA &amp; Subprocessors') +
                '<li><button type="button" class="f-cookies" data-cookie-settings>' + (/^es\b/.test(document.documentElement.lang || '') ? 'Preferencias de cookies' : 'Cookie settings') + '</button></li>' +
            '</ul></div>' +
            '<div class="f-copy">© ' + new Date().getFullYear() + ' Abstraction Solutions · Tennessee, USA' +
                '<a class="f-admin" href="' + BASE + 'admin.html" rel="nofollow">Admin</a></div>';
        fillNewsletters();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
    else build();
})();

/* ---------------------------------------------------------
   ANALYTICS (GoatCounter: free, no cookies, no personal data)
   1. Sign up at goatcounter.com and pick a code (e.g. "abstraction")
   2. Put that code between the quotes below. Leave it empty to turn analytics off.
   Pages call trackEvent('quote-requested') etc. to count quotes, orders and payments.
   --------------------------------------------------------- */
const GOATCOUNTER_CODE = 'abstractiondp';

window.trackEvent = function (name) {
    try {
        if (window.goatcounter && window.goatcounter.count) {
            window.goatcounter.count({ path: name, title: name, event: true });
        }
    } catch (e) {}
};

// Taps that matter for landing clients, counted from one listener (no inline handlers, no personal data).
// Each event is named "<what>/<page>", e.g. "call-tap/consult", so GoatCounter shows which page brought it.
document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('a, button');
    if (!t) return;
    const page = (document.body && document.body.dataset.page) || 'page';
    const href = t.getAttribute('href') || '';
    let name = null;
    if (/^mailto:/i.test(href)) name = /Free%20consultation/i.test(href) ? 'consult-email' : 'email-tap';
    else if (/^tel:/i.test(href)) name = 'call-tap';
    else if (t.classList.contains('ff-tier')) name = 'tier-' + ((href.split('#')[1] || 'open').replace(/[^a-z]/gi, '') || 'open');
    else if (/#quote$/.test(href)) name = 'estimate-cta';
    else if (t.classList.contains('resume-photo')) name = 'resume-open';
    else if (/(^|\/)consult\.html(#|$)/.test(href)) name = 'work-with-me';
    if (name) window.trackEvent(name + '/' + page);
}, true);

/* ---------------------------------------------------------
   COOKIE CHOICE
   A bar at the bottom of the screen (full width on phones) until the visitor picks Accept or Decline.
   Accept: the GoatCounter visit counter loads. Decline: only what the site needs to work (sign-in, cart,
   saved drafts in this browser). The choice is kept in this browser; "Cookie settings" in the footer reopens it.
   --------------------------------------------------------- */
const Consent = (function () {
    const KEY = 'as-consent';
    const es = /^es\b/.test(document.documentElement.lang || '');
    const T = es ? {
        label: 'Tus opciones de cookies',
        text: 'Usamos cookies y almacenamiento similar para que este sitio funcione. Con tu permiso, también contamos visitas (sin anuncios ni rastreo entre sitios).',
        accept: 'Aceptar', decline: 'Rechazar', more: 'Política de privacidad'
    } : {
        label: 'Your cookie choices',
        text: 'We use cookies and similar storage to keep this site working. With your OK, we also count visits (no ads, no tracking across sites).',
        accept: 'Accept', decline: 'Decline', more: 'Privacy Policy'
    };
    function get() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.choice; } catch (e) { return null; } }
    function set(choice) {
        try { localStorage.setItem(KEY, JSON.stringify({ choice: choice, at: new Date().toISOString().slice(0, 10) })); } catch (e) {}
    }
    let bar = null, ro = null;
    function place() {   // the buttons along the bottom move up by the bar's height, so nothing is covered
        if (bar) document.documentElement.style.setProperty('--consent-h', Math.ceil(bar.getBoundingClientRect().height) + 'px');
    }
    function close() {
        if (!bar) return;
        const b = bar; bar = null;
        if (ro) { ro.disconnect(); ro = null; }
        b.classList.remove('is-in');
        document.documentElement.classList.remove('consent-open');
        setTimeout(function () { b.remove(); }, 260);
    }
    function choose(choice) {
        const was = get();
        set(choice); close();
        if (choice === 'all') addCounter();
        else if (was === 'all') location.reload();   // the counter already running on this page stops with a fresh page
    }
    function open(focus) {
        if (bar) return;
        bar = document.createElement('section');
        bar.className = 'consent-bar';
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', T.label);
        const p = document.createElement('p');
        p.textContent = T.text + ' ';
        const a = document.createElement('a');
        a.href = BASE + 'privacy.html';
        a.textContent = T.more;
        p.appendChild(a);
        const row = document.createElement('div');
        row.className = 'consent-actions';
        [['decline', 'essential', 'pill'], ['accept', 'all', 'pill primary']].forEach(function (x) {
            const btn = document.createElement('button');
            btn.type = 'button'; btn.className = x[2]; btn.textContent = T[x[0]];
            btn.addEventListener('click', function () { choose(x[1]); });
            row.appendChild(btn);
        });
        bar.append(p, row);
        document.body.appendChild(bar);
        document.documentElement.classList.add('consent-open');
        place();
        if ('ResizeObserver' in window) { ro = new ResizeObserver(place); ro.observe(bar); }
        requestAnimationFrame(function () { bar && bar.classList.add('is-in'); });
        if (focus) row.lastChild.focus();
    }
    document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-cookie-settings]')) open(true);
    });
    function start() { if (!get()) open(false); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
    return { get: get, open: open, es: es };
})();

(function () {
    if (!GOATCOUNTER_CODE) return;
    if (document.prerendering) {        // a page prepared ahead of time only counts once you actually open it
        document.addEventListener('prerenderingchange', addCounter, { once: true });
        return;
    }
    addCounter();
})();
function addCounter() {
    if (Consent.get() !== 'all' || document.querySelector('script[data-goatcounter]')) return;   // only with the visitor's OK, once
    const gc = document.createElement('script');
    gc.async = true;
    // a fixed version with its published fingerprint: the browser refuses it if one byte changes
    // (https://www.goatcounter.com/help/countjs-versions)
    gc.src = 'https://gc.zgo.at/count.v5.js';
    gc.crossOrigin = 'anonymous';
    gc.integrity = 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ';
    gc.dataset.goatcounter = 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count';
    document.head.appendChild(gc);
}

/* ---------------------------------------------------------
   CRISIS SUPPORT
   If someone types that they want to hurt or kill themselves (in the site chat, the quote tool, the
   Certification Finder or the order forms), they see real help first. The server runs the same check
   and sends this list back as "support"; the site chat checks here, in the browser.
   Only first-person statements count, so "an app for our suicide-prevention hotline" is not flagged.
   --------------------------------------------------------- */
window.CrisisSupport = (function () {
    const RE = /\b(kill(ing)? my ?self|end(ing)? (my (own )?life|it all)|take my (own )?life|(i'?m|i am|feel(ing)?|been) (so )?suicidal|suicidal (thoughts|feelings)|thinking (about|of) (suicide|killing)|(want|wanna|going|plan(ning)?) (to )?(die|be dead|commit suicide)|wish i (was|were) dead|better off dead|(hurt|harm|cut)(ting)? my ?self|self[- ]?harm(ing)? (again|myself)|don'?t want to (live|be alive|be here anymore)|no reason to (live|go on)|overdose on purpose)\b/i;
    const DEFAULT = {
        title: 'You don’t have to go through this alone',
        message: 'It sounds like you might be going through something really hard. Please reach out to someone who can help right now.',
        resources: [
            { label: 'Call or text 988 (Suicide & Crisis Lifeline, US)', href: 'tel:988' },
            { label: 'Text HOME to 741741 (Crisis Text Line, US)', href: 'sms:741741?&body=HOME' },
            { label: 'Outside the US: find a helpline', href: 'https://findahelpline.com' },
            { label: 'In immediate danger: call 911 or your local emergency number', href: 'tel:911' }
        ]
    };
    const css = document.createElement('style');
    css.textContent =
        '.crisis-card{margin:16px 0;padding:18px 20px;border:2px solid #0b6614;border-radius:14px;background:#fffcf6;color:#1a1a18;text-align:left}' +
        '.crisis-card h3{margin:0 0 6px;font-size:1.05rem;color:#0b6614}' +
        '.crisis-card p{margin:0 0 10px;line-height:1.45}' +
        '.crisis-card ul{margin:0;padding:0;list-style:none;display:grid;gap:8px}' +
        '.crisis-card a{display:block;padding:10px 12px;border-radius:10px;background:#eef6e8;color:#1a1a18;text-decoration:none;font-weight:600}' +
        '.crisis-card a:hover,.crisis-card a:focus{background:#dcefd4}';
    document.head.appendChild(css);
    function test(text) { return RE.test(String(text || '').replace(/’/g, "'")); }
    function card(support) {
        const s = support && support.resources ? support : DEFAULT;
        const box = document.createElement('div');
        box.className = 'crisis-card'; box.setAttribute('role', 'alert');
        const h = document.createElement('h3'); h.textContent = s.title || DEFAULT.title; box.appendChild(h);
        const p = document.createElement('p'); p.textContent = s.message || DEFAULT.message; box.appendChild(p);
        const ul = document.createElement('ul');
        (s.resources || []).forEach(function (r) {
            if (!/^(tel:|sms:|https:\/\/)/.test(r.href || '')) return;          // only phone, text and https links
            const li = document.createElement('li'); const a = document.createElement('a');
            a.href = r.href; a.textContent = r.label;
            if (/^https:/.test(r.href)) { a.target = '_blank'; a.rel = 'noopener'; }
            li.appendChild(a); ul.appendChild(li);
        });
        box.appendChild(ul);
        return box;
    }
    // shows the card right after `anchor` (replacing an earlier one), and scrolls it into view
    function show(anchor, support) {
        const old = document.getElementById('crisisCard'); if (old) old.remove();
        const c = card(support); c.id = 'crisisCard';
        anchor.insertAdjacentElement('afterend', c);
        c.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return c;
    }
    function clear() { const old = document.getElementById('crisisCard'); if (old) old.remove(); }
    return { test: test, card: card, show: show, clear: clear, DEFAULT: DEFAULT };
})();

/* ---------------------------------------------------------
   FUZZY MATCHING, shared by both site searches (the Ctrl K / "/" menu in ux.js and the chat's keyword search
   below), so a typo still finds the page: "pricng", "educaiton", "playgroud", "certifcation".
   Typos allowed per word: none for 1–3 letters (too many false matches), one for 4–6, two for 7 or more.
   A swap of two neighbouring letters counts as one typo.
   --------------------------------------------------------- */
window.Fuzzy = (function () {
    // edit distance (insert, delete, replace, swap neighbours); stops early once it's past `max`
    function dist(a, b, max) {
        if (a === b) return 0;
        if (Math.abs(a.length - b.length) > max) return max + 1;
        let older = null, prev = [];
        for (let j = 0; j <= b.length; j++) prev.push(j);
        for (let i = 1; i <= a.length; i++) {
            const cur = [i]; let best = i;
            for (let j = 1; j <= b.length; j++) {
                let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (older && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, older[j - 2] + 1);
                cur.push(v); if (v < best) best = v;
            }
            if (best > max) return max + 1;
            older = prev; prev = cur;
        }
        return prev[b.length];
    }
    function allowed(w) { return w.length < 4 ? 0 : w.length < 7 ? 1 : 2; }
    // how close a typed word is to a word on the site: 0 = exact, 1–2 = typos, -1 = no match.
    // From 5 letters it also matches the start of a longer word, typo and all ("certif", "educat", "eduac"),
    // scored half a typo worse so a whole-word match wins a tie ("foundr" -> "founder", not "founded").
    function near(typed, word) {
        const max = allowed(typed);
        if (!max) return typed === word ? 0 : -1;
        const d = dist(typed, word, max);
        if (d <= max) return d;
        if (typed.length >= 5 && word.length > typed.length) {
            const p = dist(typed, word.slice(0, typed.length), max);
            if (p <= max) return p + 0.5;
        }
        return -1;
    }
    // the closest word in a list (ties go to the earlier one), or null
    function closest(typed, list) {
        let best = null, bestD = 99;
        for (let i = 0; i < list.length; i++) {
            const d = near(typed, list[i]);
            if (d >= 0 && d < bestD) { best = list[i]; bestD = d; if (!d) break; }
        }
        return best;
    }
    return { dist: dist, near: near, closest: closest };
})();

/* ---------------------------------------------------------
   SITE ASSISTANT (chat bubble): see chat.js.
   A request to open it before then is remembered and carried out once it arrives.
   --------------------------------------------------------- */
(function () {
    let wanted = false;
    const early = { open: function () { wanted = true; }, close: function () { wanted = false; } };
    window.SiteChat = early;
    const s = document.createElement('script');
    s.src = BASE + 'chat.js';
    s.onload = function () {
        if (window.SiteChat === early) delete window.SiteChat;
        else if (wanted) window.SiteChat.open();
    };
    document.head.appendChild(s);
})();
