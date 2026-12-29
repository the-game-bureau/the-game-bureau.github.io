/* The tuck box: solid green with the logo (Kevin's pick, December 2026). Needs version.js, letters.js, cards.js, cards.css and box.css.
   ParlayBox.home() is the Letter page to make at home, flat(size, lines) is the flat box for a printer, and scene(size) is the
   finished box. Sizes are in inches: W, H and D are the box. */
(function () {
  // A printer's cards are thinner. The home size leaves room for 54 cards on heavy card stock, cut by hand.
  const PRINTER = { W: 2.6, H: 3.6, D: .75 }, HOME = { W: 2.65, H: 3.65, D: .85 };
  const GLUE = .55, TUCK = .46, DUST = .8;   // the glue tab, the tucks at both ends, and the four small flaps, about as on MakePlayingCards' box
  const BLEED = .125, NOTCH = .3;            // the thumb notch's radius, at the top of the back
  const n = v => `calc(${v}*var(--i))`;

  // The lettering from cards.js in any color, sized by its width in inches. Full Deck, or Short Stack without the black edge.
  function word(text, width, { face = 'var(--green)', short } = {}) {
    let x = 11;
    const gap = short ? 4 : 12;
    const row = [...text].map(c => { const [w, d] = LETTERS[c], at = x; x += w + gap; return d && `<path transform="translate(${at} 80)" d="${d}"/>`; }).join('');
    const w = x - gap + 11, g = (c, s) => `<g fill="${c}"${s ? ` stroke="${c}" stroke-width="${s}"` : ''}>${row}</g>`;
    return `<svg viewBox="0 0 ${w} 91" role="img" aria-label="${text}" style="display:block;flex:none;width:${n(width)};height:${n(width * 91 / w)}">${short ? g('#fff', 10) + g('var(--ink)') : g('var(--ink)', 17) + g('#fff', 13) + g(face)}</svg>`;
  }
  const area = (color, inner) => `<div class="area" style="background:var(--${color})">${inner}</div>`;
  const LOGO = '<img class="logo" src="./images/logo-overlap.svg" alt="">';
  const side = area('yellow', '') + `<div class="turn">${word('PARLAY CARDS', 2.5, { short: 1 })}</div>`;
  const PANELS = {
    front: area('green', `<div>${word('PARLAY', 1.98)}<div style="height:${n(.06)}"></div>${word('CARDS', 1.98)}</div>${LOGO}<div class="h tag">A card game to play while you<br>watch American football.</div>`),
    back: area('orange', `${word('PARLAY CARDS', 1.98, { face: 'var(--orange)' })}<div class="show">${ParlayCards.parlay('td', 0, 'odd')}</div>
      <p>Before each drive, build a parlay with up to three cards. The more you get right, the more you score.</p>
      <div class="h facts"><div class="qr"><img src="./images/parlaycards-qr.svg" alt="QR code for the rule book and score card"><span>RULE BOOK +<br>SCORE CARD</span></div><div>54 CARDS<br>1 TO 6 PLAYERS</div></div>`),
    left: side, right: side,
    top: area('green', word('PARLAY CARDS', 1.9, { short: 1 })),
    bottom: area('green', `<div class="url">${ParlayCards.ADDRESS}<small>Version ${PARLAY_VERSION}</small></div>`),
  };
  const KIND = { back: 'backside', left: 'side', right: 'side', top: 'cap', bottom: 'cap' };
  const panel = (k, w, h, css, more = '') => `<div class="pn ${KIND[k] || ''}" style="width:${n(w)};height:${n(h)};${css}">${PANELS[k]}${more}</div>`;

  // The flat box, seen from the outside: glue tab, back, left side, front, right side. The top hangs on the front and the bottom on the
  // back, as on MakePlayingCards' box (mpc below), so the box made at home matches the printed one (Kevin, December 29, 2026).
  // lines: 'printer' has pink cut lines and blue fold lines. 'home' has black cut lines and thin gray fold lines, and its words are
  // on the tab and flaps, which are out of sight once the box is closed.
  const tuckLogo = (x, y) => `<img src="./images/logo-overlap.svg" alt="" style="width:${n(.72)};left:${n(x - .36)};top:${n(y)};transform:translateY(-50%)">`;
  function flat({ W, H, D }, lines) {
    const xB = GLUE, xL = xB + W, xF = xL + D, xR = xF + W, xE = xR + D, y0 = TUCK + D, y1 = y0 + H, yE = y1 + D + TUCK;
    const at = (x, y) => `left:${n(x + BLEED)};top:${n(y + BLEED)}`;
    const mark = (x, y, w, h, text, css = '') => `<div class="mark" style="${at(x, y)};width:${n(w)};height:${n(h)};${css}">${text}</div>`;
    let art = panel('back', W, H, at(xB, y0)) + panel('left', D, H, at(xL, y0)) + panel('front', W, H, at(xF, y0)) + panel('right', D, H, at(xR, y0))
      + panel('top', W, D, at(xF, TUCK)) + panel('bottom', W, D, at(xB, y1))
      + tuckLogo(xF + W / 2 + BLEED, TUCK / 2 + BLEED) + tuckLogo(xB + W / 2 + BLEED, yE - TUCK / 2 + BLEED);
    if (lines === 'home') {
      art += `<div class="mark glue" style="${at(0, y0)};width:${n(GLUE)};height:${n(H)};clip-path:polygon(100% 0,0 ${n(.15)},0 calc(100% - ${n(.15)}),100% 100%)"><span>GLUE HERE</span></div>`
        + [xL, xR].map(x => mark(x, y0 - DUST, D, DUST, 'FOLD<br>IN') + mark(x, y1, D, DUST, 'FOLD<br>IN')).join('');
    }
    // The small flaps, up at the top (s = -1) and down at the bottom (s = 1). The side at a slants, and the side at b is next to a big flap.
    const dust = (a, b, y, s) => { const d = Math.sign(b - a); return [[a, y], [a + d * .03, y + s * .25], [a + d * .09, y + s * .33], [a + d * .12, y + s * DUST], [b - d * .06, y + s * DUST], [b, y]]; };
    const go = points => points.map(([x, y]) => `L${x} ${y}`).join('');
    const r = .25;
    const cut = `M${xB} ${y0}L0 ${y0 + .15}V${y1 - .15}L${xB} ${y1}V${y1 + D}L${xB + .03} ${y1 + D + .05}V${yE - r}Q${xB + .03} ${yE} ${xB + .03 + r} ${yE}H${xL - .03 - r}Q${xL - .03} ${yE} ${xL - .03} ${yE - r}V${y1 + D + .05}L${xL} ${y1 + D}V${y1}`
      + go(dust(xF, xL, y1, 1).reverse()) + go(dust(xR, xE, y1, 1)) + go(dust(xE, xR, y0, -1))
      + `V${TUCK}L${xR - .03} ${TUCK - .05}V${r}Q${xR - .03} 0 ${xR - .03 - r} 0H${xF + .03 + r}Q${xF + .03} 0 ${xF + .03} ${r}V${TUCK - .05}L${xF} ${TUCK}V${y0}`
      + go(dust(xL, xF, y0, -1).reverse()) + `H${xB + W / 2 + NOTCH}A${NOTCH} ${NOTCH} 0 0 1 ${xB + W / 2 - NOTCH} ${y0}Z`;
    const fold = [xB, xL, xF, xR].map(x => `M${x} ${y0}V${y1}`).join('') + `M${xF} ${TUCK}H${xR}M${xB} ${y1 + D}H${xL}M${xL} ${y0}H${xE}M${xB} ${y1}H${xF}M${xR} ${y1}H${xE}`;
    const w = xE + 2 * BLEED, h = yE + 2 * BLEED;
    const [c, f] = lines === 'home' ? ['#16181A', '#6B7076'] : ['#E6007E', '#009FE3'];
    const over = lines ? `<svg viewBox="${-BLEED} ${-BLEED} ${w} ${h}" style="left:0;top:0;width:${n(w)};height:${n(h)}" fill="none"><path d="${cut}" stroke="${c}" stroke-width=".012"/><path d="${fold}" stroke="${f}" stroke-width=".01" stroke-dasharray=".07 .05"/></svg>` : '';
    return { w, h, html: `<div class="flat" style="width:${n(w)};height:${n(h)}">${art}${over}</div>` };
  }

  // MakePlayingCards' own poker tuck box for up to 55 cards on S30 stock (their file poker20_5mm.pdf, checked December 29, 2026).
  // Their sheet is 19 x 13 inches and the box can't move on it. Numbers are points from the top left, copied from that file.
  // The white borders run into the bleed, so the art needs none.
  const MPC = {
    back: [462.04, 340.13, 647.71, 596.97], left: [647.71, 340.13, 705.82, 596.4], front: [705.82, 339.6, 891.49, 595.84],
    right: [891.49, 340.16, 948.47, 595.84], top: [705.82, 280.91, 891.49, 339.6], bottom: [462.04, 596.97, 647.71, 655.09],
  };
  const MPC_TUCKS = [[798.65, 264.5], [554.9, 671]];   // the middles of the two tucks
  const MPC_LINES = {
    bleed: 'M486.42 696.47C469.33 696.35 455.37 682.39 455.25 665.35L455.25 663.59L454.4 663.59L454.4 602.62L411.03 590.34L411.03 344.94L460.93 331.63L530.03 331.63C536.68 331.63 542.37 336.16 543.85 342.64C545.03 347.85 549.57 351.48 554.9 351.48C560.24 351.48 564.78 347.85 565.96 342.67C567.44 336.18 573.13 331.66 579.78 331.66L640.35 331.66L640.35 318.22L646.21 312.33L648.39 272.41L699.03 272.41L699.03 270.71C699.03 253.52 713.01 239.53 730.2 239.53L867.12 239.53C884.31 239.53 898.29 253.52 898.29 270.71L898.29 272.41L948.93 272.41L951.11 312.33L956.97 318.22L956.97 606.53L953.85 605.83L953.85 663.59L892.17 663.59L889.99 623.64L884.13 617.75L884.13 604.34L713.19 604.34L713.19 617.75L707.33 623.64L705.14 663.59L654.51 663.59L654.51 665.29C654.39 682.39 640.43 696.35 623.4 696.47Z',
    cut: 'M462.04 340.13L419.53 351.47V583.91L460.06 595.39L462.9 598.96V655.09H463.75V665.29C463.84 677.78 473.94 687.88 486.42 687.97H623.34C635.82 687.88 645.92 677.78 646.01 665.29V655.09H646.86V598.39L649.41 595.84L651.97 598.39V655.09H697.09L699.02 619.94L704.69 614.24V595.84H892.63V614.24L898.3 619.94L900.22 655.09H945.35V598.39L948.47 595.9V321.73L942.8 316.03L940.88 280.91H895.75V337.6L893.19 340.16L890.64 337.6V280.91H889.79V270.71C889.79 258.18 879.64 248.03 867.12 248.03H730.2C717.68 248.03 707.53 258.18 707.53 270.71V280.91H706.67V337.6L704.12 340.16L701.57 337.6V280.91H656.44L654.52 316.03L648.85 321.73V340.16H579.78C577.14 340.16 574.84 341.98 574.25 344.56C572.19 353.59 564.16 359.99 554.9 359.98C545.64 359.98 537.61 353.57 535.56 344.54C534.97 341.96 532.68 340.13 530.03 340.13Z',
    fold: 'M462.04 340.13V596.6M647.71 340.13V596.46M705.82 339.5V595.84M891.49 339.5V595.84M706.25 339.02H891.07M705.82 373.01H891.49M462.3 596.97H647.32M648.85 340.16H704.12M893.19 340.16H948.47M649.41 595.84H704.69M892.63 595.84H947.9M729.92 282.05H867.4M486.14 653.95H623.62',
  };
  function mpc(lines) {
    const pt = v => (v / 72).toFixed(4);
    const art = Object.entries(MPC).map(([k, [x, y, x2, y2]]) => panel(k, pt(x2 - x), pt(y2 - y), `left:${n(pt(x))};top:${n(pt(y))}`)).join('')
      + MPC_TUCKS.map(([x, y]) => tuckLogo(x / 72, y / 72)).join('');
    const over = lines ? `<svg viewBox="0 0 1368 936" style="left:0;top:0;width:${n(19)};height:${n(13)}" fill="none"><path d="${MPC_LINES.bleed}" stroke="#6B7076" stroke-width=".7"/><path d="${MPC_LINES.cut}" stroke="#E6007E"/><path d="${MPC_LINES.fold}" stroke="#009FE3" stroke-dasharray="5 3.5"/></svg>` : '';
    return { w: 19, h: 13, html: `<div class="flat" style="width:${n(19)};height:${n(13)}">${art}${over}</div>` };
  }

  const key = (inner, text) => `<span><svg viewBox="0 0 50 14">${inner}</svg>${text}</span>`;
  const STEPS = [
    'Print this page on card stock, one side only, at 100% or "Actual size".',
    'Cut along the solid lines, including the half circle at the top of the orange side.',
    'Fold back along every dashed line, against a ruler, so the printing is on the outside.',
    'Put glue on the striped tab. Stick it to the inside of the yellow side at the other end. Hold it until it dries.',
    'Bottom: fold in the two small flaps, then tuck in the big one.',
    'Put in your 54 cards and close the top the same way.',
  ];
  function home() {
    const f = flat(HOME, 'home');
    return `<div class="tuck home">${f.html.replace('style="', `style="left:${((8.5 - f.w) / 2).toFixed(3)}in;`)}<div class="steps"><h2>MAKE THE BOX</h2>
      <div class="key">${key('<path d="M0 7H50" stroke="#16181A" stroke-width="1.6"/>', 'Cut')}${key('<path d="M0 7H50" stroke="#6B7076" stroke-width="1.6" stroke-dasharray="7 5"/>', 'Fold back')}<span><i class="glue" style="width:.5in;height:.16in;border:.01in solid var(--ink)"></i>Glue</span></div>
      ${[0, 3, 1, 4, 2, 5].map(i => `<div class="step"><b>${i + 1}</b><span>${STEPS[i]}</span></div>`).join('')}</div></div>`;
  }

  function scene({ W, H, D }) {
    const place = (k, w, h, spin, out, dark, more) => panel(k, w, h, `margin:${n(-h / 2)} 0 0 ${n(-w / 2)};transform:${spin} translateZ(${n(out)});--dark:${dark}`, more);
    const box = '<div class="shadow"></div>' + place('front', W, H, '', D / 2, 0) + place('back', W, H, 'rotateY(180deg)', D / 2, 0, '<div class="thumb"></div>')
      + place('right', D, H, 'rotateY(90deg)', W / 2, .13) + place('left', D, H, 'rotateY(-90deg)', W / 2, .13) + place('top', W, D, 'rotateX(90deg)', H / 2, 0);
    return `<div class="tuck scene" style="--W:${W};--H:${H}"><div class="spot" style="left:150px"><div class="box" style="--turn:-27deg">${box}</div></div><div class="spot" style="left:855px"><div class="box" style="--turn:207deg">${box}</div></div></div>`;
  }
  window.ParlayBox = { PRINTER, HOME, flat, mpc, home, scene };
})();
