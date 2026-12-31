/* Dylan's resume, as a carousel that opens from his photo.
   Any <img data-resume> becomes a button (keyboard and screen-reader friendly). Clicking it opens a dialog that
   grows out of the photo, with one resume section per slide: swipe, scroll, the arrow buttons, the dots or the
   ← → keys move between them; Esc, the close button or a click outside closes it and puts focus back on the photo.
   "Reduce motion" turns every animation off. Built from plain text (no innerHTML), so nothing here can run as code.
   Public site rules: no client names, no phone number, no prices, and the AI architecture isn't named. */
(function () {
    'use strict';
    if (window.__resumeCarousel) return;
    window.__resumeCarousel = true;

    const CONSULT = '/consult.html#book';
    const CLARIFIER = "The visit is free. Designing solutions around your workflows is billed by the hour, and I'll email the rate before it starts.";

    // Each slide: a label, a heading, and blocks. A block is {title, meta, points[]} or {chips[]} or {lines[]}.
    const SLIDES = [
        { label: 'Resume', title: 'Dylan Pogue', intro: true,
          lines: ['Founder & CEO, Abstraction Solutions',
                  'B.S. Computer Science and Digital Arts & Sciences, University of Florida',
                  'Memphis, TN and Gainesville, FL'],
          lead: 'I teach how AI actually works, help teams pick tools that fit how they already work, and build private tools when an off-the-shelf product isn’t enough.' },
        { label: 'Education', title: 'Where I study',
          blocks: [
              { title: 'University of Florida', meta: 'B.S. Computer Science and Digital Arts & Sciences · Expected 2030 · GPA 4.0',
                points: ['Study abroad: Maynooth University, Ireland, Sept–Oct 2026'] },
              { title: 'Christian Brothers High School', meta: 'Memphis, TN · GPA 4.5' }] },
        { label: 'Research', title: 'What I’m investigating',
          blocks: [
              { title: 'Low-power AI architecture', meta: 'Independent research · 2026 · public preprint',
                points: ['Designed an architecture that replaces floating-point matrix math, for small devices with little power.',
                         'Averaged 91.15% accuracy across five benchmark datasets at about 30× lower estimated energy than a small transformer baseline.',
                         'Built the simulation, benchmarking and visualization tools in PyTorch, Matplotlib and Tkinter.'] },
              { title: 'HydroCart', meta: 'Hydroponic research test bed · 2026',
                points: ['A six-plant test bed whose Arduino and Raspberry Pi sensor data tests forecasts at 30-minute, 6-hour and 24-hour horizons against five baseline methods.'] }] },
        { label: 'Experience', title: 'Abstraction Solutions',
          blocks: [
              { title: 'Founder & CEO', meta: 'Sept 2026 – present',
                points: ['Founded and lead an AI education and software company for small businesses and nonprofits.',
                         'Built this site’s platform end to end: instant AI estimates, customer accounts, order tracking and secure online payments (Python, FastAPI, PostgreSQL).',
                         'Protected it with 700+ automated tests, row-level database security, rate limits and spam filtering.',
                         'Built a free AI education platform: 27 lessons, a 60-question quiz bank and an in-browser AI Playground.'] }] },
        { label: 'Experience', title: 'Before and alongside',
          blocks: [
              { title: 'Castle Retail Group', meta: 'Software Engineering Intern & Automation Consultant · Aug–Oct 2026',
                points: ['Built Python pipelines that consolidate sales, inventory and shipment data, saving 4–5 hours of processing a week.',
                         'Automated payroll reporting and built a regression model on historical sales to inform unit pricing.'] },
              { title: 'High school computer science department', meta: 'Department Intern, Memphis · Aug 2026 – present',
                points: ['Help teach introductory CS and Python AI to about 30 students.',
                         'Built and deployed a school AI assistant, now used by all faculty.'] },
              { title: 'Mathnasium', meta: 'Mathematics Instructor · Mar 2026 – present',
                points: ['Tutor 15–20 K–12 students per shift; built a Chrome extension for instructor logging used across multiple locations.'] }] },
        { label: 'Skills', title: 'What I work with',
          blocks: [
              { title: 'Languages', chips: ['Python', 'C', 'SQL', 'JavaScript', 'HTML/CSS', 'C++'] },
              { title: 'Machine learning & data', chips: ['PyTorch', 'Regression', 'Decision trees', 'Random forests', 'Genetic algorithms', 'Time-series forecasting', 'RAG', 'Data pipelines'] },
              { title: 'Platforms', chips: ['FastAPI', 'PostgreSQL', 'Stripe', 'Gemini API', 'Render', 'GitHub Actions'] },
              { title: 'Hardware & tools', chips: ['Arduino', 'Raspberry Pi', 'Fusion 360', 'Matplotlib', 'Tkinter'] }] },
        { label: 'Leadership & honors', title: 'Outside the code',
          blocks: [
              { title: 'Leadership', points: ['Interact Club President (2 years) and District Council member; designed the district youth conference.',
                                              'Sergeant at Arms of a local service club (the youngest ever) and RYLA Ambassador.',
                                              'Rise Against Hunger volunteer: helped package 20,000 meals.'] },
              { title: 'Honors', chips: ['MAJEC Design Competition, 1st Place', 'Aerospace Engineering Award', 'Computer Science Award', 'Paul Harris Fellow', 'Tennessee Seal of Biliteracy (Spanish)'] }] },
        { label: 'Next step', title: 'Let’s talk about your work', end: true }
    ];

    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    const base = (document.querySelector('script[src*="resume."]') || {}).src || location.href;
    const photoSrc = new URL('dylan.jpg', base).href;

    let dialog = null, track = null, dots = [], counter = null, bar = null, prevBtn = null, nextBtn = null, opener = null, current = 0;

    function build() {
        dialog = el('dialog', 'resume-dialog');
        dialog.setAttribute('aria-labelledby', 'resumeTitle');
        dialog.setAttribute('data-af-skip', '');   // float.js leaves it still: a resume shouldn't wobble
        const shell = el('div', 'resume-shell');
        const head = el('div', 'resume-head');
        const who = el('div', 'resume-who');
        const avatar = el('img', 'resume-avatar'); avatar.src = photoSrc; avatar.alt = ''; avatar.width = 56; avatar.height = 56;
        const name = el('div', 'resume-name');
        const h = el('h2', null, 'Dylan Pogue'); h.id = 'resumeTitle';
        name.append(h, el('span', null, 'Resume'));
        who.append(avatar, name);
        counter = el('span', 'resume-count'); counter.setAttribute('aria-live', 'polite');
        const close = el('button', 'resume-close'); close.type = 'button'; close.setAttribute('aria-label', 'Close resume');
        close.append(svg('M6 6l12 12M18 6L6 18'));
        close.addEventListener('click', hide);
        head.append(who, counter, close);

        bar = el('div', 'resume-bar'); bar.append(el('span'));

        track = el('div', 'resume-track'); track.tabIndex = 0; track.setAttribute('aria-roledescription', 'carousel');
        track.setAttribute('aria-label', 'Resume sections');
        SLIDES.forEach(function (s, i) { track.append(slide(s, i)); });

        const nav = el('div', 'resume-nav');
        prevBtn = el('button', 'resume-arrow'); prevBtn.type = 'button'; prevBtn.setAttribute('aria-label', 'Previous section'); prevBtn.append(svg('M15 5l-7 7 7 7'));
        nextBtn = el('button', 'resume-arrow'); nextBtn.type = 'button'; nextBtn.setAttribute('aria-label', 'Next section'); nextBtn.append(svg('M9 5l7 7-7 7'));
        prevBtn.addEventListener('click', function () { go(current - 1); });
        nextBtn.addEventListener('click', function () { go(current + 1); });
        const dotRow = el('div', 'resume-dots');
        dots = SLIDES.map(function (s, i) {
            const d = el('button', 'resume-dot'); d.type = 'button';
            d.setAttribute('aria-label', (i + 1) + ': ' + s.label + (s.label === s.title ? '' : ', ' + s.title));
            d.addEventListener('click', function () { go(i); });
            dotRow.append(d); return d;
        });
        nav.append(prevBtn, dotRow, nextBtn);

        shell.append(head, bar, track, nav);
        dialog.append(shell);
        document.body.append(dialog);

        // a click on the dim backdrop (outside the card) closes it
        dialog.addEventListener('click', function (e) { if (e.target === dialog) hide(); });
        dialog.addEventListener('cancel', function (e) { e.preventDefault(); hide(); });
        dialog.addEventListener('keydown', function (e) {
            if (e.target.closest && e.target.closest('a')) return;
            if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
            if (e.key === 'Home') { e.preventDefault(); go(0); }
            if (e.key === 'End') { e.preventDefault(); go(SLIDES.length - 1); }
        });
        // which slide is showing (swipes and trackpads move the track directly)
        // (while an arrow, dot or key is moving it, wait until it arrives so the dots don't flicker)
        let t = null;
        track.addEventListener('scroll', function () {
            clearTimeout(t);
            if (target !== null) {
                if (Math.abs(track.scrollLeft - target * track.clientWidth) < 2) { mark(target); target = null; }
                return;
            }
            t = setTimeout(function () { mark(Math.round(track.scrollLeft / track.clientWidth)); }, 90);
        }, { passive: true });
    }

    function svg(d) {
        const ns = 'http://www.w3.org/2000/svg';
        const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
        const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d);
        s.append(p); return s;
    }

    function slide(s, i) {
        const sec = el('section', 'resume-slide' + (s.intro ? ' is-intro' : '') + (s.end ? ' is-end' : ''));
        sec.setAttribute('role', 'group'); sec.setAttribute('aria-roledescription', 'slide');
        sec.setAttribute('aria-label', (i + 1) + ' of ' + SLIDES.length + ': ' + s.label);
        const inner = el('div', 'resume-inner');
        inner.append(el('span', 'resume-label', s.label));
        if (s.intro) {
            const top = el('div', 'resume-intro');
            const img = el('img', 'resume-portrait'); img.src = photoSrc; img.alt = 'Dylan Pogue'; img.width = 560; img.height = 560;
            const txt = el('div');
            txt.append(el('h3', 'resume-big', s.title));
            s.lines.forEach(function (l) { txt.append(el('p', 'resume-line', l)); });
            top.append(img, txt);
            inner.append(top, el('p', 'resume-lead', s.lead));
            const hint = el('p', 'resume-hint', 'Swipe or use the arrows to read on');
            inner.append(hint);
        } else if (s.end) {
            inner.append(el('h3', 'resume-big', s.title));
            inner.append(el('p', 'resume-lead', 'I meet in person in Memphis and Gainesville, or by Google Meet if you’re elsewhere. Email me what you’re working on.'));
            const a = el('a', 'pill primary', 'Book a free consultation'); a.href = CONSULT;
            const more = el('a', 'resume-more', 'See how I work'); more.href = new URL('consult.html', base).href;
            const row = el('div', 'resume-actions'); row.append(a, more);
            inner.append(row, el('p', 'ff-clarifier', CLARIFIER));
        } else {
            inner.append(el('h3', 'resume-heading', s.title));
            s.blocks.forEach(function (b) {
                const box = el('div', 'resume-block');
                box.append(el('h4', null, b.title));
                if (b.meta) box.append(el('p', 'resume-meta', b.meta));
                if (b.points) {
                    const ul = el('ul');
                    b.points.forEach(function (p) { ul.append(el('li', null, p)); });
                    box.append(ul);
                }
                if (b.chips) {
                    const c = el('div', 'resume-chips');
                    b.chips.forEach(function (p) { c.append(el('span', null, p)); });
                    box.append(c);
                }
                inner.append(box);
            });
        }
        sec.append(inner);
        return sec;
    }

    function mark(i) {
        i = Math.max(0, Math.min(SLIDES.length - 1, i));
        current = i;
        Array.prototype.forEach.call(track.children, function (s, k) {
            s.classList.toggle('is-active', k === i);
            s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
            s.inert = k !== i;
        });
        dots.forEach(function (d, k) { d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
        counter.textContent = (i + 1) + ' / ' + SLIDES.length;
        bar.firstChild.style.setProperty('--p', ((i + 1) / SLIDES.length).toFixed(4));
        prevBtn.disabled = i === 0;
        nextBtn.disabled = i === SLIDES.length - 1;
    }
    let target = null, targetTimer = null;
    function go(i) {
        i = Math.max(0, Math.min(SLIDES.length - 1, i));
        target = i;
        clearTimeout(targetTimer);
        targetTimer = setTimeout(function () { target = null; }, 1200);   // in case the scroll never quite lands
        track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
        mark(i);
    }

    function show(from) {
        if (!dialog) build();
        opener = from;
        dialog.showModal();
        document.documentElement.classList.add('resume-open');
        track.scrollLeft = 0; mark(0);
        // grow out of the photo that was clicked
        if (!reduce && from && dialog.animate) {
            const a = from.getBoundingClientRect(), shell = dialog.firstChild, b = shell.getBoundingClientRect();
            const dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
            const s = Math.max(0.15, Math.min(a.width / b.width, a.height / b.height));
            shell.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', opacity: 0.2, borderRadius: '40px' },
                           { transform: 'none', opacity: 1, borderRadius: '26px' }],
                          { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
        nextBtn.focus();
    }
    function hide() {
        if (!dialog || !dialog.open) return;
        const done = function () { dialog.close(); document.documentElement.classList.remove('resume-open'); if (opener) opener.focus(); };
        if (reduce || !dialog.animate) return done();
        dialog.firstChild.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(16px) scale(.96)', opacity: 0 }],
                                  { duration: 200, easing: 'ease-in' }).onfinish = done;
    }

    function enhance() {
        document.querySelectorAll('img[data-resume]').forEach(function (img) {
            let btn = img.parentNode;
            if (btn.classList.contains('resume-photo')) {
                // the page already wraps the photo: enhance it in place so the picture is never moved or repainted
                if (btn.hasAttribute('aria-haspopup')) return;
                btn.setAttribute('role', 'button');
                btn.tabIndex = 0;
                btn.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(btn); }
                });
            } else {
                btn = el('button', 'resume-photo ' + (img.getAttribute('data-resume') || ''));
                btn.type = 'button';
                img.parentNode.insertBefore(btn, img);
                btn.append(img);
            }
            btn.setAttribute('aria-haspopup', 'dialog');
            btn.setAttribute('aria-label', 'View resume: Dylan Pogue');   // starts with the words the label shows
            if (img.getAttribute('data-resume') !== 'small') btn.append(el('span', 'resume-tag', 'View resume'));
            btn.addEventListener('click', function () { show(btn); });
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enhance);
    else enhance();
})();
