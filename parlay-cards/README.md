# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at thegamebureau.com/parlay-cards.

A parlay is one green card (the result), one yellow card (how it happened) and one orange card (odd or even). The deck has 36 cards, 12 of each color. That is exactly enough to build all 12 parlays once, so when every parlay must be different, nobody can be left without a legal pick.

Only a touchdown by the offense counts as a Touchdown. A touchdown by the defense or on a return is a Turn Over (or a missed field goal, if a kick is returned). The points already fit this rule: they count rushing and passing touchdowns only.

- `index.html`: instructions and downloads.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then commit the PDFs and `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it. Its README explains the points, which this version also uses.
