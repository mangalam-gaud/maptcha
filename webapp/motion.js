// Maptcha webapp motion: hero intro, 3D tilt on the screenshot frame,
// scroll parallax + reveals, reading progress. Everything is enhancement
// only: if GSAP failed to load or the user prefers reduced motion, the page
// renders fully visible with no animation (all tweens use gsap.from).
(function () {
  'use strict';
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  gsap.registerPlugin(ScrollTrigger);

  // Reading progress bar (guide + home).
  const bar = document.querySelector('#scroll-progress');
  if (bar) {
    gsap.to(bar, {
      scaleX: 1, ease: 'none',
      scrollTrigger: { start: 0, end: 'max', scrub: 0.3 },
    });
  }

  // Hero intro timeline.
  const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
  intro
    .from('.hero-copy > *', { y: 26, opacity: 0, duration: 0.7, stagger: 0.09 })
    .from('.shot-frame', { y: 44, opacity: 0, rotationX: 10, duration: 0.9 }, '-=0.45');

  // Parallax: screenshot drifts down slower, copy drifts up slower, on scroll.
  gsap.to('.shot-frame', {
    y: 36, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.hero-copy', {
    y: -24, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });

  // 3D tilt on the screenshot frame (fine pointers only; subtle angles).
  const frame = document.querySelector('.shot-frame');
  const hero = document.querySelector('.hero');
  if (frame && hero && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const rX = gsap.quickTo(frame, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const rY = gsap.quickTo(frame, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    gsap.set(frame, { transformPerspective: 1000 });
    hero.addEventListener('mousemove', (e) => {
      const r = frame.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      rY(px * 7);
      rX(-py * 7);
    });
    hero.addEventListener('mouseleave', () => { rX(0); rY(0); });
  }

  // Scroll reveals: each section's blocks rise in, staggered. Created
  // top-to-bottom so ScrollTrigger refresh order is document order.
  document.querySelectorAll('.section, .guide').forEach((scope) => {
    const items = scope.querySelectorAll(':scope > *');
    if (!items.length) return;
    gsap.from(items, {
      y: 26, opacity: 0, duration: 0.75, ease: 'power3.out', stagger: 0.08,
      scrollTrigger: { trigger: scope, start: 'top 85%', toggleActions: 'play none none none' },
    });
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
