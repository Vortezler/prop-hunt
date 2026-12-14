// Fixed-rate clock for the host. Worker timers keep running when the page's
// render loop is throttled; the main thread runs as many ticks as are due.
const TICK_MS = 1000 / 30;
let last = performance.now();
let owed = 0;

setInterval(() => {
  const now = performance.now();
  owed += (now - last) / TICK_MS;
  last = now;
  const ticks = Math.min(Math.floor(owed), 30);
  owed -= Math.floor(owed);
  if (ticks > 0) postMessage(ticks);
}, TICK_MS / 2);
