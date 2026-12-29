/* The tuck box: solid green with the logo (Kevin's pick, December 2026). Needs letters.js, cards.js, cards.css and box.css.
   ParlayBox.home() is the Letter page to make at home, flat(size, lines) is the flat box for a printer, and scene(size) is the
   finished box. Sizes are in inches: W, H and D are the box. */
(function () {
  // A printer's cards are thinner. The home size leaves room for 54 cards on heavy card stock, cut by hand.
  const PRINTER = { W: 2.6, H: 3.6, D: .75 }, HOME = { W: 2.65, H: 3.65, D: .85 };
  const GLUE = .5, TUCK = .6, DUST = .6;     // the glue tab, the tucks at both ends, and the four small flaps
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
    bottom: area('green', `<div class="url">${ParlayCards.ADDRESS}</div>`),
  };
  const KIND = { back: 'backside', left: 'side', right: 'side', top: 'cap', bottom: 'cap' };
  const panel = (k, w, h, css, more = '') => `<div class="pn ${KIND[k] || ''}" style="width:${n(w)};height:${n(h)};${css}">${PANELS[k]}${more}</div>`;

  // The flat box, seen from the outside: glue tab, back, left side, front, right side. The top and bottom hang on the front.
  // lines: 'printer' has pink cut lines and blue fold lines. 'home' has black cut lines and thin gray fold lines, and its words are
  // on the tab and flaps, which are out of sight once the box is closed.
  function flat({ W, H, D }, lines) {
    const xB = GLUE, xL = xB + W, xF = xL + D, xR = xF + W, xE = xR + D, y0 = TUCK + D, y1 = y0 + H, yE = y1 + D + TUCK;
    const at = (x, y) => `left:${n(x + BLEED)};top:${n(y + BLEED)}`;
    const mark = (x, y, w, h, text, css = '') => `<div class="mark" style="${at(x, y)};width:${n(w)};height:${n(h)};${css}">${text}</div>`;
    let art = panel('back', W, H, at(xB, y0)) + panel('left', D, H, at(xL, y0)) + panel('front', W, H, at(xF, y0)) + panel('right', D, H, at(xR, y0))
      + panel('top', W, D, at(xF, TUCK)) + panel('bottom', W, D, at(xF, y1));
    if (lines === 'home') {
      art += `<div class="mark glue" style="${at(0, y0)};width:${n(GLUE)};height:${n(H)};clip-path:polygon(100% 0,0 ${n(.15)},0 calc(100% - ${n(.15)}),100% 100%)"><span>GLUE HERE</span></div>`
        + mark(xF, 0, W, TUCK, 'TUCK IN') + mark(xF, yE - TUCK, W, TUCK, 'TUCK IN')
        + [xL, xR].map(x => mark(x, y0 - DUST, D, DUST, 'FOLD<br>IN') + mark(x, y1, D, DUST, 'FOLD<br>IN')).join('');
    } else {
      art += [TUCK / 2, yE - TUCK / 2].map(y => `<img src="./images/logo-overlap.svg" alt="" style="width:${n(.72)};${at(xF + W / 2 - .36, y - .17)}">`).join('');
    }
    // the small flaps, up at the top (s = -1) and down at the bottom (s = 1)
    const dust = (x, y, s) => `L${x} ${y}L${x + .05} ${y + s * .12}L${x + .12} ${y + s * DUST}L${x + D - .12} ${y + s * DUST}L${x + D - .05} ${y + s * .12}L${x + D} ${y}`;
    const r = .25;
    const cut = `M${xB} ${y0}L0 ${y0 + .15}V${y1 - .15}L${xB} ${y1}H${xL}${dust(xL, y1, 1)}`
      + `V${y1 + D}L${xF + .03} ${y1 + D + .05}V${yE - r}Q${xF + .03} ${yE} ${xF + .03 + r} ${yE}H${xR - .03 - r}Q${xR - .03} ${yE} ${xR - .03} ${yE - r}V${y1 + D + .05}L${xR} ${y1 + D}V${y1}${dust(xR, y1, 1)}`
      + `V${y0}L${xE - .05} ${y0 - .12}L${xE - .12} ${y0 - DUST}H${xR + .12}L${xR + .05} ${y0 - .12}L${xR} ${y0}V${TUCK}L${xR - .03} ${TUCK - .05}V${r}Q${xR - .03} 0 ${xR - .03 - r} 0H${xF + .03 + r}Q${xF + .03} 0 ${xF + .03} ${r}V${TUCK - .05}L${xF} ${TUCK}V${y0}`
      + `L${xF - .05} ${y0 - .12}L${xF - .12} ${y0 - DUST}H${xL + .12}L${xL + .05} ${y0 - .12}L${xL} ${y0}H${xB + W / 2 + NOTCH}A${NOTCH} ${NOTCH} 0 0 1 ${xB + W / 2 - NOTCH} ${y0}Z`;
    const fold = [xB, xL, xF, xR].map(x => `M${x} ${y0}V${y1}`).join('') + `M${xF} ${TUCK}H${xR}M${xF} ${y1 + D}H${xR}M${xL} ${y0}H${xE}M${xL} ${y1}H${xE}`;
    const w = xE + 2 * BLEED, h = yE + 2 * BLEED;
    const [c, f] = lines === 'home' ? ['#16181A', '#6B7076'] : ['#E6007E', '#009FE3'];
    const over = lines ? `<svg viewBox="${-BLEED} ${-BLEED} ${w} ${h}" style="left:0;top:0;width:${n(w)};height:${n(h)}" fill="none"><path d="${cut}" stroke="${c}" stroke-width=".012"/><path d="${fold}" stroke="${f}" stroke-width=".01" stroke-dasharray=".07 .05"/></svg>` : '';
    return { w, h, html: `<div class="flat" style="width:${n(w)};height:${n(h)}">${art}${over}</div>` };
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
  window.ParlayBox = { PRINTER, HOME, flat, home, scene };
})();
