# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at thegamebureau.com/parlay-cards.

A parlay is one green card (the result), one yellow card (the detail: how it happened) and one orange card (odd or even). A finished parlay is stacked: the green and orange cards cover the yellow bands that don't apply. The deck has 36 cards, 12 of each color, plus a joker that isn't played and points to the website. That is exactly enough for 12 players with one parlay each, or 6 players with two.

A touchdown by the offense counts as a Touchdown, and so does a kickoff returned for a touchdown. A touchdown by the defense or on a punt return is a Turn Over. A blocked field goal is always a miss. 

## Points

Set by Kevin: Touchdown 6, Field Goal 3, Turn Over 1, any Detail 10, odd or even 20. They are in `cards.js` and everything else reads them from there. Everyone with the right result scores it, then everyone who also has the right detail. Only one player gets the number points. The average column uses the 2024 NFL totals in `v1/README.md` and assumes nobody else holds the same parlay.

| Parlay | Green + yellow + orange | All three right | Average points per drive |
|---|---|---|---|
| Turn over, punt | 1 + 10 + 20 | 31 | 7.61 |
| Turn over, other | 1 + 10 + 20 | 31 | 5.18 |
| Touchdown, pass | 6 + 10 + 20 | 36 | 4.14 |
| Field goal, good | 3 + 10 + 20 | 33 | 3.79 |
| Touchdown, run | 6 + 10 + 20 | 36 | 3.12 |
| Field goal, miss | 3 + 10 + 20 | 33 | 1.19 |

## Files

- `index.html`: instructions and downloads.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then commit the PDFs and `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `pdf/parlay-cards.pdf`: the only download on the page. Cards first, then the rules (a short version of `index.html`) and the score sheet as the last two pages. Their text is in `print.html`, so change both when a rule changes. The A4 and fronts-only PDFs are built too, but not linked.
- `other-ways-to-play.md`: the Pick and Draw games, taken off the page when it went to one way to play.
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it. It has its own points.
