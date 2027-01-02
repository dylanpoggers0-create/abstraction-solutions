/* "What clients say": shows real client quotes from testimonials.json, and nothing at all until there's one.
   Only entries with a permission_date are shown (the day the client agreed IN WRITING to be quoted by name).
   <section data-testimonials> shows them all (home page only). <section data-testimonials="Yike Huang"> shows just that one.
   Built with textContent, so nothing in the file can run as code. How to add one: see README.md, "Testimonials". */
(function () {
    'use strict';
    const slots = document.querySelectorAll('[data-testimonials]');
    if (!slots.length) return;
    const base = (document.querySelector('script[src*="testimonials."]') || {}).src || location.href;
    fetch(new URL('testimonials.json', base).href, { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (list) {
            const ok = (Array.isArray(list) ? list : []).filter(function (t) {
                return t && typeof t.quote === 'string' && t.quote.trim() && typeof t.name === 'string' && t.name.trim() &&
                       /^\d{4}-\d{2}-\d{2}$/.test(t.permission_date || '');
            });
            slots.forEach(function (slot) {
                const grid = slot.querySelector('.ff-quotes'), only = slot.getAttribute('data-testimonials');
                const show = only ? ok.filter(function (t) { return t.name.trim() === only; }) : ok.slice(0, 3);
                if (!show.length) return;                 // nothing approved yet: the section stays hidden
                show.forEach(function (t) {
                    const fig = document.createElement('figure');
                    fig.className = 'ff-quote';
                    const q = document.createElement('blockquote');
                    q.textContent = '“' + t.quote.trim() + '”';
                    const cap = document.createElement('figcaption');
                    const who = document.createElement('strong');
                    who.textContent = t.name.trim();
                    cap.append(who);
                    const role = [t.role, t.organization].filter(function (x) { return typeof x === 'string' && x.trim(); }).join(', ');
                    if (role) { const r = document.createElement('span'); r.textContent = role; cap.append(r); }
                    fig.append(q, cap);
                    grid.append(fig);
                });
                slot.hidden = false;
            });
        })
        .catch(function () {});
})();
