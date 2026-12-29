/* One quiet entrance, with GSAP (vendor/gsap.min.js, served from this site).
   1. The hero (data-motion="hero"): its lines and Dylan's photo settle up a few pixels. Nothing starts hidden,
      so the headline and photo are readable from the first paint.
   2. The three paths: the first time the band is on screen, its top rule draws across and the paths come in.
   "Reduce motion" on, or GSAP missing: nothing moves and everything is simply there. */
(function () {
    'use strict';
    const gsap = window.gsap;
    if (!gsap || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

    const hero = document.querySelector('[data-motion="hero"]');
    if (hero) {
        const lines = hero.querySelectorAll('.hero-text > *, .ww-intro > div > *');
        const photo = hero.querySelector('.resume-photo') || hero.querySelector('.ff-photo');
        const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
        if (lines.length) tl.from(lines, { y: 10, duration: 0.6, stagger: 0.05, clearProps: 'transform' });
        if (photo) tl.from(photo, { y: 14, duration: 0.8, clearProps: 'transform' }, 0.1);
    }

    document.querySelectorAll('[data-motion="paths"]').forEach(function (band) {
        const rule = band.querySelector('.ff-paths-rule');
        const paths = band.querySelectorAll('.ff-path');
        if (!('IntersectionObserver' in window) || band.getBoundingClientRect().top < innerHeight) return;
        const io = new IntersectionObserver(function (entries) {
            if (!entries.some(function (e) { return e.isIntersecting; })) return;
            io.disconnect();
            const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
            if (rule) tl.from(rule, { scaleX: 0, duration: 0.7, ease: 'power2.inOut', clearProps: 'transform' });
            tl.from(paths, { y: 12, opacity: 0.2, duration: 0.5, stagger: 0.08, clearProps: 'transform,opacity' }, rule ? 0.1 : 0);
        }, { threshold: 0.1 });
        io.observe(band);
    });
})();
