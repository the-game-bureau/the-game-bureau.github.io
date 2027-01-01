# The three deck test game

Kevin asked for this on January 1, 2027: the same 54 cards split into a Result deck, a Detail deck and a Number deck, as a different game to test beside the main one. Parts of it may move into the main game later. It is for the printed cards only, not the online game.

"3-deck" is only a working name between Kevin and Claude. Never put it on a card, the rules, a box, a page or a file name that players see. To players it is just Parlay Cards.

What's different from the main game:

- Each deck has its own back: RESULT, DETAIL or NUMBER. The fronts are the same.
- Everybody always holds two cards from each deck, and replaces a played card from the deck it came from.
- Each deck has its own discards and is reshuffled on its own.
- Nobody can be missing a kind of card, so drawing and discarding for one is gone.

Everything else (points, Go for it!, double points, overtime, what counts) is the same. If one of those rules changes in the main rule book, change the rules page in `cards.html` too.

- `cards.html`: the sheets, the backs and the one page of rules. The fronts come from `../cards.js`.
- `build.js`: makes the PDF and the three backs for MakePlayingCards in `../pdf/three-deck/`, which is not kept in this repo.
