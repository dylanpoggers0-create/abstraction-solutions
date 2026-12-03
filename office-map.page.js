/* The office tour component (office.html, index.html, services/automation.html).
   Each <section data-office-map> is filled from office-map.snippet.html (same folder as this script), so the drawing,
   the room cards and the behaviour live in one place.
   Camera: a requestAnimationFrame tween of the SVG viewBox toward the chosen room (about 800 ms, a slight overshoot),
   with the other rooms dimming to near-black in step. The card then slides in beside the room (a bottom sheet on
   phones). Back, Escape or a click outside reverse it and return focus to the room.
   Reduced motion: no tween, no idle loops; rooms open and close instantly. Idle loops pause when the map is off screen. */
(function () {
    'use strict';

    // Booking buttons on office.html point at the booking form when JavaScript runs (the HTML keeps the email fallback)
    document.querySelectorAll('a[data-book]').forEach(function (a) { a.href = a.getAttribute('data-book'); });

    const mounts = Array.prototype.slice.call(document.querySelectorAll('[data-office-map]'));
    if (!mounts.length || !window.fetch) return;

    const script = document.currentScript;
    const base = script && script.src ? script.src : location.href;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const small = window.matchMedia('(max-width: 700px)');
    const touch = window.matchMedia('(hover: none)');
    const MOVE_MS = 800;
    let uid = 0;

    // Load lazily: the styles and the drawing are fetched only when a map comes within about a screen of view
    // (office.html links the styles in its head, since its map is on the first screen).
    function styles() {
        if (document.querySelector('link[href*="office-map.page"]')) return Promise.resolve();
        return new Promise(function (done) {
            const l = document.createElement('link');
            l.rel = 'stylesheet'; l.href = new URL('office-map.page.min.css', base).href;
            l.onload = l.onerror = function () { done(); };
            document.head.appendChild(l);
        });
    }
    function near() {
        if (!('IntersectionObserver' in window)) return Promise.resolve();
        return new Promise(function (go) {
            const io = new IntersectionObserver(function (es) {
                if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); }
            }, { rootMargin: '900px 0px' });
            mounts.forEach(function (m) { io.observe(m); });
        });
    }

    near().then(styles).then(function () { return fetch(new URL('office-map.snippet.html', base).href, { credentials: 'same-origin' }); })
        .then(function (r) { if (!r.ok) throw new Error('snippet ' + r.status); return r.text(); })
        .then(function (text) {
            const doc = new DOMParser().parseFromString(text, 'text/html');
            const stageTpl = doc.querySelector('.om-stage');
            const cards = {};
            doc.querySelectorAll('template[data-room]').forEach(function (t) { cards[t.getAttribute('data-room')] = t; });
            mounts.forEach(function (m) { mount(m, document.importNode(stageTpl, true), cards); });
            const page = document.querySelector('.om-page');
            if (page) page.classList.add('om-live');            // office.html: the map replaces the plain list
        })
        .catch(function () { /* the page keeps its static content (office.html's list, or the link on other pages) */ });

    // cubic-bezier(.2, .8, .2, 1.05): a gentle overshoot at the end of the camera move
    function bezier(x1, y1, x2, y2) {
        const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
        const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
        const X = function (t) { return ((ax * t + bx) * t + cx) * t; };
        const Y = function (t) { return ((ay * t + by) * t + cy) * t; };
        const dX = function (t) { return (3 * ax * t + 2 * bx) * t + cx; };
        return function (x) {
            let t = x;
            for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d; }
            t = Math.min(1, Math.max(0, t));
            return Y(t);
        };
    }
    const ease = bezier(0.2, 0.8, 0.2, 1.05);

    function mount(root, stage, cards) {
        const n = ++uid;
        const intro = root.querySelector('.om-intro');
        if (intro && intro.nextSibling) root.insertBefore(stage, intro.nextSibling); else root.appendChild(stage);

        const svg = stage.querySelector('.om-svg');
        const card = stage.querySelector('.om-card');
        const back = stage.querySelector('.om-back');
        const chip = stage.querySelector('.om-chip');
        const hits = Array.prototype.slice.call(stage.querySelectorAll('.om-hit'));
        const home = svg.getAttribute('data-home').split(' ').map(Number);
        const bg = function () { return document.querySelector('.bg-loop'); };
        // unique ids, in case a page ever shows the map twice
        const titleId = 'omCardTitle' + n;
        card.setAttribute('aria-labelledby', titleId);
        svg.querySelectorAll('[id]').forEach(function (el) { el.id = el.id + n; });
        svg.setAttribute('aria-labelledby', 'omSvgTitle' + n);
        chip.textContent = touch.matches ? 'Tap a room' : 'Click a room';

        let openId = null, opener = null, timer = 0, raf = 0, vb = home.slice();

        const room = function (id) { return svg.querySelector('.om-room[data-room="' + id + '"]'); };
        const tag = function (id) { return stage.querySelector('.om-tag[data-room="' + id + '"]'); };
        const track = function (name) { if (typeof window.trackEvent === 'function') window.trackEvent(name); };

        // ---- entrance once, and idle loops only while on screen ----
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                entries.forEach(function (e) {
                    if (e.isIntersecting) stage.classList.add('is-in');
                    root.classList.toggle('om-paused', !e.isIntersecting);
                });
            }, { threshold: 0.2 }).observe(stage);
        } else stage.classList.add('is-in');

        // ---- hover and keyboard focus ----
        function hot(id, on) {
            const r = room(id), t = tag(id);
            if (r) r.classList.toggle('is-hot', on);
            if (t) t.classList.toggle('is-hot', on);
        }
        hits.forEach(function (b) {
            const id = b.getAttribute('data-room');
            b.addEventListener('pointerenter', function (e) { if (!openId && e.pointerType !== 'touch') hot(id, true); });
            b.addEventListener('pointerleave', function () { hot(id, false); });
            b.addEventListener('focus', function () { if (!openId) hot(id, true); });
            b.addEventListener('blur', function () { hot(id, false); });
            b.addEventListener('click', function () { open(id, b); });
        });

        // ---- the camera: tween the viewBox ----
        function setVB(v) { vb = v; svg.setAttribute('viewBox', v.map(function (x) { return x.toFixed(2); }).join(' ')); }
        function tween(to, done) {
            cancelAnimationFrame(raf);
            if (still.matches) { setVB(to); if (done) done(); return; }
            const from = vb.slice(), t0 = performance.now();
            (function step(now) {
                const p = Math.min(1, (now - t0) / MOVE_MS), k = ease(p);
                setVB(from.map(function (f, i) { return f + (to[i] - f) * k; }));
                if (p < 1) raf = requestAnimationFrame(step); else if (done) done();
            })(t0);
        }
        // the viewBox that frames a room: beside the card on wide screens, centred on phones (the sheet is below)
        function frameFor(id) {
            const b = room(id).getBBox();
            const W = stage.clientWidth, H = stage.clientHeight;
            const side = !small.matches;
            const cardW = side ? Math.min(340, W * 0.42) + 32 : 0;
            const areaW = W - cardW, areaCx = side ? areaW / 2 + 8 : W / 2;
            const homeScale = W / home[2];
            const s = Math.min((areaW * 0.86) / b.width, (H * 0.84) / b.height, homeScale * 2.6);
            const w = W / s, h = H / s;
            return [b.x + b.width / 2 - areaCx / s, b.y + b.height / 2 - (H / 2) / s - (side ? 0 : 6), w, h];
        }

        // ---- open and close ----
        function fill(id) {
            card.textContent = '';
            const tpl = cards[id];
            if (!tpl) return;
            const frag = document.importNode(tpl.content, true);
            const t = frag.querySelector('.om-card-title');
            if (t) t.id = titleId;
            if (small.matches) {                            // the sheet has its own way back
                const x = document.createElement('button');
                x.type = 'button'; x.className = 'pill om-card-back'; x.textContent = 'Back to the office';
                x.addEventListener('click', function () { close(); });
                card.appendChild(x);
            }
            card.appendChild(frag);
        }
        function open(id, btn) {
            if (openId === id) return;
            clearTimeout(timer);
            if (openId) room(openId).classList.remove('is-open');
            openId = id; opener = btn;
            stage.classList.add('has-used');
            hits.forEach(function (b) { hot(b.getAttribute('data-room'), false); b.setAttribute('aria-expanded', String(b === btn)); });
            room(id).classList.add('is-open');
            fill(id);
            back.hidden = false;
            if (bg()) try { bg().playbackRate = 0.45; } catch (e) { /* not all browsers allow it */ }
            track('office-room-' + id);
            if (small.matches) {
                document.body.appendChild(card);            // a bottom sheet, clear of anything that could clip it
                card.classList.add('om-sheet');
                stage.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
            }
            stage.setAttribute('data-state', still.matches ? 'room' : 'zoom');
            tween(frameFor(id), function () {
                stage.setAttribute('data-state', 'room');
                timer = setTimeout(showCard, still.matches ? 0 : 150);
            });
        }
        function showCard() {
            card.hidden = false;
            card.setAttribute('tabindex', '-1');
            requestAnimationFrame(function () { card.classList.add('is-in'); card.focus({ preventScroll: true }); });
        }
        function close(quiet) {
            if (!openId) return;
            clearTimeout(timer);
            const id = openId, btn = opener;
            openId = null; opener = null;
            card.classList.remove('is-in', 'om-sheet');
            card.hidden = true; card.textContent = '';
            if (card.parentNode !== stage) stage.appendChild(card);
            back.hidden = true;
            hits.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
            if (bg()) try { bg().playbackRate = 1; } catch (e) { /* ignore */ }
            stage.setAttribute('data-state', still.matches || quiet ? 'floor' : 'out');
            tween(home.slice(), function () {
                room(id).classList.remove('is-open');
                stage.setAttribute('data-state', 'floor');
            });
            if (still.matches || quiet) room(id).classList.remove('is-open');
            if (btn && !quiet) btn.focus({ preventScroll: true });
        }

        back.addEventListener('click', function () { close(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openId) { e.preventDefault(); close(); } });
        stage.addEventListener('click', function (e) {
            if (!openId || stage.getAttribute('data-state') !== 'room') return;
            if (card.contains(e.target) || back.contains(e.target) || e.target.closest('.om-hit')) return;
            close();
        });
        let rz = 0;
        window.addEventListener('resize', function () {
            clearTimeout(rz);
            rz = setTimeout(function () { if (openId) { cancelAnimationFrame(raf); setVB(frameFor(openId)); } }, 120);
        });
        if (small.addEventListener) small.addEventListener('change', function () { if (openId) close(true); });
    }
})();
