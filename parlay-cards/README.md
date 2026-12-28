# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at thegamebureau.com/parlay-cards.

A parlay is one green card (the result), one yellow card (the detail: how it happened) and one orange card (odd or even). A finished parlay is stacked: the green and orange cards cover the yellow bands that don't apply. The deck has 36 cards, 12 of each color, plus a joker that isn't played and points to the website. That is exactly enough to build all 12 parlays once, so when every parlay must be different, nobody can be left without a legal pick.

A touchdown by the offense counts as a Touchdown, and so does a kickoff returned for a touchdown. A touchdown by the defense or on a punt return is a Turn Over. A blocked field goal is always a miss. The points already fit this rule: they count rushing and passing touchdowns only, and kickoff return touchdowns are too rare to change them.

## Points

A parlay scores only if all three cards are right. It scores its green points plus its yellow points. The green points are Touchdown 6, Field Goal 3 and Turn Over 2. The average column is share of drives x total, halved for odd or even, from the 2024 NFL totals in `v1/README.md`.

| Parlay | Green + yellow | Total | Average points per drive |
|---|---|---|---|
| Touchdown, pass | 6 + 5 | 11 | 0.76 |
| Turn over, punt | 2 + 2 | 4 | 0.70 |
| Touchdown, run | 6 + 8 | 14 | 0.61 |
| Turn over, other | 2 + 3 | 5 | 0.58 |
| Field goal, good | 3 + 4 | 7 | 0.56 |
| Field goal, miss | 3 + 15 | 18 | 0.28 |

## Files

- `index.html`: instructions and downloads.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then commit the PDFs and `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `pdf/parlay-cards.pdf`: the only download on the page. Cards first, then the rules (a short version of `index.html`) and the score sheet as the last two pages. Their text is in `print.html`, so change both when a rule changes. The A4 and fronts-only PDFs are built too, but not linked.
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it. Its README explains the points on the yellow cards.
