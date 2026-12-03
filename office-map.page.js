/* The office tour (office.html).
   Choose a room: the camera eases toward it (about 1 s), every other room fades to near-black, and the room's card
   opens beside it. Back, Escape or a click outside eases back to the floor and returns focus to that room.
   Reduced motion: no camera move, the card opens straight away. Phones (700 px and narrower) skip the floor and
   show the same cards as a list, which is also what visitors without JavaScript see. Nothing here loads from the network. */
(function () {
    'use strict';

    // Consultation buttons point at the booking form when JavaScript runs (the HTML keeps the email link as the fallback)
    document.querySelectorAll('a[data-book]').forEach(function (a) { a.href = a.getAttribute('data-book'); });

    const main = document.querySelector('.om-main');
    const wrap = document.querySelector('.om-floor-wrap');
    const stage = document.querySelector('.om-stage');
    if (!main || !wrap || !stage) return;

    const camera = stage.querySelector('.om-camera');
    const dialog = stage.querySelector('.om-dialog');
    const back = stage.querySelector('.om-back');
    const hits = Array.prototype.slice.call(stage.querySelectorAll('.om-hit'));
    const small = window.matchMedia('(max-width: 700px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const MOVE_MS = 1000;

    let openId = null;      // the room that's open
    let opener = null;      // the button that opened it (focus goes back here)
    let timer = 0;

    const roomEl = function (id) { return stage.querySelector('.om-room[data-room="' + id + '"]'); };
    const tagEl = function (id) { return stage.querySelector('.om-tag[data-room="' + id + '"]'); };
    const track = function (name) { if (typeof window.trackEvent === 'function') window.trackEvent(name); };

    // ---------- show the floor only where it fits ----------
    function fit() {
        const on = !small.matches;
        wrap.hidden = !on;
        main.classList.toggle('om-live', on);
        if (!on && openId) close(true);
    }
    if (small.addEventListener) small.addEventListener('change', fit); else small.addListener(fit);
    fit();

    // ---------- hover and keyboard focus: light the room, show its tag ----------
    function hot(id, on) {
        const r = roomEl(id), t = tagEl(id);
        if (r) r.classList.toggle('is-hot', on);
        if (t) t.classList.toggle('is-hot', on);
    }
    hits.forEach(function (b) {
        const id = b.getAttribute('data-room');
        b.addEventListener('pointerenter', function () { if (!openId) hot(id, true); });
        b.addEventListener('pointerleave', function () { hot(id, false); });
        b.addEventListener('focus', function () { if (!openId) hot(id, true); });
        b.addEventListener('blur', function () { hot(id, false); });
        b.addEventListener('click', function () { open(id, b); });
    });

    // ---------- the camera ----------
    // Frame the room on the left part of the stage, leaving the right side for its card.
    function aim(btn) {
        const W = stage.clientWidth, H = stage.clientHeight;
        const w = btn.offsetWidth, h = btn.offsetHeight;
        const cx = btn.offsetLeft + w / 2, cy = btn.offsetTop + h / 2;
        const k = Math.min(2.4, (W * 0.6) / w, (H * 0.8) / h);
        const tx = W * 0.31 - k * cx, ty = H * 0.53 - k * cy;
        camera.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + k.toFixed(3) + ')';
    }

    function fillCard(id) {
        const src = document.getElementById('room-' + id);
        dialog.textContent = '';
        if (!src) return;
        const c = src.cloneNode(true);
        c.removeAttribute('id');
        c.removeAttribute('aria-labelledby');
        c.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
        const title = c.querySelector('.om-card-title');
        if (title) title.id = 'omDialogTitle';
        dialog.appendChild(c);
    }

    function open(id, btn) {
        if (openId === id) return;
        clearTimeout(timer);
        if (openId) roomEl(openId).classList.remove('is-open');
        openId = id; opener = btn;
        hits.forEach(function (b) { hot(b.getAttribute('data-room'), false); b.setAttribute('aria-expanded', String(b === btn)); });
        roomEl(id).classList.add('is-open');
        fillCard(id);
        back.hidden = false;
        track('office-room-' + id);

        if (still.matches) {                       // no camera move: dim the rest and show the card now
            stage.setAttribute('data-state', 'room');
            showCard();
            return;
        }
        stage.setAttribute('data-state', 'zoom');
        aim(btn);
        timer = setTimeout(function () { stage.setAttribute('data-state', 'room'); showCard(); }, MOVE_MS * 0.55);
    }

    function showCard() {
        dialog.hidden = false;
        dialog.setAttribute('tabindex', '-1');
        requestAnimationFrame(function () { dialog.classList.add('is-in'); dialog.focus({ preventScroll: true }); });
    }

    function close(quiet) {
        if (!openId) return;
        clearTimeout(timer);
        const id = openId, btn = opener;
        openId = null; opener = null;
        dialog.classList.remove('is-in');
        dialog.hidden = true;
        dialog.textContent = '';
        back.hidden = true;
        hits.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
        camera.style.transform = '';
        if (still.matches || quiet) {
            roomEl(id).classList.remove('is-open');
            stage.setAttribute('data-state', 'floor');
        } else {
            stage.setAttribute('data-state', 'out');   // rooms brighten while the camera pulls back
            timer = setTimeout(function () { roomEl(id).classList.remove('is-open'); stage.setAttribute('data-state', 'floor'); }, MOVE_MS);
        }
        if (btn && !quiet) btn.focus({ preventScroll: true });
    }

    back.addEventListener('click', function () { close(false); });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && openId) { e.preventDefault(); close(false); }
    });
    // a click on the dark area around the open room also goes back
    stage.addEventListener('click', function (e) {
        if (!openId || stage.getAttribute('data-state') !== 'room') return;
        if (dialog.contains(e.target) || back.contains(e.target) || e.target.closest('.om-hit')) return;   // the click that opened it isn't a click outside
        close(false);
    });
    // keep the framing right if the window changes size while a room is open
    let rz = 0;
    window.addEventListener('resize', function () {
        clearTimeout(rz);
        rz = setTimeout(function () { if (openId && opener && !still.matches) aim(opener); }, 120);
    });
})();
