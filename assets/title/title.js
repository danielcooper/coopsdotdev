// Entry point. The menu works without WebGL; the scene and cursor are extras.
import './menu.js';

const canvas = document.getElementById('scene');
import('./scene.js')
  .then(({ startScene }) => {
    if (!startScene(canvas)) document.documentElement.classList.add('no-webgl');
  })
  .catch((err) => {
    console.warn('Title scene unavailable:', err);
    document.documentElement.classList.add('no-webgl');
  });
