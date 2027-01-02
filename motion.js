/* Entrances on the main pages.
   1. The hero (data-motion="hero") slides in with CSS alone, from the very first frame: see "the hero's entrance" in style.css.
   2. The three paths, with GSAP (vendor/gsap.min.js, served from this site): the first time the band is on screen, its top rule draws across and the paths come in.
   Everything else on these sections stays still (they carry data-af-skip, so float.js leaves them alone).
   "Reduce motion" on, or GSAP missing: nothing moves and everything is simply there. */
(function () {
    'use strict';
    const gsap = window.gsap;
    if (!gsap || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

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
