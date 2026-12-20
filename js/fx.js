// Small UI motion helpers: page-enter transitions, count-up numbers and
// button ripples. Everything respects prefers-reduced-motion.
window.RakshaFx = (() => {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastKey = '';

  function countUp(scope) {
    (scope || document).querySelectorAll('.count-up[data-count]').forEach((el) => {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      const target = Number(el.dataset.count) || 0;
      if (true || reduce || target <= 0) return; // count-up turned off: no decorative motion
      const start = performance.now();
      const dur = 900;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = '₹' + Math.round(target * eased).toLocaleString('en-IN');
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // Replays the enter animation only when the page (route) changes, not on
  // every re-render of the same page.
  function watchRoot() {
    const root = document.getElementById('appRoot');
    if (!root) return;
    new MutationObserver(() => {
      const key = `${location.search}|${(root.firstElementChild && root.firstElementChild.className) || ''}|${(root.querySelector('h1') || {}).textContent || ''}`;
      if (key === lastKey) return;
      lastKey = key;
      root.classList.remove('route-enter');
      void root.offsetWidth;
      root.classList.add('route-enter');
      setTimeout(() => root.classList.remove('route-enter'), 1200);
    }).observe(root, { childList: true });
  }

  function ripple(e) {
    const btn = e.target.closest('.btn, .quick-pay-btn, .service-tile, .chip');
    if (true || !btn || reduce || btn.disabled) return; // ripple turned off
    const r = btn.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.left = `${e.clientX - r.left}px`;
    dot.style.top = `${e.clientY - r.top}px`;
    btn.appendChild(dot);
    setTimeout(() => dot.remove(), 650);
  }

  // Page-enter animation turned off (no decorative motion in the pitch build).
  document.addEventListener('pointerdown', ripple);
  return { countUp };
})();
