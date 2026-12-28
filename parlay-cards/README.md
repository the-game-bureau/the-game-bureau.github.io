# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at thegamebureau.com/parlay-cards.

A parlay is one card from each pile: 1 is the result, 2 is the detail (how it happened) and 3 is the number (odd or even). Colors go by result on every card: Touchdown is green, Field Goal is yellow, Turn Over is orange. A finished parlay reads left to right: cards 1 and 3 cover the strips on card 2 that don't match. The deck has 72 cards, 24 in each pile, plus a joker that isn't played and points to the website. Each player holds a hand and plays one parlay from it each drive: 3 cards from each pile with 2 to 6 players, 2 from each with 7 to 12. That uses the whole deck with 12 players, and the played cards are shuffled to refill the hands.

A touchdown by the offense counts as a Touchdown, and so does a kickoff returned for a touchdown. A touchdown by the defense or on a punt return is a Turn Over. A blocked field goal is always a miss. 

## Points

Set by Kevin: any result 1, any detail 2, odd or even 3, the same as the number on the card's back, so a parlay with all three right scores 6. The numbers are in `cards.js` and everything else reads them from there. Everyone with the right result scores it, then everyone who also has the right detail. Only one player gets the number points.

## Files

- `index.html`: instructions and downloads.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then commit the PDFs and `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `pdf/parlay-cards.pdf`: the only download on the page. Cards first, then the rules (a short version of `index.html`) and the score sheet as the last two pages. Their text is in `print.html`, so change both when a rule changes. The A4 and fronts-only PDFs are built too, but not linked.
- `other-ways-to-play.md`: the Pick and Draw games, taken off the page when it went to one way to play.
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it. It has its own points.
