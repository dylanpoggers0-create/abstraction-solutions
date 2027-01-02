/* "What clients say": shows real client quotes from testimonials.json, and nothing at all until there's one.
   Only entries with a permission_date are shown (the day the client agreed IN WRITING to be quoted by name).
   <section data-testimonials> shows them all (home page only). <section data-testimonials="Yike Huang"> shows just that one.
   Built with textContent, so nothing in the file can run as code. How to add one: see README.md, "Testimonials". */
(function () {
    'use strict';
    const slots = document.querySelectorAll('[data-testimonials]');
    if (!slots.length) return;
    const base = (document.querySelector('script[src*="testimonials."]') || {}).src || location.href;
    function face(t) {                                   // their photo, or a dashed circle with their initials
        if (typeof t.photo === 'string' && /^[\w./-]+\.(webp|jpe?g|png)$/i.test(t.photo)) {
            const img = document.createElement('img');
            img.className = 'ff-face'; img.alt = ''; img.width = 144; img.height = 144; img.loading = 'lazy'; img.src = new URL(t.photo, base).href;
            return img;
        }
        const gap = document.createElement('span');
        gap.className = 'ff-face is-empty'; gap.setAttribute('aria-hidden', 'true'); gap.title = 'Headshot to come';
        gap.textContent = t.name.trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2);
        return gap;
    }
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
                    cap.append(face(t));
                    const who = document.createElement('strong');
                    who.textContent = t.name.trim();
                    cap.append(who);
                    const role = [t.role, t.organization].filter(function (x) { return typeof x === 'string' && x.trim(); }).join(', ');
                    if (role) { const r = document.createElement('span'); r.textContent = role; cap.append(r); }
                    fig.append(q, cap);
                    grid.append(fig);
                });
                // people whose words are on the way ("waiting": true): a marked empty slot, on the full list only
                if (!only) list.filter(function (t) { return t && t.waiting === true && t.name; }).forEach(function (t) {
                    const fig = document.createElement('figure'); fig.className = 'ff-quote is-waiting';
                    const cap = document.createElement('figcaption'); cap.append(face(t));
                    const who = document.createElement('strong'); who.textContent = t.name; cap.append(who);
                    const org = document.createElement('span'); org.textContent = t.organization || ''; cap.append(org);
                    const p = document.createElement('p'), b = document.createElement('span');
                    b.className = 'todo'; b.textContent = '[TODO] Testimonial to come'; p.append(b);
                    fig.append(cap, p); grid.append(fig);
                });
                slot.hidden = false;
            });
        })
        .catch(function () {});
})();
