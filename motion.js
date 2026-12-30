/* One quiet entrance, with GSAP (vendor/gsap.min.js, served from this site).
   The hero stays still, so the headline and Dylan's photo are simply there from the first paint.
   The three paths: the first time the band scrolls into view, its top rule draws across and the paths come in.
   "Reduce motion" on, or GSAP missing: nothing moves and everything is simply there. */
(function () {
    'use strict';
    const gsap = window.gsap;
    if (!gsap || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

    document.querySelectorAll('[data-motion="paths"]').forEach(function (band) {
        const rule = band.querySelector('.ff-paths-rule');
        const paths = band.querySelectorAll('.ff-path');
        if (!('IntersectionObserver' in window)) return;
        let first = true;
        const io = new IntersectionObserver(function (entries) {
            const seen = entries.some(function (e) { return e.isIntersecting; });
            if (first) { first = false; if (seen || entries[0].boundingClientRect.top < innerHeight) io.disconnect(); return; }   // already on screen: leave it still
            if (!seen) return;
            io.disconnect();
            const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
            if (rule) tl.from(rule, { scaleX: 0, duration: 0.7, ease: 'power2.inOut', clearProps: 'transform' });
            tl.from(paths, { y: 12, opacity: 0.2, duration: 0.5, stagger: 0.08, clearProps: 'transform,opacity' }, rule ? 0.1 : 0);
        }, { threshold: 0.1 });
        io.observe(band);
    });
})();
