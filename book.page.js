/* Booking form on consult.html (#book).
   1. About you  2. Where: address suggestions, a satellite picture, "Yes, this is the right place"  3. When: Dylan's open
   times (Central time, plus the visitor's own time).  Everything outside the page goes through the booking backend
   (booking-worker/), which checks the calendar, makes the Zoom link if needed and sends the invite.
   Until the backend answers, the page keeps showing the email link: no JavaScript, an outage or a backend that isn't
   set up yet all fall back to "Request a free consultation" by email. */
(function () {
    'use strict';
    const form = document.querySelector('.bk-form');
    if (!form) return;
    const fallback = document.querySelector('[data-bk-fallback]');
    const done = document.querySelector('.bk-done');
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const API = local ? location.origin : form.getAttribute('data-api');   // local testing: booking-worker/test/dev-server.mjs serves both
    const TZ = 'America/Chicago';
    const visitorTZ = (Intl.DateTimeFormat().resolvedOptions().timeZone) || TZ;
    const openedAt = Date.now();
    const $ = function (sel) { return form.querySelector(sel); };

    const els = {
        name: $('#bkName'), email: $('#bkEmail'), org: $('#bkOrg'), need: $('#bkNeed'),
        address: $('#bkAddress'), list: $('#bkSuggest'), find: $('[data-bk-find]'), place: $('.bk-place'),
        sat: $('.bk-sat'), placeAddr: $('.bk-place-addr'), confirm: $('[data-bk-confirm]'), change: $('[data-bk-change]'),
        confirmed: $('.bk-confirmed'), modeBox: $('.bk-mode'), modeMsg: $('.bk-mode-msg'), inPerson: $('#bkInPerson'),
        zoom: $('#bkZoom'), noteWrap: $('.bk-note'), note: $('#bkNote'), date: $('#bkDate'), time: $('#bkTime'),
        check: $('[data-bk-check]'), slots: $('.bk-slots'), error: $('.bk-error'), submit: $('.bk-submit'), why: $('.bk-why'),
        honeypot: $('#bkWebsite')
    };
    const st = { place: null, confirmed: false, slot: null, session: Math.random().toString(36).slice(2) + Date.now().toString(36), busy: false };

    function api(path, opts) {
        const ctl = new AbortController();
        const t = setTimeout(function () { ctl.abort(); }, 20000);
        return fetch(API + path, Object.assign({ signal: ctl.signal, headers: { 'content-type': 'application/json' } }, opts || {}))
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); })
            .finally(function () { clearTimeout(t); });
    }
    const track = function (n) { if (typeof window.trackEvent === 'function') window.trackEvent(n); };

    // ---------- turn the form on only when the backend answers ----------
    // no backend address yet (tools/set_booking_api.py fills it in): keep the email link and make no request
    if (!API) return;
    api('/api/health').then(function (d) {
        if (!d.ok) return;
        form.hidden = false;
        if (fallback) fallback.hidden = true;
        document.querySelectorAll('a[data-book]').forEach(function (a) { a.href = a.getAttribute('data-book'); });
        if (location.hash === '#book') document.getElementById('book').scrollIntoView();
    }).catch(function () { /* keep the email link */ });

    // ---------- time helpers (Central time is the calendar's time zone) ----------
    function offsetMin(ms, tz) {
        const p = {};
        new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
            .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
        return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms) / 60000);
    }
    function centralToMs(dateStr, timeStr) {
        const d = dateStr.split('-').map(Number), t = timeStr.split(':').map(Number);
        const guess = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1]);
        let ms = guess - offsetMin(guess, TZ) * 60000;
        const again = offsetMin(ms, TZ); if (again !== offsetMin(guess, TZ)) ms = guess - again * 60000;
        return ms;
    }
    const fmt = function (ms, tz, withDay) {
        return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz, hour: 'numeric', minute: '2-digit' }, withDay ? { weekday: 'long', month: 'long', day: 'numeric' } : {})).format(new Date(ms));
    };
    function label(ms) {
        let s = fmt(ms, TZ, true) + ' CT';
        if (offsetMin(ms, visitorTZ) !== offsetMin(ms, TZ)) s += ' (' + fmt(ms, visitorTZ, false) + ' your time)';
        return s;
    }

    // ---------- step 2: where ----------
    let typing = 0, active = -1, items = [];
    function closeList() { els.list.hidden = true; els.address.setAttribute('aria-expanded', 'false'); els.address.removeAttribute('aria-activedescendant'); active = -1; }
    function showList(sugs) {
        items = sugs; els.list.textContent = '';
        sugs.forEach(function (s, i) {
            const li = document.createElement('li');
            li.id = 'bkOpt' + i; li.setAttribute('role', 'option'); li.textContent = s.text;
            li.addEventListener('mousedown', function (e) { e.preventDefault(); pick(i); });
            els.list.appendChild(li);
        });
        els.list.hidden = !sugs.length;
        els.address.setAttribute('aria-expanded', String(!!sugs.length));
    }
    function highlight(i) {
        active = i;
        Array.prototype.forEach.call(els.list.children, function (li, k) { li.setAttribute('aria-selected', String(k === i)); });
        if (i >= 0) els.address.setAttribute('aria-activedescendant', 'bkOpt' + i); else els.address.removeAttribute('aria-activedescendant');
    }
    function resetPlace() {
        st.place = null; st.confirmed = false;
        els.place.hidden = true; els.modeBox.hidden = true; els.confirmed.hidden = true;
        els.confirm.hidden = false;
        refresh();
    }
    els.address.addEventListener('input', function () {
        resetPlace();
        clearTimeout(typing);
        const q = els.address.value.trim();
        if (q.length < 3) { closeList(); return; }
        typing = setTimeout(function () {
            api('/api/places?q=' + encodeURIComponent(q) + '&session=' + st.session).then(function (d) { if (d.ok) showList(d.suggestions || []); }).catch(closeList);
        }, 250);
    });
    els.address.addEventListener('keydown', function (e) {
        if (els.list.hidden) { if (e.key === 'Enter') { e.preventDefault(); lookup(); } return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(items.length - 1, active + 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(0, active - 1)); }
        else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) pick(active); else { closeList(); lookup(); } }
        else if (e.key === 'Escape') { closeList(); }
    });
    els.address.addEventListener('blur', function () { setTimeout(closeList, 120); });
    function pick(i) { const s = items[i]; closeList(); els.address.value = s.text; lookup(s.id); }
    els.find.addEventListener('click', function () { lookup(); });

    function lookup(id) {
        const q = els.address.value.trim();
        if (!id && q.length < 5) { fieldError(els.address, 'Please type the full address.'); return; }
        fieldError(els.address, '');
        els.find.disabled = true;
        api('/api/place?' + (id ? 'id=' + encodeURIComponent(id) : 'q=' + encodeURIComponent(q)) + '&session=' + st.session).then(function (d) {
            els.find.disabled = false;
            if (!d.ok) { fieldError(els.address, d.error || "I couldn't find that address."); return; }
            st.place = d.place; st.confirmed = false;
            st.session = Math.random().toString(36).slice(2) + Date.now().toString(36);   // a new suggestion session next time
            els.placeAddr.textContent = d.place.address;
            els.sat.alt = 'Satellite view of ' + d.place.address;
            els.sat.src = d.place.satellite;
            els.place.hidden = false; els.confirm.hidden = false; els.confirmed.hidden = true; els.modeBox.hidden = true;
            els.confirm.focus();
            refresh();
        }).catch(function () { els.find.disabled = false; fieldError(els.address, "I couldn't look that up just now. Please try again."); });
    }
    els.confirm.addEventListener('click', function () {
        if (!st.place) return;
        st.confirmed = true;
        els.confirm.hidden = true; els.confirmed.hidden = false;
        els.modeBox.hidden = false;
        if (st.place.inArea) {
            els.modeMsg.textContent = "You're in the " + st.place.area + " area, so I can come to you. You can also choose Zoom.";
            els.inPerson.disabled = false; els.inPerson.closest('.bk-radio').hidden = false;
            if (!els.zoom.checked) els.inPerson.checked = true;
            els.noteWrap.hidden = true;
        } else {
            els.modeMsg.textContent = "This is outside the Memphis and Gainesville areas, where I meet in person, so we'll meet by Zoom. I'll send the link with your invite.";
            els.zoom.checked = true; els.inPerson.checked = false; els.inPerson.disabled = true; els.inPerson.closest('.bk-radio').hidden = true;
            els.noteWrap.hidden = false;
        }
        track('book-place-confirmed');
        refresh();
        els.confirmed.focus();
    });
    els.change.addEventListener('click', function () { resetPlace(); els.address.focus(); els.address.select(); });

    // ---------- step 3: when ----------
    const WEEKDAY = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'], WEEKEND = ['15:00', '15:30', '16:00'];
    (function setDateRange() {
        const iso = function (ms) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); };
        els.date.min = iso(Date.now() + 86400000);
        els.date.max = iso(Date.now() + 28 * 86400000);
    })();
    function fillTimes() {
        els.time.textContent = '';
        const d = els.date.value;
        const ph = document.createElement('option'); ph.value = ''; ph.textContent = d ? 'Choose a time' : 'Choose a date first'; els.time.appendChild(ph);
        if (!d) return;
        const wd = new Date(d + 'T12:00:00Z').getUTCDay();
        (wd === 0 || wd === 6 ? WEEKEND : WEEKDAY).forEach(function (t) {
            const ms = centralToMs(d, t);
            if (ms < Date.now() + 86400000) return;      // at least 24 hours' notice
            const o = document.createElement('option'); o.value = t;
            o.textContent = fmt(ms, TZ, false) + ' CT' + (offsetMin(ms, visitorTZ) !== offsetMin(ms, TZ) ? ' (' + fmt(ms, visitorTZ, false) + ' your time)' : '');
            els.time.appendChild(o);
        });
        if (els.time.options.length === 1) ph.textContent = 'No times left that day. Please choose another date.';
    }
    els.date.addEventListener('change', function () { st.slot = null; els.slots.textContent = ''; fillTimes(); refresh(); });
    els.time.addEventListener('change', function () { st.slot = null; els.slots.textContent = ''; refresh(); });
    fillTimes();

    function chooseSlot(startIso) { st.slot = startIso; refresh(); }
    function showSuggestions(list, intro) {
        els.slots.textContent = '';
        const p = document.createElement('p'); p.className = 'bk-slots-intro'; p.textContent = intro; els.slots.appendChild(p);
        if (!list || !list.length) { p.textContent += ' Please try another day.'; return; }
        const fs = document.createElement('div'); fs.className = 'bk-slot-list'; fs.setAttribute('role', 'radiogroup'); fs.setAttribute('aria-label', 'Open times');
        list.forEach(function (s, i) {
            const id = 'bkSlot' + i, lab = document.createElement('label'), r = document.createElement('input');
            r.type = 'radio'; r.name = 'bkSlot'; r.id = id; r.value = s.start;
            r.addEventListener('change', function () { chooseSlot(s.start); });
            lab.className = 'bk-slot'; lab.htmlFor = id; lab.appendChild(r);
            const span = document.createElement('span'); span.textContent = label(Date.parse(s.start)); lab.appendChild(span);
            fs.appendChild(lab);
        });
        els.slots.appendChild(fs);
    }
    els.check.addEventListener('click', function () {
        if (!els.date.value || !els.time.value) { fieldError(els.time, 'Please choose a date and a time.'); return; }
        fieldError(els.time, '');
        els.check.disabled = true; els.slots.textContent = 'Checking my calendar…';
        api('/api/availability', { method: 'POST', body: JSON.stringify({ date: els.date.value, time: els.time.value }) }).then(function (d) {
            els.check.disabled = false;
            if (!d.ok) { els.slots.textContent = d.error || "I couldn't check the calendar just now."; return; }
            if (d.free) {
                showSuggestions([d.requested], 'That time is open. Select it to continue:');
                const r = els.slots.querySelector('input'); r.checked = true; chooseSlot(d.requested.start);
            } else {
                showSuggestions(d.suggestions, d.allowed ? "I'm busy then. These nearby times are open:" : "That time isn't one I can take. These nearby times are open:");
            }
            track('book-availability');
        }).catch(function () { els.check.disabled = false; els.slots.textContent = "I couldn't check the calendar just now. Please try again."; });
    });

    // ---------- errors and the submit button ----------
    function fieldError(input, msg) {
        const box = document.getElementById(input.id + 'Err');
        if (box) box.textContent = msg;
        if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    function missing() {
        if (!st.place) return 'Find your address and check it on the map.';
        if (!st.confirmed) return 'Confirm the place on the map ("Yes, this is the right place").';
        if (!st.slot) return 'Choose a time from my open times.';
        return '';
    }
    function refresh() {
        const m = missing();
        els.submit.setAttribute('aria-disabled', String(!!m || st.busy));
        els.why.textContent = m ? 'Before you book: ' + m : '';
        if (!m) els.error.textContent = '';   // the earlier "not yet" message no longer applies
    }
    refresh();

    function validate() {
        let first = null;
        const need = function (input, test, msg) { const bad = !test(input.value.trim()); fieldError(input, bad ? msg : ''); if (bad && !first) first = input; };
        need(els.name, function (v) { return v.length >= 1 && v.length <= 100; }, 'Please enter your name.');
        need(els.email, function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254; }, 'Please enter a valid email address.');
        need(els.org, function (v) { return v.length >= 1 && v.length <= 150; }, 'Please enter your business or organization.');
        need(els.need, function (v) { return v.length >= 5 && v.length <= 1000; }, 'Please tell me a little about what you need (at least 5 characters).');
        return first;
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        els.error.textContent = '';
        const bad = validate();
        if (bad) { bad.focus(); return; }
        const m = missing();
        if (m) { els.error.textContent = m; return; }
        if (st.busy) return;
        st.busy = true; refresh();
        els.submit.textContent = 'Booking…';
        api('/api/book', { method: 'POST', body: JSON.stringify({
            name: els.name.value, email: els.email.value, org: els.org.value, need: els.need.value,
            address: st.place.address, placeId: st.place.placeId || '', confirmedPlace: st.confirmed,
            mode: els.zoom.checked ? 'zoom' : 'in_person', note: els.note.value, start: st.slot,
            website: els.honeypot.value, openedAt: openedAt
        }) }).then(function (d) {
            st.busy = false; els.submit.textContent = 'Book my free consultation'; refresh();
            if (d.ok && d.booked) return showDone(d);
            if (d.ok && d.booked === false) return;   // hidden field filled: nothing to show
            if (d.suggestions) { st.slot = null; refresh(); showSuggestions(d.suggestions, 'Someone just took that time, or it no longer fits. These nearby times are open:'); els.slots.scrollIntoView({ block: 'center' }); return; }
            if (d.errors) { Object.keys(d.errors).forEach(function (k) { const map = { name: els.name, email: els.email, org: els.org, need: els.need, address: els.address, note: els.note, start: els.time }; if (map[k]) fieldError(map[k], d.errors[k]); }); els.error.textContent = 'Please fix the highlighted fields.'; return; }
            els.error.textContent = (d.error || 'Something went wrong, so nothing was booked.') + ' You can also email me using the link above.';
            if (fallback) fallback.hidden = false;
        }).catch(function () {
            st.busy = false; els.submit.textContent = 'Book my free consultation'; refresh();
            els.error.textContent = "I couldn't reach my calendar just now, so nothing was booked. Please try again, or email me instead.";
            if (fallback) fallback.hidden = false;
        });
    });

    function showDone(d) {
        track('book-done-' + d.mode);
        const ms = Date.parse(d.start);
        done.querySelector('.bk-done-when').textContent = label(ms);
        const where = done.querySelector('.bk-done-where');
        where.textContent = '';
        if (d.mode === 'zoom') {
            where.appendChild(document.createTextNode('By Zoom: '));
            const a = document.createElement('a'); a.href = d.joinUrl; a.textContent = 'join the meeting'; a.rel = 'noopener'; a.target = '_blank';
            where.appendChild(a);
            where.appendChild(document.createTextNode('. The link is also in your calendar invite.'));
        } else {
            where.textContent = 'In person at ' + d.address + '.';
        }
        done.querySelector('.bk-done-email').textContent = els.email.value.trim();
        form.hidden = true; done.hidden = false; done.focus();
    }
})();
