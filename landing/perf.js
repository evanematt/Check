// Shared performance switches for the hero's animation loops (loaded first, deferred).
//   heroOn()  — the hero is on screen and the tab is visible; loops skip their work otherwise.
//   LOWPOWER  — phones / tablets: lower canvas resolution, fewer particles, no title "boil" filter.
(() => {
  window.LOWPOWER = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  window.HERO_DPR = Math.min(devicePixelRatio || 1, window.LOWPOWER ? 1.25 : 1.75);
  let inView = true;
  const hero = document.querySelector('.hero');
  if (hero) new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { rootMargin: '80px' }).observe(hero);
  window.heroOn = () => inView && document.visibilityState === 'visible';
  if (window.LOWPOWER) document.documentElement.classList.add('lowpower');
})();
