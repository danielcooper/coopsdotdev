// Post pages: the footer "more posts" menu gets the spinning cursor.
// Everything else on the page is plain HTML; nothing here is needed to read a post.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const nav = document.querySelector('.post-nav');
const cursorEl = document.getElementById('cursor');

if (nav && cursorEl) {
  const items = [...nav.querySelectorAll('.menu-item')];
  let current = items[0];
  let cursor = null;
  let visible = false;
  let leaving = false;

  const select = (el) => {
    current = el;
    items.forEach((i) => i.classList.toggle('is-selected', i === el));
  };
  select(current);

  const place = () => {
    const r = current.getBoundingClientRect();
    const size = Math.round(r.height * 0.95);
    cursorEl.style.width = cursorEl.style.height = `${size}px`;
    cursorEl.style.left = `${Math.round(r.left - size - 2)}px`;
    cursorEl.style.top = `${Math.round(r.top + (r.height - size) / 2)}px`;
    cursor?.resize(size);
  };

  const follow = () => {
    if (!visible) return;
    place();
    requestAnimationFrame(follow);
  };

  nav.addEventListener('pointerover', (e) => {
    const el = e.target.closest('.menu-item');
    if (el) select(el);
  });
  nav.addEventListener('focusin', (e) => {
    const el = e.target.closest('.menu-item');
    if (el) select(el);
  });

  const go = (el, e) => {
    if (leaving || (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1))) return;
    e?.preventDefault();
    leaving = true;
    el.classList.add('is-confirm');
    cursor?.confirm();
    setTimeout(() => { location.href = el.href; }, reduceMotion ? 0 : 380);
  };
  nav.addEventListener('click', (e) => {
    const el = e.target.closest('.menu-item');
    if (el) go(el, e);
  });
  cursorEl.addEventListener('click', (e) => go(current, e));
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = false;
    items.forEach((i) => i.classList.remove('is-confirm'));
  });

  // Only load and run the 3D cursor once the menu is (nearly) on screen.
  let loading = null;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cursor?.setActive(visible);
    cursorEl.hidden = !visible;
    if (!visible) return;
    loading ??= import('./cursor.js')
      .then(({ createCursor }) => {
        cursor = createCursor(cursorEl, { reduceMotion });
        root.classList.add(cursor ? 'has-cursor' : 'no-3d-cursor');
        cursor?.setActive(visible);
      })
      .catch(() => root.classList.add('no-3d-cursor'));
    follow();
  }, { rootMargin: '200px 0px' }).observe(nav);
}
