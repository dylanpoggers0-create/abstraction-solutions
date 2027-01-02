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
            '.nl h3{margin:0 0 6px;color:#fff;font-size:1.1rem}' +
            '.nl p{margin:0 auto 14px;color:var(--text-muted,#dfe3e0);max-width:none}' +
            '.nl form{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}' +
            '.nl input{flex:1 1 220px;max-width:320px;padding:12px 16px;border-radius:50px;border:1px solid var(--line,#1e2a20);' +
                'background:var(--panel,#0b100c);color:#fff;font:inherit}' +
            '.nl input:focus{outline:none;border-color:var(--green,#7ee96f)}' +
            '.nl button{padding:12px 22px;border-radius:50px;border:1px solid var(--green,#7ee96f);background:var(--green,#7ee96f);' +
                'color:#061006;font:inherit;font-weight:bold;cursor:pointer}' +
            '.nl .nl-thanks{color:var(--green,#7ee96f);font-weight:bold;margin:0}' +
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

/* The helper scripts below start loading once the browser has drawn the page for the first time, so the headline never waits
   for them. (A tab opened in the background doesn't draw, hence the timer.) */
function afterFirstPaint(fn) {
    let done = false;
    function go() { if (!done) { done = true; fn(); } }
    function soon() { requestAnimationFrame(function () { setTimeout(go, 0); }); setTimeout(go, 400); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon); else soon();
}

/* UI upgrades (command menu, toasts, gestures, prerendering...): see ux.js.
   Page scripts can wait for it with  window.uxReady.then(function (UX) { ... })  (it loads in the background). */
window.uxReady = new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = BASE + 'ux.js';
    s.onload = function () { resolve(window.UX); };
    s.onerror = reject;
    afterFirstPaint(function () { document.head.appendChild(s); });
});
window.uxReady.catch(function () {});

/* The floating look and gentle movement on every page: see float.js (styles at the end of style.css). */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'float.js';
    afterFirstPaint(function () { document.head.appendChild(s); });
})();

/* How the site answers what you do (press, errors, progress, shortcuts): see feel.js. */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'feel.js';
    afterFirstPaint(function () { document.head.appendChild(s); });
})();

