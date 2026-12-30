// The scoreboard ticker under the header: round orange lights on black, like an old football scoreboard (Kevin, 2026-12-29).
// Letters are 7 lights tall. Each pair of numbers is one column of lights, top light first.
const makeTicker = (canvas => {
  const SHAPES = {
    '!': '5F', '"': '070007', '#': '147F147F14', '$': '242A7F2A12', '%': '2313086462', '&': '3649562050', "'": '07', '(': '1C2241', ')': '41221C', '*': '2A1C7F1C2A', '+': '08083E0808', ',': '5030', '-': '08080808', '.': '6060', '/': '2010080402',
    0: '3E5149453E', 1: '427F40', 2: '7249494946', 3: '2141494D33', 4: '1814127F10', 5: '2745454539', 6: '3C4A494931', 7: '4121110907', 8: '3649494936', 9: '464949291E', ':': '14', ';': '4034', '=': '14141414', '?': '0201590906', '@': '3E415D594E',
    A: '7C1211127C', B: '7F49494936', C: '3E41414122', D: '7F4141413E', E: '7F49494941', F: '7F09090901', G: '3E41415173', H: '7F0808087F', I: '417F41', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F021C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '2649494932', T: '03017F0103', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0304780403', Z: '6159494D43',
    '•': '1C3E3E3E1C', ' ': '0000',
  };
  const ROWS = 9, SPEED = 36, HOLD = 1500, PAGE = 3200, GAP = '   •   '; // lights a second, and how long each message stands still first
  const still = matchMedia('(prefers-reduced-motion: reduce)'), ctx = canvas.getContext('2d');
  const columns = words => [...words.toUpperCase().normalize('NFD').replace(/[‘’]/g, "'")].filter(c => c in SHAPES).flatMap(c => [...SHAPES[c].match(/../g).map(x => parseInt(x, 16)), 0]);
  let text = '', first = '', lights = [], off, on, pitch = 0, wide = 0, at = 0, since = 0, drawn = null, paused = false;

  // One picture of a dark board and one of the whole message lit, so each step only copies a piece.
  function build() {
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth; if (!w) return;
    pitch = Math.max(2, Math.round(3.6 * dpr)); wide = Math.ceil(w * dpr / pitch) + 1;
    canvas.width = Math.round(w * dpr); canvas.height = ROWS * pitch; canvas.style.height = `${ROWS * pitch / dpr}px`;
    const board = (cols, lit, color) => {
      const c = document.createElement('canvas'); c.width = Math.max(1, cols * pitch); c.height = ROWS * pitch;
      const x = c.getContext('2d'); x.fillStyle = color; x.beginPath();
      for (let i = 0; i < cols; i++) for (let y = 0; y < ROWS; y++) if (lit(i, y)) { x.moveTo((i + 1) * pitch, (y + .5) * pitch); x.arc((i + .5) * pitch, (y + .5) * pitch, pitch * .46, 0, 7); }
      x.fill(); return c;
    };
    off = board(wide, () => true, '#2B1A10');
    if (still.matches) {
      // Nothing moves: the message changes a screenful at a time instead.
      const pages = [[]];
      for (const word of text.split(' ')) { const c = columns(word + ' '); if (pages.at(-1).length && pages.at(-1).length + c.length > wide - 6) pages.push([]); pages.at(-1).push(...c); }
      lights = pages.map(p => board(p.length, (i, y) => p[i] >> (y - 1) & 1 && y > 0, '#FF6700'));
    } else {
      // The message repeats, so the board is never empty.
      const one = columns(text + GAP), n = Math.max(1, one.length);
      lights = [n, board(n + wide, (i, y) => y > 0 && one[i % n] >> (y - 1) & 1, '#FF6700')];
    }
    drawn = null;
  }
  const paint = (img, from, to) => {
    ctx.fillStyle = '#16181A'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(off, 0, 0);
    ctx.drawImage(img, -from * pitch + to * pitch, 0);
  };
  function step(now) {
    requestAnimationFrame(step);
    if (!lights.length || !canvas.clientWidth) return;
    if (!since) since = now;
    if (still.matches) { const n = Math.floor((now - since) / PAGE) % lights.length; if (n !== drawn) { drawn = n; paint(lights[n], 0, 3); } return; }
    if (paused) { since = now - HOLD - at / SPEED * 1000; return; }
    const [n, img] = lights, round = HOLD + n / SPEED * 1000, t = (now - since) % round;
    at = Math.min(n - 1, Math.max(0, Math.floor((t - HOLD) * SPEED / 1000)));
    if (at !== drawn) { drawn = at; paint(img, at, 2); }
  }
  requestAnimationFrame(step);
  new ResizeObserver(() => { if (canvas.clientWidth && Math.round(canvas.clientWidth * (devicePixelRatio || 1)) !== canvas.width) build(); }).observe(canvas);
  still.addEventListener('change', build);
  canvas.addEventListener('click', () => { paused = !paused; }); // a tap stops it, and another starts it again
  // The first part is what matters most. If only the rest changed, the board keeps going from where it was.
  return (main, more = []) => {
    const all = [main, ...more].join(GAP); if (all === text) return;
    if (main !== first) { since = 0; at = 0; paused = false; }
    first = main; text = all; build();
  };
});
