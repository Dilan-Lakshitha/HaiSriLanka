/**
 * Boot after first paint frame so the static LCP <img> in index.html can paint
 * before Angular's long parse/eval tasks contend for the main thread.
 */
let started = false;
const start = () => {
  if (started) return;
  started = true;
  import('./bootstrap').then((m) => m.bootstrap()).catch((err) => console.error(err));
};

if (typeof requestAnimationFrame === 'function') {
  requestAnimationFrame(() => {
    requestAnimationFrame(start);
  });
  // Hidden tabs and some renderers pause animation frames; never leave the page unbooted.
  setTimeout(start, 1500);
} else {
  setTimeout(start, 0);
}
