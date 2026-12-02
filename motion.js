/* One orchestrated entrance, with GSAP (vendor/gsap.min.js, served from this site).
   1. The hero (data-motion="hero"): its lines rise in one after another, then Dylan's photo comes up with its glow.
   2. The three paths: the first time the band is on screen, its top rule draws across and the paths come in.
   Everything else on these sections stays still (they carry data-af-skip, so float.js leaves them alone).
   "Reduce motion" on, or GSAP missing: nothing moves and everything is simply there. */
(function () {
    'use strict';
    const gsap = window.gsap;
    if (!gsap || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

    const hero = document.querySelector('[data-motion="hero"]');
    if (hero) {
        const lines = hero.querySelectorAll('.hero-text > *, .ww-intro > div > *');
        const photo = hero.querySelector('.resume-photo') || hero.querySelector('.ff-photo');
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        if (lines.length) tl.from(lines, { y: 26, opacity: 0, duration: 0.7, stagger: 0.075, clearProps: 'transform,opacity' });
        if (photo) tl.from(photo, { y: 18, scale: 0.94, opacity: 0, duration: 0.9, clearProps: 'transform,opacity' }, 0.18);
    }

    document.querySelectorAll('[data-motion="paths"]').forEach(function (band) {
        const rule = band.querySelector('.ff-paths-rule');
        const paths = band.querySelectorAll('.ff-path');
        gsap.set(paths, { opacity: 0, y: 18 });
        if (rule) gsap.set(rule, { scaleX: 0 });
        const play = function () {
            const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
            if (rule) tl.to(rule, { scaleX: 1, duration: 0.9, ease: 'power2.inOut' });
            tl.to(paths, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, clearProps: 'transform,opacity' }, rule ? 0.25 : 0);
        };
        if (!('IntersectionObserver' in window)) return play();
        const io = new IntersectionObserver(function (entries) {
            if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); play(); }
        }, { threshold: 0.25 });
        io.observe(band);
    });
})();
