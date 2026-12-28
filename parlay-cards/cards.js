/* The Parlay Cards deck. index.html and print.html both draw their cards from here. */
(function () {
  const POST = '<svg viewBox="0 0 96 100" aria-hidden="true" fill="none" stroke="#16181A" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="9" d="M6 6v42h84V6M48 48v20"/><path stroke-width="15" d="M48 72v20"/><path stroke="#FFCC00" stroke-width="5" d="M48 73v18"/></svg>';
  const GROUPS = {
    td: { name: 'TOUCHDOWN', num: 'Jersey number', art: '<img src="./images/group-td.png" alt="">' },
    fg: { name: 'FIELD GOAL', num: 'Kick distance', art: POST },
    to: { name: 'TURN OVER', num: 'Game clock', art: '<img src="./images/group-to.png" alt="">' },
  };
  // Points follow how rare each ending was across the 2024 NFL season (see README.md).
  const PARLAYS = [];
  for (const [g, how, pts] of [['td', 'RUN', 8], ['td', 'PASS', 5], ['fg', 'GOOD', 4], ['fg', 'MISS', 15], ['to', 'PUNT', 2], ['to', 'OTHER', 3]])
    for (const oe of ['ODD', 'EVEN']) PARLAYS.push({ g, how, pts, oe });

  const parlay = ({ g, how, pts, oe }) => `<div class="card ${g}"><div class="face">
    <div class="top"><div class="pts h"><span class="n">${pts}</span><span class="l">POINTS</span></div>${GROUPS[g].art}</div>
    <div class="legs"><div class="g h">${GROUPS[g].name}</div><div class="how h">${how}</div><div class="oe h ${oe.toLowerCase()}">${oe}</div>
    <div class="num">${GROUPS[g].num} ends in ${oe === 'ODD' ? '1, 3, 5, 7, 9' : '0, 2, 4, 6, 8'}</div></div></div></div>`;

  const help = (g, title, body, big) => `<div class="card help ${g}${big ? ' big' : ''}"><div class="face"><div class="hd h">${title}</div><div class="bd">${body}</div></div></div>`;

  const HELPERS = [
    help('x', 'HOW TO PLAY', `
      <p><b>1. Pass the deck.</b> First Pick takes the 12 parlay cards, secretly keeps one, and passes the rest left.</p>
      <p><b>2. Keep going</b> until there aren't enough cards for everyone to get one more. Extras go face down on the Sideline.</p>
      <p><b>3. Watch the drive.</b> Whoever holds the card that matches shows it and scores its points.</p>
      <p><b>4. Reset.</b> Collect all 12 cards. First Pick moves one player left.</p>
      <p><b>Most points</b> at the final whistle wins.</p>`),
    help('td', 'TOUCHDOWN', `
      <p>Any touchdown by <b>either team</b> that ends the drive.</p>
      <p><b>PASS:</b> a caught touchdown pass. Use the jersey number of the player who <b>caught</b> it, not the passer.</p>
      <p><b>RUN:</b> every other touchdown, including returns and fumble recoveries. Use the jersey number of the player who scored.</p>
      <p><b>ODD or EVEN</b> comes from the last digit. 0 is even.</p>`),
    help('fg', 'FIELD GOAL', `
      <p>Any field goal attempt that ends the drive.</p>
      <p><b>GOOD:</b> the kick counts.</p>
      <p><b>MISS:</b> wide, short or blocked. If it is returned for a touchdown, use TOUCHDOWN RUN.</p>
      <p><b>ODD or EVEN</b> comes from the official kick distance in yards.</p>
      <p><b>A fake</b> goes by what really happened.</p>`),
    help('to', 'TURN OVER', `
      <p>No touchdown and no field goal attempt.</p>
      <p><b>PUNT:</b> the team punts the ball away.</p>
      <p><b>OTHER:</b> interception, lost fumble, stopped on fourth down, safety, or the half or game ends.</p>
      <p><b>ODD or EVEN</b> comes from the last digit of the game clock when the drive ends. 0:00 is even.</p>`),
    help('x', 'MARKER', `<div class="big-t h">FIRST<br>PICK</div><p>You pick first this drive.</p><p>When the drive ends, pass this card to the player on your left.</p>`, 1),
    help('x', 'MARKER', `<div class="big-t h">THE<br>SIDELINE</div><p>Leftover cards go here, face down.</p><p>If the winning card is here, its points ride. The next player to win a drive adds them.</p>`, 1),
  ];

  const BACK = `<div class="card back x"><div class="face"><div class="t h">PARLAY<br>CARDS</div><div class="pips">${'<i class="td"></i><i class="fg"></i><i class="to"></i>'.repeat(4)}</div><div class="t h flip">PARLAY<br>CARDS</div></div></div>`;

  window.ParlayCards = { PARLAYS, parlay, HELPERS, BACK, fronts: [...PARLAYS.map(parlay), ...HELPERS] };
})();
