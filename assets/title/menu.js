// Title-screen menu: keyboard, mouse and touch, with a 3D cursor when available.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const nav = document.querySelector('.menu');
const cursorEl = document.getElementById('cursor');
const stack = [];
let current = nav.querySelector('.menu-list');
let index = 0;
let cursor = null;
let leaving = false;

const items = (list = current) => [...list.querySelectorAll('.menu-item')];

function select(i, focus = true) {
  const list = items();
  if (!list.length) return;
  index = (i + list.length) % list.length;
  list.forEach((el, j) => el.classList.toggle('is-selected', j === index));
  if (focus) list[index].focus({ preventScroll: true });
  list[index].scrollIntoView({ block: 'nearest' });
  placeCursor();
}

function placeCursor() {
  const el = items()[index];
  if (!el) return;
  const r = el.getBoundingClientRect();
  const size = Math.round(r.height * 0.95);
  cursorEl.style.width = cursorEl.style.height = `${size}px`;
  cursorEl.style.left = `${Math.round(r.left - size - 2)}px`;
  cursorEl.style.top = `${Math.round(r.top + (r.height - size) / 2)}px`;
  cursor?.resize(size);
}

function openPanel(id) {
  const panel = document.getElementById(`panel-${id}`);
  if (!panel) return;
  stack.push({ list: current, index, panel });
  panel.classList.add('is-open');
  nav.classList.add('is-dimmed');
  current = panel.querySelector('.menu-list');
  select(0);
}

function back() {
  const prev = stack.pop();
  if (!prev) return;
  prev.panel.classList.remove('is-open');
  if (!stack.length) nav.classList.remove('is-dimmed');
  current = prev.list;
  select(prev.index);
}

function activate(el, e) {
  if (!el || leaving) return;
  if (el.dataset.open) { e?.preventDefault(); openPanel(el.dataset.open); return; }
  if (el.hasAttribute('data-back')) { e?.preventDefault(); back(); return; }
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; // let new-tab clicks through
  e?.preventDefault();
  leaving = true;
  el.classList.add('is-confirm');
  cursor?.confirm();
  setTimeout(() => { location.href = el.href; }, reduceMotion ? 0 : 380);
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.key) {
    case 'ArrowDown': e.preventDefault(); select(index + 1); break;
    case 'ArrowUp': e.preventDefault(); select(index - 1); break;
    case 'Enter': case ' ': e.preventDefault(); activate(items()[index], e); break;
    case 'Escape': case 'Backspace': if (stack.length) { e.preventDefault(); back(); } break;
  }
});

document.addEventListener('click', (e) => {
  if (e.target === cursorEl) { activate(items()[index], e); return; }
  const el = e.target.closest('.menu-item');
  if (el && current.contains(el)) { activate(el, e); return; }
  if (stack.length && !e.target.closest('.panel')) { e.preventDefault(); back(); }
});

document.addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('.menu-item');
  if (!el || !current.contains(el)) return;
  const i = items().indexOf(el);
  if (i !== index) select(i);
});

document.addEventListener('focusin', (e) => {
  const el = e.target.closest?.('.menu-item');
  if (!el || !current.contains(el)) return;
  const i = items().indexOf(el);
  if (i !== index) select(i, false);
});

// Coming back via the back button restores the page from bfcache mid-confirm.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  leaving = false;
  document.querySelectorAll('.is-confirm').forEach((el) => el.classList.remove('is-confirm'));
});

// Panels also open via #hash without JS; hand that over to the JS menu.
const hashPanel = location.hash.match(/^#panel-(.+)$/);
if (hashPanel) history.replaceState(null, '', location.pathname + location.search);

select(0, false);
if (hashPanel) openPanel(hashPanel[1]);

// Keep the cursor glued to its item through scrolling, resizing and font loads.
(function follow() { placeCursor(); requestAnimationFrame(follow); })();

import('./cursor.js')
  .then(({ createCursor }) => {
    cursor = createCursor(cursorEl, { reduceMotion });
    root.classList.add(cursor ? 'has-cursor' : 'no-3d-cursor');
    placeCursor();
  })
  .catch(() => root.classList.add('no-3d-cursor'));
