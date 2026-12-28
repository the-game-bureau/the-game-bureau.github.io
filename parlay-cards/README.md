# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at thegamebureau.com/parlay-cards.

A parlay is a result, a detail (how it happened) and a number (odd, even or any), played in that order: a result alone, a result and a detail, or all three. Colors go by result on every card: Touchdown is green, Field Goal is yellow, Turn Over is orange. A finished parlay reads left to right: cards 1 and 3 cover the strips on card 2 that don't match. The deck has 54 cards, 18 of each kind, mixed together with the same back: 5 Touchdown, 5 Field Goal, 5 Turn Over and 3 jokers (wild results that the player declares), 9 of each detail, and 8 Odd, 8 Even and 2 Any (right either way). With 7 or more players, mix two decks. A separate rules card points to the website and isn't shuffled in. Players get 9 cards for every 3 drives, with no refill in between, then everything is shuffled and dealt again. There are no turns: parlays go down before the kickoff or first snap, and everyone who is right scores. A player with no result draws one card and discards one until they get a result. If there are none left to draw, they swap blind cards with the last drive's winner until they get one. The earlier version with three piles is in git at PR 491.

A touchdown by the offense counts as a Touchdown, and so does a kickoff returned for a touchdown. A touchdown by the defense or on a punt return is a Turn Over. A blocked field goal is always a miss. 

## Points

Set by Kevin: any result 1, any detail 2, any number card 3, so a parlay with all three right scores 6. The numbers are in `cards.js` and everything else reads them from there. Everyone with the right result scores it, then everyone who also has the right detail. Everyone who has all three right scores the number too.

## Files

- `index.html`: instructions and downloads.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then commit the PDFs and `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `pdf/parlay-cards.pdf`: the only download on the page. Cards first, then the rules (a short version of `index.html`) and the score sheet as the last two pages. Their text is in `print.html`, so change both when a rule changes. The A4 and fronts-only PDFs are built too, but not linked.
- `other-ways-to-play.md`: the Pick and Draw games, taken off the page when it went to one way to play.
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it. It has its own points.
