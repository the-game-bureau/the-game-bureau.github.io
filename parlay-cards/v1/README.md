# Parlay Cards, original version (v1)

The first version, kept so we can go back to it. The current version is one folder up. Still playable at thegamebureau.com/parlay-cards/v1/.

A card game played during an American football game, made from Parlay Squares.

- `index.html`: instructions and downloads. The helper cards in `cards.js` repeat the rules in short form, so change both together.
- `cards.js`, `cards.css`: the 18 cards (12 parlay cards, 6 helpers), used by the web page and the PDFs.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/v1/tools/build-pdfs.js` after changing a card, then commit the PDFs.

## Where the points come from

A card's points follow how rarely it wins, so no card is always the best one to keep. League totals are from the 2024 NFL regular season: 511 rushing and 809 passing touchdowns, 937 of 1,115 field goals made, 2,046 punts, and 38.8% of drives ending in a score. That makes about 5,820 drives, and "other" is what is left. Each share is split between an odd and an even card.

| Card | Share of drives | Points |
|---|---|---|
| Turn over, punt | 35% | 2 |
| Turn over, other | 23% | 3 |
| Field goal, good | 16% | 4 |
| Touchdown, pass | 14% | 5 |
| Touchdown, run | 9% | 8 |
| Field goal, miss | 3% | 15 |

Sources: [2024 team stats (NFL PDF)](https://static.clubs.nfl.com/image/upload/saints/upffceznl0zeewmdnx5i.pdf), [Pro Football Reference](https://www.pro-football-reference.com/years/2024/opp.htm).