/* Sign in / sign up from any page (the button next to Menu and the top of the side menu): see account.js. */
(function () {
    const s = document.createElement('script');
    s.src = BASE + 'account.js';
    afterFirstPaint(function () { document.head.appendChild(s); });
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
        '.site-footer{max-width:1000px;margin:36px auto 0;padding:34px 24px 40px;border-top:1px solid var(--line,#1e2a20);' +
            'display:flex;flex-wrap:wrap;justify-content:space-between;gap:28px;text-align:left;color:var(--text-muted,#dfe3e0);font-size:1rem}' +
        '.site-footer .f-brand{display:flex;align-items:center;gap:12px;color:#fff;font-weight:bold;letter-spacing:2px;font-size:1rem}' +
        '.site-footer .f-brand img{width:34px;height:34px;border-radius:8px}' +
        '.site-footer p{margin:10px 0 0;max-width:280px;line-height:1.5}' +
        '.site-footer .f-h{margin:0 0 10px;color:var(--green,#7ee96f);font-size:1.05rem;font-weight:700;letter-spacing:0}' +
        '.site-footer ul{list-style:none;margin:0;padding:0}' +
        '.site-footer li{margin:0}' +
        '.site-footer .f-explore{columns:2;column-gap:32px}' +
        '.site-footer .f-explore li{break-inside:avoid}' +
        '.site-footer .f-legal{margin-top:22px}' +
        '.site-footer a{color:#dfe7df;text-decoration:none}' +
        '.site-footer a:hover{color:var(--green,#7ee96f)}' +
        '.site-footer .f-copy{flex-basis:100%;padding-top:18px;border-top:1px solid var(--line,#1e2a20);font-size:1rem;display:flex;flex-wrap:wrap;gap:8px 18px}' +
        '.site-footer .f-admin{color:var(--text-muted,#dfe3e0);font-size:1rem}' +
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
        '.crisis-card{margin:16px 0;padding:18px 20px;border:2px solid #8bf171;border-radius:14px;background:#0d150d;color:#eef6ec;text-align:left}' +
        '.crisis-card h3{margin:0 0 6px;font-size:1.05rem;color:#8bf171}' +
        '.crisis-card p{margin:0 0 10px;line-height:1.45}' +
        '.crisis-card ul{margin:0;padding:0;list-style:none;display:grid;gap:8px}' +
        '.crisis-card a{display:block;padding:10px 12px;border-radius:10px;background:#162216;color:#fff;text-decoration:none;font-weight:600}' +
        '.crisis-card a:hover,.crisis-card a:focus{background:#1f301f}';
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
   SITE ASSISTANT (chat bubble, bottom right)
   Searches this website's own pages right in the visitor's browser: no server, so it's always on and instant.
   The search index lives in chatbot/index/ and is rebuilt from the pages by a GitHub Action on every push.
     - keyword search (BM25) works immediately
     - when chatbot/index/vectors.json exists, it also loads the MiniLM model in the browser for smarter matching
   What loads when (so pages stay light):
     - the "Ask our site" button: straight away, it's just a few lines of HTML
     - gideon.js (the face and typing): on first hover/focus/tap of the button, or when the browser is idle
     - the search index (chunks.json, ~870 KB with vectors.json): only when the chat is opened, then kept in the
       browser's Cache Storage so repeat visits don't download it again
     - the MiniLM model (~23 MB): only after the chat is open, never with data saver on, and the first answers
       never wait for it (keyword search answers until it's ready)
   Set CHAT_ON to false to hide the bubble.
   --------------------------------------------------------- */
const CHAT_ON = true;

(function () {
    if (!CHAT_ON) return;
    const INDEX = BASE + 'chatbot/index/';
    const EMAIL = 'dylanpogue@abstraction-solutions.com';
    const MIN_SEMANTIC = 0.35;   // same cutoff as chatbot/rag.py
    const MIN_COVERAGE = 0.34;   // keyword search: about a third of the question's important words must match

    const css = document.createElement('style');
    css.textContent =
        '.chat-btn{position:fixed;right:18px;bottom:18px;z-index:250;display:flex;align-items:center;gap:8px;padding:12px 18px;' +
            'border-radius:50px;border:1px solid var(--green,#7ee96f);background:#0b100c;color:#fff;font:inherit;font-weight:bold;' +
            'cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.6)}' +
        '.chat-btn>svg{width:20px;height:20px;stroke:var(--green,#7ee96f);fill:none;stroke-width:2}.chat-btn[hidden]{display:none}' +
        '.chat-btn{overflow:visible}.chat-btn:hover>svg,.chat-btn:focus-visible>svg{stroke:#061006}' +
        '.chat-avatar{display:flex;width:34px;height:34px;flex:none}' +
        '.chat-box{position:fixed;right:18px;bottom:18px;z-index:260;width:360px;max-width:calc(100vw - 36px);height:520px;' +
            'max-height:calc(100vh - 36px);display:flex;flex-direction:column;background:#0b100c;border:1px solid var(--line,#1e2a20);' +
            'border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.7);overflow:hidden}' +
        '.chat-box[hidden]{display:none}' +
        '.chat-box{transform-origin:bottom right;transition:opacity .2s cubic-bezier(0.23,1,0.32,1),transform .25s cubic-bezier(0.23,1,0.32,1)}' +
        '.chat-box.closed{opacity:0;transform:translateY(14px) scale(.97);pointer-events:none}' +
        '@media(prefers-reduced-motion:reduce){.chat-box{transition:none}}' +
        '.chat-grab{display:none}' +
        '.chat-head{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--line,#1e2a20);font-weight:bold}' +
        '.chat-head .demo{font-size:.65rem;letter-spacing:1.5px;color:#f5c451;border:1px solid #f5c451;border-radius:50px;padding:2px 8px}' +
        '.chat-head button{margin-left:auto;background:none;border:0;color:#dfe3e0;font-size:1.4rem;cursor:pointer;line-height:1}' +
        '.chat-note{margin:0;padding:10px 16px;font-size:1rem;color:#dfe3e0;border-bottom:1px solid var(--line,#1e2a20)}' +
        '.chat-log{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}' +
        '.chat-msg{max-width:88%;padding:10px 13px;border-radius:14px;line-height:1.55;font-size:1rem;word-wrap:break-word}' +
        '.chat-msg.me{align-self:flex-end;background:var(--green-soft,rgba(126,233,111,.12));border:1px solid var(--green-dim,rgba(126,233,111,.35))}' +
        '.chat-msg.bot{align-self:flex-start;background:#141a15;border:1px solid var(--line,#1e2a20)}' +
        '.chat-src{margin-top:8px;font-size:1rem;color:#dfe3e0}' +
        '.chat-src a{color:var(--green,#7ee96f);margin-right:10px}' +
        '.chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid var(--line,#1e2a20)}' +
        '.chat-form input{flex:1;min-width:0;padding:11px 14px;border-radius:50px;border:1px solid var(--line,#1e2a20);background:#050805;color:#fff;font:inherit}' +
        '.chat-form input:focus{outline:none;border-color:var(--green,#7ee96f)}' +
        '.chat-form button{padding:10px 16px;border-radius:50px;border:0;background:var(--green,#7ee96f);color:#061006;font:inherit;font-weight:bold;cursor:pointer}' +
        '.chat-p{margin:0 0 8px}' +
        '.chat-lead{color:#dfe3e0;font-size:1rem}' +
        '.chat-quote{margin:0;padding:8px 12px;border-left:3px solid var(--green,#7ee96f);background:#0f1510;border-radius:0 10px 10px 0;white-space:pre-line}' +
        '.chat-msg.bot a{color:var(--green,#7ee96f)}' +
        '.chat-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
        '.chat-head .chat-title{display:flex;flex-direction:column;line-height:1.25}' +
        '.chat-list{margin:4px 0 8px;padding-left:18px}.chat-list li{margin-bottom:6px}' +
        '.chat-list strong{color:#fff}' +
        '.chat-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}' +
        '.chat-chip{padding:8px 12px;border-radius:50px;border:1px solid var(--line,#1e2a20);background:#050805;color:#dfe7df;' +
            'font:inherit;font-size:.85rem;cursor:pointer}' +
        '.chat-chip:hover{border-color:var(--green,#7ee96f);color:#fff}' +
        // PHONES: the chat opens as its own full screen (like a messaging app) instead of a small floating panel,
        // and the button shrinks to a round icon so it doesn't cover the page
        // TABLETS AND PHONES: a small round icon in the corner, and room under the page so the last lines never sit beneath it
        '@media(max-width:1100px){' +
            '.chat-btn{right:14px;bottom:14px;width:52px;height:52px;padding:0;justify-content:center;border-radius:50%}' +
            '.chat-btn .chat-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
            '.chat-btn>svg{width:24px;height:24px}' +
            'body{padding-bottom:76px}' +
        '}' +
        '@media(max-width:600px){' +
            '.chat-box{inset:0;right:0;bottom:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;' +
                'border:0;border-radius:0;z-index:400}' +
            '.chat-head{padding:14px 16px;padding-top:calc(14px + env(safe-area-inset-top));touch-action:none}' +
            '.chat-box.closed{transform:translateY(100%)}' +
            '.chat-grab{display:block;position:absolute;left:50%;top:calc(5px + env(safe-area-inset-top));width:40px;height:4px;margin-left:-20px;border-radius:4px;background:#3a453b}' +
            '.chat-head button{font-size:2rem;width:44px;height:44px}' +
            '.chat-form{padding:10px 12px calc(10px + env(safe-area-inset-bottom))}' +
            '.chat-form input{font-size:16px}' +          // 16px stops iPhones zooming in on the box
            '.chat-msg{max-width:92%;font-size:1rem}' +
        '}';
    document.head.appendChild(css);

    // ---------- search ----------
    const STOP = new Set(('a an the and or but of to in on for with at by from is are was were be been being do does did ' +
        'can could you your yours we our ours us i me my it its this that these those what how who whom when where which ' +
        'why about have has had will would should shall may might must any some there their they them as if so not no ' +
        'yes just also into than then too very get got make made want need tell know please hi hello thanks thank ' +
        'offer offers offered provide provides available use using used work works anything something').split(' '));
    const ALIAS = { contact: ['email'], reach: ['email'], phone: ['email', 'call'], call: ['email', 'call'], calls: ['email', 'call'],
                    cancel: ['refund'], money: ['refund'], ml: ['machine', 'learning'], data: ['information', 'privacy'],
                    payment: ['pay', 'stripe'], payments: ['pay', 'stripe'], pay: ['payment'], founded: ['founder'],
                    owner: ['founder'], who: ['founder'], located: ['memphis', 'tennessee'], where: ['memphis'],
                    nonprofit: ['club'], nonprofits: ['club'],
                    dues: ['club'], rsvp: ['event', 'signup'], volunteer: ['club'], discount: ['50', 'off', 'club'],
                    discounts: ['50', 'off', 'club'], charity: ['nonprofit', 'club'] };

    function stem(w) {
        if (w.length <= 4) return w;
        if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
        return w.replace(/(ing|ed|es|s)$/, '');
    }
    function words(text) {
        const out = [];
        (text.toLowerCase().match(/[a-z0-9]+/g) || []).forEach(function (w) {
            (ALIAS[w] || []).forEach(function (a) { if (a !== w) out.push(stem(a)); });
            if (STOP.has(w) || w.length < 2) return;
            out.push(stem(w));
        });
        return out;
    }

    let chunks = null, bm = null, vectors = null, model = null, loading = null;

    function buildBM25() {
        const docs = chunks.map(function (c) {   // the page title and section heading count double
            const t = words(c.title + ' ' + (c.heading || ''));
            return t.concat(t, words(c.text));
        });
        const df = {};
        docs.forEach(function (d) { new Set(d).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
        const N = docs.length;
        const idf = {};
        Object.keys(df).forEach(function (w) { idf[w] = Math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5)); });
        const avg = docs.reduce(function (s, d) { return s + d.length; }, 0) / N;
        const tf = docs.map(function (d) { const m = {}; d.forEach(function (w) { m[w] = (m[w] || 0) + 1; }); return m; });
        const heads = chunks.map(function (c) { return new Set(words(c.heading || '')); });
        // every word on the site as written (most common first), so a typo can be matched to the word it was meant to be
        const seen = {};
        chunks.forEach(function (c) {
            ((c.title + ' ' + (c.heading || '') + ' ' + c.text).toLowerCase().match(/[a-z]{4,}/g) || [])
                .forEach(function (w) { if (!STOP.has(w)) seen[w] = (seen[w] || 0) + 1; });
        });
        // everyday words ("what", "your") go first, so "waht" becomes "what", not "wait"
        const spelled = Array.from(STOP).filter(function (w) { return w.length >= 4; })
            .concat(Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }));
        bm = { docs: docs, idf: idf, avg: avg, tf: tf, heads: heads, spelled: spelled, fixed: {} };
    }

    // "how much does a chatbto cost" -> "how much does a chatbot cost": each word the site doesn't use is swapped for
    // the closest word it does use (Fuzzy, above). Words it already knows, and short words, are left alone.
    function fixTypos(q) {
        return q.toLowerCase().replace(/[a-z]+/g, function (w) {
            if (w.length < 4 || STOP.has(w) || ALIAS[w] || bm.idf[stem(w)] !== undefined) return w;
            if (!(w in bm.fixed)) bm.fixed[w] = window.Fuzzy.closest(w, bm.spelled) || w;
            return bm.fixed[w];
        });
    }

    // Terms, Privacy and Returns use everyday words too ("Our services", "data"), so they only come first when the
    // question is actually about policies; otherwise their matches count for much less.
    const LEGAL_PAGE = /\/(terms|privacy|returns)\.html$/;
    const LEGAL_QUESTION = /\b(terms|privacy|polic(y|ies)|refunds?|returns?|cancel\w*|legal|liabilit\w*|warrant\w*|guarantee\w*|data|cookies?|robots?|bots?|captcha|turnstile|human|personal|information|law|dispute|bug ?fix\w*|own\w*|rights?)\b/i;

    function keywordSearch(q) {
        q = fixTypos(q);
        const legal = LEGAL_QUESTION.test(q);
        const qs = Array.from(new Set(words(q)));   // words not on the site count too, so off-topic questions don't match
        const total = qs.reduce(function (s, w) { return s + (bm.idf[w] || Math.log(1 + bm.docs.length)); }, 0);
        if (!total) return [];
        return chunks.map(function (c, i) {
            let score = 0, matched = 0;
            qs.forEach(function (w) {
                const f = bm.tf[i][w];
                if (!f) return;
                matched += bm.idf[w];
                score += bm.idf[w] * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * bm.docs[i].length / bm.avg));
                if (bm.heads[i].has(w)) score += bm.idf[w] * 1.5;   // the section is about this word
            });
            if (LEGAL_PAGE.test(chunks[i].url)) score *= legal ? 1.6 : 0.35;
            else if (legal) score *= 0.5;       // a policy question: policy pages first
            return { i: i, score: score, coverage: matched / total };
        }).filter(function (h) { return h.coverage >= MIN_COVERAGE; })
          .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    }

    async function semanticSearch(q) {
        const legal = LEGAL_QUESTION.test(q);
        const out = await model(q, { pooling: 'mean', normalize: true });
        const v = out.data;
        return vectors.map(function (row, i) {
            let s = 0;
            for (let j = 0; j < row.length; j++) s += row[j] * v[j];
            if (LEGAL_PAGE.test(chunks[i].url)) s += legal ? 0.05 : -0.12;
            else if (legal) s -= 0.05;
            return { i: i, score: s };
        }).filter(function (h) { return h.score >= MIN_SEMANTIC; })
          .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    }

    // Cache Storage copy of the index: answer from the saved copy at once, refresh it quietly in the background
    const CACHE = 'as-chat-index-v1';
    function getJSON(url, ms) {
        const ctrl = 'AbortController' in window ? new AbortController() : null;
        const t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 10000);   // never wait in silence
        const net = fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-cache' } : {}).then(function (r) {
            clearTimeout(t);
            if (!r.ok) throw new Error('http ' + r.status);
            if (window.caches) caches.open(CACHE).then(function (c) { c.put(url, r.clone()); }).catch(function () {});
            return r.json();
        });
        if (!window.caches) return net;
        return caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (hit) {
            if (!hit) return net;
            net.catch(function () {});                // the saved copy is used; the fresh one replaces it for next time
            return hit.json();
        }, function () { return net; });
    }

    function load() {   // the index only: small and fast. The model is started separately, after the chat opens.
        if (loading) return loading;
        loading = getJSON(INDEX + 'chunks.json').then(function (data) {
            chunks = data;
            buildBM25();
        });
        loading.catch(function () { loading = null; });   // a failed load can be retried next question
        return loading;
    }

    let modelStarted = false;
    function warmModel() {   // MiniLM (~23 MB): only once the chat is open, never with data saver on
        if (modelStarted || (navigator.connection && navigator.connection.saveData)) return;
        modelStarted = true;
        ['https://cdn.jsdelivr.net', 'https://huggingface.co'].forEach(function (o) {
            const l = document.createElement('link'); l.rel = 'preconnect'; l.href = o; l.crossOrigin = 'anonymous';
            document.head.appendChild(l);
        });
        load().then(function () {
            return getJSON(INDEX + 'vectors.json', 20000);
        }).then(function (vj) {
            if (!vj || !chunks || vj.vectors.length !== chunks.length) return;
            return import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2').then(function (t) {
                return t.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
            }).then(function (m) { model = m; vectors = vj.vectors; });   // later questions use it from here on
        }).catch(function () { model = null; modelStarted = false; });  // keyword search keeps working without it
    }

    function passage(text) {
        let t = text.replace(/\s+\n/g, '\n').trim();
        // drop small page labels at the top of a section ("LEGAL", "Effective November 4, 2026")
        t = t.replace(/^(?:(?:[A-Z0-9&·' -]{2,40}|Effective [^\n]{0,40})\n)+/, '').trim();
        if (/^[a-z]/.test(t)) {                    // starts mid-sentence (chunk overlap): skip to the next line or sentence
            const cut = t.search(/\n|\. /);
            if (cut > -1 && cut < 120) t = t.slice(cut + 1).trim();
        }
        if (t.length > 420) {
            const end = t.lastIndexOf('. ', 420);
            t = t.slice(0, end > 200 ? end + 1 : 420).trim() + (end > 200 ? '' : '…');
        }
        return t;
    }

    // "What do you do?", "What services do you offer?", "Who are you?": questions about the company as a whole.
    // They have almost no searchable words, so they get the list of services straight from the Services page.
    const ABOUT_US = /\b(you|your|y'?all|abstraction|company|business|team)\b/i;
    const GENERAL = new Set(['servic', 'service', 'offer', 'product', 'help', 'build', 'make', 'sell', 'provide', 'company',
                             'business', 'abstraction', 'solution', 'team', 'about', 'kind', 'type', 'thing', 'stuff']);
    function isOverview(q) {
        if (!/\b(what|who|tell|about|services?|offer\w*|do you do)\b/i.test(q)) return false;
        if (!ABOUT_US.test(q) && !/\bservices?\b/i.test(q)) return false;
        return words(q).filter(function (w) { return !GENERAL.has(w); }).length === 0;
    }
    function overview() {
        const services = [];
        chunks.forEach(function (c) {
            if (!/\/services\.html$/.test(c.url) || !c.heading || /made simple|not sure|recipes/i.test(c.heading)) return;
            if (services.some(function (s) { return s.heading === c.heading; })) return;
            services.push(c);
        });
        return services;
    }

    async function answer(q) {
        await load();
        if (isOverview(q)) return { overview: overview(), hits: [], notes: [] };
        // "Do you build websites?": answer from the sections that are about websites
        if (/\bwebsites?\b|\bweb ?sites?\b/i.test(q) && /\b(build|make|design|do|create|offer|help)\b/i.test(q)) {
            const about = chunks.filter(function (c) { return /website/i.test(c.heading || ''); });
            about.sort(function (a, b) { return (/\.com\/$/.test(b.url) ? 1 : 0) - (/\.com\/$/.test(a.url) ? 1 : 0); });   // homepage first
            if (about.length) return { hits: about.slice(0, 3), notes: [] };
        }
        let hits = [];
        if (model) {
            try { hits = await semanticSearch(q); } catch (e) { hits = []; }
        }
        if (!hits.length) hits = keywordSearch(q);
        const notes = [];
        if (/\b(quote|quotes|estimate|estimates)\b/i.test(q) && /\b(how|where|get|can i|want|need|request)\b/i.test(q))
            return { hits: [], notes: [{ text: 'Describe your project in the free instant quote on our homepage and you get an ' +
                'estimate in seconds. Like it? Tap "Accept this quote" to open the order form with everything filled in.',
                href: BASE + 'index.html#quote', link: 'Get a free quote' }] };
        if (/\b(price|prices|pricing|cost|costs|how much|charge|rate|rates|fee|fees|expensive|cheap|budget)\b/i.test(q))
            notes.push({ text: 'We don\'t list prices. The free instant quote gives you an estimate in seconds.', href: BASE + 'index.html#quote', link: 'Get a free quote' });
        if (/\b(call|calls|phone|meeting|meet|zoom)\b/i.test(q))
            notes.push({ text: 'Call or book: ' + PHONE + '. An AI receptionist answers and can book a free consultation. Or email ' + EMAIL + '.',
                         href: 'tel:' + PHONE_TEL, link: 'Call ' + PHONE });
        return { hits: hits.map(function (h) { return chunks[h.i]; }), notes: notes };   // chunk objects, best first
    }

    // ---------- chat window ----------
    const btn = document.createElement('button');
    btn.className = 'chat-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Ask our site');
    btn.setAttribute('data-af', 'btn accent');        // same highlight, spring and bounce as every other button (float.js, feel.js)
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
                    '<span class="chat-label">Ask our site</span>';

    const box = document.createElement('div');
    box.className = 'chat-box closed';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Site assistant');
    box.innerHTML =
        '<div class="chat-head"><span class="chat-grab" aria-hidden="true"></span>' +
            '<span class="chat-avatar"></span><span class="chat-title">Ask Gideon!</span>' +
            '<button type="button" aria-label="Close chat">&times;</button></div>' +
        '<div class="chat-log" aria-live="polite"></div>' +
        '<form class="chat-form">' +
            '<label class="chat-sr" for="chatInput">Your question</label>' +
            '<input id="chatInput" type="text" maxlength="300" autocomplete="off" placeholder="Ask about our services…" required>' +
            '<button type="submit">Send</button>' +
        '</form>';

    function ready() { document.body.append(btn, box); }
    if (document.body) ready();                       // the button shows as soon as the page can paint
    else document.addEventListener('DOMContentLoaded', ready);

    const log = box.querySelector('.chat-log');
    const form = box.querySelector('form');
    const input = box.querySelector('input');

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }
    function link(href, text) {
        const a = el('a', '', text);
        a.href = href;
        return a;
    }
    // Follow-along: the log sticks to the newest text while you're at the bottom. Scroll up to read
    // something and it leaves you there; scroll back to the bottom and it follows again.
    let following = true;
    log.addEventListener('scroll', function () {
        following = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    }, { passive: true });
    function pin() { if (following) log.scrollTop = log.scrollHeight; }

    function say(cls, text) {
        const m = el('div', 'chat-msg ' + cls, text);
        log.appendChild(m);
        if (cls === 'me') following = true;          // you just asked something: show the reply as it comes
        pin();
        return m;
    }

    const phone = window.matchMedia('(max-width: 600px)');
    const SUGGESTIONS = ['What do you do?', 'Nonprofit discount', 'How do refunds work?', 'How do I get a quote?'];

    // Open/close animate with CSS transitions, so a quick close-then-reopen just reverses from wherever it is.
    let hideTimer = null, chatWatcher = null;
    function openChat() {
        clearTimeout(hideTimer);
        box.hidden = false;
        box.getBoundingClientRect();              // start the transition from the closed state
        box.classList.remove('closed');
        box.style.transform = '';
        btn.hidden = true;
        if (!chatWatcher && window.UX && UX.closeWatch) chatWatcher = UX.closeWatch(function () { chatWatcher = null; closeChat(); });
        if (phone.matches) document.documentElement.style.overflow = 'hidden';   // the page behind stays still
        load().catch(function () {});
        warmModel();
        loadGideon();
        if (!log.children.length) {
            // Gideon says up front that he's automated and answers from our website
            const hi = say('bot', 'Hi, I\'m Gideon, Abstraction Solutions\' automated assistant. I answer from our website. ' +
                                  'Ask me anything, or tap a question:');
            const chips = el('div', 'chat-chips');
            SUGGESTIONS.forEach(function (text) {
                const chip = el('button', 'chat-chip', text);
                chip.type = 'button';
                chip.addEventListener('click', function () { ask(text); });
                chips.appendChild(chip);
            });
            hi.appendChild(chips);
        }
        if (!phone.matches) input.focus();   // on phones, don't pop the keyboard over the suggestions
    }
    function closeChat() {
        box.classList.add('closed');
        box.style.transform = '';
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () { box.hidden = true; }, 240);
        if (chatWatcher) { chatWatcher.done(); chatWatcher = null; }
        btn.hidden = false;
        document.documentElement.style.overflow = '';
        btn.focus();
    }
    btn.addEventListener('click', openChat);
    window.SiteChat = { open: openChat, close: closeChat };

    // PHONES: drag the chat's top bar down to dismiss it (it follows your finger; let go early and it springs back)
    (function () {
        const head = box.querySelector('.chat-head');
        let y0 = null, dy = 0, t0 = 0;
        head.addEventListener('touchstart', function (e) {
            if (!phone.matches || e.target.closest('button')) return;
            y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
        }, { passive: true });
        head.addEventListener('touchmove', function (e) {
            if (y0 === null) return;
            // down follows your finger; up meets resistance (rubber band) instead of a hard stop
            const raw = e.touches[0].clientY - y0;
            dy = raw >= 0 ? raw : -Math.min(28, Math.sqrt(-raw) * 3);
            box.style.transition = 'none';
            box.style.transform = 'translateY(' + dy + 'px)';
        }, { passive: true });
        function end() {
            if (y0 === null) return;
            const fast = dy / Math.max(1, performance.now() - t0) > 0.5;
            box.style.transition = '';
            if (dy > innerHeight * 0.25 || (fast && dy > 30)) closeChat(); else box.style.transform = '';   // springs back
            y0 = null;
        }
        head.addEventListener('touchend', end); head.addEventListener('touchcancel', end);
    })();
    box.querySelector('.chat-head button').addEventListener('click', closeChat);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) closeChat(); });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        ask(input.value.trim());
    });

    // Junk and floods get a short reply instead of a search (the same checks the server runs on quotes and orders)
    const askTimes = [];
    function junkQuestion(q) {
        const letters = (q.match(/\p{L}/gu) || []).length, words = q.toLowerCase().match(/\p{L}{2,}/gu) || [];
        const long = words.filter(function (w) { return w.length >= 5; });
        return letters < Math.max(2, q.length * 0.45) || /(.)\1{7,}/.test(q) ||
            (q.match(/https?:\/\/|www\./gi) || []).length > 1 ||
            (words.length >= 8 && new Set(words).size < words.length / 5) ||
            (long.length >= 3 && long.filter(function (w) { return !/[aeiouyáéíóúàèìòùäëïöü]/.test(w); }).length / long.length > 0.4);
    }
    async function ask(q) {
        if (q.length < 2) return;
        const now = Date.now();
        while (askTimes.length && now - askTimes[0] > 60000) askTimes.shift();
        if (askTimes.length && now - askTimes[askTimes.length - 1] < 1200) return;     // a double press, or holding Enter
        if (askTimes.length >= 15) { say('bot', 'That\'s a lot of questions at once. Give me a minute, then ask again.'); pin(); return; }
        askTimes.push(now);
        say('me', q);
        input.value = '';
        if (junkQuestion(q)) { say('bot', 'Ask me a question in words and I\'ll look it up on the site.'); pin(); return; }
        const m = say('bot', '');
        if (window.CrisisSupport && CrisisSupport.test(q)) {      // help first, no search results
            m.appendChild(CrisisSupport.card());
            pin();
            return;
        }
        window.trackEvent && trackEvent('chat-question');

        // Gideon's thinking dots show while the search runs; the answer starts the moment it's ready
        // (with a brief minimum so the dots don't just flicker)
        const G = window.Gideon;
        const stopThinking = G ? G.thinking(m) : function () {};
        if (avatar) avatar.think(true);
        pin();
        let res = null;
        await Promise.all([
            answer(q).then(function (r) { res = r; }, function () { res = null; }),
            promptProcess()
        ]);
        stopThinking();
        if (avatar) avatar.think(false);
        if (!res) {
            m.classList.add('chat-error');
            m.textContent = 'Sorry, I couldn\'t reach the site\'s search just now. Check your connection and ask again, ' +
                            'or email ' + EMAIL + '.';
            pin();
            return;
        }
        if (res.overview && res.overview.length) {
            m.appendChild(el('p', 'chat-p', 'We help people and businesses put AI to work. What we do:'));
            const list = el('ul', 'chat-list');
            res.overview.forEach(function (s) {
                const li = el('li');
                li.appendChild(el('strong', '', s.heading + ': '));
                const first = passage(s.text).split(/\.\s/)[0].replace(/\.$/, '');   // just the first sentence
                li.appendChild(document.createTextNode(first + '.'));
                list.appendChild(li);
            });
            m.appendChild(list);
            const src = el('div', 'chat-src', 'From: ');
            src.appendChild(link(BASE + 'services.html', 'Services'));
            src.appendChild(link(BASE + 'index.html#quote', 'Get a free quote'));
            m.appendChild(src);
            await reply(m);
            return;
        }
        res.notes.forEach(function (n) {
            const p = el('p', 'chat-p', n.text + ' ');
            if (n.href) p.appendChild(link(n.href, n.link));
            m.appendChild(p);
        });
        if (res.hits.length) {
            const top = res.hits[0];
            m.appendChild(el('p', 'chat-p chat-lead', 'Here\'s what our site says:'));
            m.appendChild(el('blockquote', 'chat-quote', passage(top.text)));
            const src = el('div', 'chat-src', 'From: ');
            src.appendChild(link(top.url, top.title + (top.heading && top.heading !== top.title ? ' › ' + top.heading : '')));
            m.appendChild(src);
            const more = [];
            res.hits.slice(1).forEach(function (h) {
                if (h.url !== top.url && more.every(function (x) { return x.url !== h.url; })) more.push(h);
            });
            if (more.length) {
                const rel = el('div', 'chat-src', 'Related: ');
                more.forEach(function (h) { rel.appendChild(link(h.url, h.title)); });
                m.appendChild(rel);
            }
        } else if (!res.notes.length) {
            const p = el('p', 'chat-p', 'I couldn\'t find that on our website. For a project estimate, try the ');
            p.appendChild(link(BASE + 'index.html#quote', 'free instant quote'));
            p.appendChild(document.createTextNode(', or email ' + EMAIL + '.'));
            m.appendChild(p);
        }
        await reply(m);
        if (!phone.matches) input.focus();
    }

    // A short beat for the thinking dots: runs alongside the search (Promise.all above), so it only
    // matters when the search is near-instant. (It used to be a fixed 2.5 seconds.)
    function promptProcess() {
        return new Promise(function (resolve) { setTimeout(resolve, 350); });
    }

    // Shows a finished answer one word at a time, and Gideon's mouth moves with each word.
    // The log follows the words as they appear, unless you've scrolled up (see pin()).
    function reply(m) {
        if (!window.Gideon) { pin(); return Promise.resolve(); }
        return Gideon.typeOut(m, {
            pin: pin,
            onWord: function (w, i) { if (avatar && i % 2 === 0) avatar.talk(); }
        }).then(pin);
    }

    // Gideon's face: small in the chat's header, and popping up over the button on hover (gideon.js)
    let avatar = null;
    function meetGideon() {
        if (!window.Gideon || avatar) return;
        avatar = Gideon.face(34);
        avatar.smile(true);
        box.querySelector('.chat-avatar').appendChild(avatar.el);
        Gideon.attachPeek(btn);
    }
    if (window.Gideon) meetGideon(); else document.addEventListener('gideon-ready', meetGideon, { once: true });

    // gideon.js isn't needed to show the page: load it on first hover, focus or tap of the button,
    // when the chat opens, or when the browser is idle after the page has loaded, whichever comes first
    let gideonAsked = false;
    function loadGideon() {
        if (gideonAsked || window.Gideon) return;
        gideonAsked = true;
        const s = document.createElement('script');
        s.src = BASE + 'gideon.js';
        s.onerror = function () { gideonAsked = false; };   // the chat still works without the face
        document.head.appendChild(s);
    }
    ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { btn.addEventListener(ev, loadGideon, { once: true, passive: true }); });
    window.addEventListener('load', function () {
        if ('requestIdleCallback' in window) requestIdleCallback(loadGideon, { timeout: 4000 });
        else setTimeout(loadGideon, 2500);
    });
})();
