# Parlay Cards

A card game played during an American football game, made from Parlay Squares. Live at parlaycards.net, which shows this folder and keeps its own address (`domain/`). thegamebureau.com/parlay-cards still works too. Keep links between these pages relative, never `/parlay-cards/...`.

A parlay is a result, a detail (how it happened) and a number (odd, even or any), played in that order: a result alone, a result and a detail, or all three. Colors go by result, in the header of every card, and the rest of each card is white: Touchdown is green, Field Goal is yellow, Turn Over is orange. A finished parlay reads left to right: cards 1 and 3 cover the strips on card 2 that don't match. The deck has 54 cards, 18 of each kind, mixed together with the same back: 5 Touchdown, 5 Field Goal, 5 Turn Over and 3 jokers (wild results that the player declares), 9 of each detail, and 8 Odd, 8 Even and 2 Any (right either way). Use one deck for every 6 players, mixed together: one for 1 to 6, two for 7 to 12, three for 13 to 18 (one deck has to be shuffled after every drive). Everyone always holds 6 cards, and everyone can see everyone's hand. The rest are a face-down deck. After every drive, players discard the cards they played and draw back up to 6. When the deck runs out, the discards are shuffled into a new one. There are no turns: parlays go down face up before the kickoff, or before the first snap if the drive has no kickoff, and can't be changed after that. Everyone who is right scores. Once each quarter, and once more in overtime (Kevin, 2026-12-29), a player can call "Go for it!", double or nothing with all three cards: 12 if they're all right, 0 if not. Drives that start in the fourth quarter or overtime always count double, on top of that (24 at most). On the score card, a made call fills both 6s on its drive, the big one and the small one joined to it, and the 4TH + OT boxes at the bottom are for writing those points in again. A player missing a kind of card (Result, Detail or Number; Kevin, 2026-12-29) may draw one card and discard one, both face up, until they get that kind, and keeps the first one they draw. They never discard their last card of any kind. It is optional, and a player with no Result who does not draw takes a time out. If two players draw, it is one player finishing before the next one starts. If the kicking team recovers a kickoff, that is a whole drive: Turn Over, Other and the game clock. The earlier version with three piles is in git at PR 491.

VERSION: the number is in version.js, with a list of what changed. The rule book's footer, the score card and the bottom of the box show it. Only Kevin decides when it changes.

A touchdown by the offense counts as a Touchdown, and so does a kickoff returned for a touchdown. A touchdown by the defense or on a punt return is a Turn Over. A blocked field goal is always a miss. 

## Points

Set by Kevin: any result 1, any detail 2, any number card 3, so a parlay with all three right scores 6. The numbers are in `cards.js` and everything else reads them from there. Everyone with the right result scores it, then everyone who also has the right detail. Everyone who has all three right scores the number too.

## Colors

The three main colors come from Kevin's card pictures. Everything else is a shade of those three, plus black, white and one gray. Change them at the top of `cards.css`.

| Color | Code | Used for |
|---|---|---|
| Green | `#179B46` | Touchdown, the name of the game, the header and footer, SELF PRINT and SCORE CARD |
| Yellow | `#FFCD00` | Field Goal, ORDER CARDS, the highlighter |
| Orange | `#FF6700` | Turn Over, RULE BOOK |
| Pale green | `#E3F3E9` | backgrounds |
| Pale yellow | `#FFF5CC` | backgrounds, not used right now |
| Pale orange | `#FFE8D9` | backgrounds, not used right now |
| Black | `#16181A` | lettering and lines, and small text on green |
| Gray | `#6B7076` | cutting lines and thin lines |
| White | `#FFFFFF` | cards and letter edges |

## Lettering

Two styles, both drawn from Saira Condensed Bold (the `Head` font). The styles are in `index.html`.

- **Full Deck** (`.full-deck`): the title style. Each letter is made like a card: green face, white border, thin black edge. Use it for PARLAY CARDS and the section headings, at 40 px or taller.
- **Short Stack** (`.short-stack`, and `.short` in `header.html`): the small version, for buttons, the header and subtitles. One solid color with one edge, so it stays readable. Black with a white edge on buttons, white with a black edge for the name in the header.

On the cards, `cards.js` draws both styles from the letter outlines in `letters.js`. Card names and points on the colors are in Short Stack, black with a white edge. The number cards and the wildcard (called the joker until December 29, 2026) go with any Result, so their headers fade through all three colors, also with Short Stack names. Below the header, every card is white. The big numbers there are in black Full Deck, because green means Touchdown on a face. PARLAY CARDS on the back is in green Full Deck.

## Files

- `index.html`: the rule book (six numbered steps and REFERENCE: the large lines alone are enough to play, the details are smaller, and the pictures are drawn from the real cards by the script at the bottom), the download, and the email sign-up in the footer (it posts to `https://buy.parlaycards.net/signup`, which only accepts it from parlaycards.net and thegamebureau.com). The printing tips are on the shop's download page, in `download.html`.
- `page.css`, `signup.js`: the look of `index.html` below the hero, and the email sign-up in its footer.
- `more-information/index.html`: only sends old links to the rule book on the main page.
- `score-card.pdf`: only the score card, linked from the rule book. The one PDF that is public and kept in this repo. `tools/build-pdfs.js` makes it. It used to be called `score-sheet.pdf`, and the deploy keeps a copy at that address so old links work.
- `images/parlaycards-qr.svg`: the RULE BOOK + SCORE CARD QR code printed on the score card and the box. It opens `https://parlaycards.net`, which shows this page through Cloudflare, so printed codes can be sent somewhere else later. Someone who scans it needs to see both buttons right away, so keep them near the top on phones.
- `rule-book/index.html`: sends people to the rule book. An earlier QR code opens it, so keep it for good.
- `full-instructions.md`: everything that was on the page before it was boiled down to those two sections (December 28, 2026), so any of it can come back.
- `cards.js`, `cards.css`: the cards, used by the web page and the PDFs. The web address printed on the card backs, score card and box is `ADDRESS` in `cards.js`.
- `letters.js`: the letter outlines for the cards, made by `tools/build-letters.py`. Only needs making again if the font changes.
- `header.html`: the navigation header for every Parlay Cards page except the home page, and its only copy. It is one style block and one `<header>`, with no script and full addresses. The shop fetches it from `https://thegamebureau.com/parlay-cards/header.html` each time a page opens and puts it at the top, so a change here shows up there. It has only the logo and name, centered, and they link to the home page. The four buttons are only in the home page's hero, in `index.html`.
- `download.html`: the words and printing tips on the shop's download page. The shop pulls it in the same way, so a change here shows up there.
- `checkout.txt`: the line at checkout that says what's in the PDF. The shop pulls it in the same way.
- `email.html`: the email the shop sends with the download link. The shop pulls it in the same way.
- `print.html`, `tools/build-pdfs.js`: print sheets and the script that turns them into `pdf/`. Run `node parlay-cards/tools/build-pdfs.js` after changing a card, then upload `pdf/parlay-cards.pdf` to the shop (see `shop/README.md`) and commit `index.html` (the script updates the version stamps on its links, because the site caches files for 4 hours).
- `pdf/parlay-cards.pdf`: what the shop sells. Built on your computer and not kept in this repo or on the site. Cards first (pages 1 to 12, fronts and backs), then the box to cut, fold and glue (page 13, with page 14 blank because it is the back of the box), then the score card (page 15). The rules are only on the web page (Kevin); the old rules page is in commit 5cfe4b5. The score card has a row for each drive and bubbles that grow with the points. It has no dealing instructions on purpose (Kevin). The A4 and fronts-only PDFs are built too, but not linked.
- `box.js`, `box.css`, `box.html`, `tools/build-box.js`: the tuck box (Kevin picked solid green with the logo). `ParlayBox.home()` is the page buyers print, cut, fold and glue; it is a little deeper, to fit home card stock. The script makes that page, the flat box for a printer with and without cut lines, and a picture of the finished box, all in `pdf/`. The printer size (`PRINTER` in `box.js`) is an estimate for 54 cards: set it to match the printer's own template before ordering. The QR code is `images/parlaycards-qr.svg`.
- `tools/build-mpc.js`: everything MakePlayingCards needs for one deck in its box: 54 fronts, the back, and the box on their own sheet (`ParlayBox.mpc()`, for up to 55 cards on their S30 stock). It writes to `pdf/makeplayingcards/`, which is not kept in this repo because the cards are sold.
- `other-ways-to-play.md`: the Pick and Draw games, taken off the page when it went to one way to play.
- `three-deck/`: a separate game for testing, with its own README. Nothing else here uses it, and it's left off the site.
- `v1/`: the original game (12 whole-parlay cards, passed around as one deck). Kept whole so we can go back to it, but left off the site. It has its own points.
- `tools/build-images.js`: makes `favicon.ico`, the Apple home screen icon and the share card from the logo.
- `fonts/Inter-Latin.woff2`: Inter with only the letters and weights (400 to 700) we use, cut from the full variable font with fontTools to load fast.
- `images/turf-photo.webp`, `images/turf-photo-phone.webp`: Kevin's turf photo behind the home page hero, and only there. The phone one is cropped so the words sit on plain grass.
- `images/turf-lines.svg`: the drawn turf it replaced, kept so it's easy to go back.
- `images/yard-line.svg`: the green yard line between the steps of the rule book.
- `images/turf-1.webp`: plain green. It used to be a drawing of grass, and the shop's pages still use the file by name as their background.
- `images/tv-touchdown-2.webp`: the moving TV on the SCORING card. Kevin made it (2026-12-28). Only its edges were cleaned up, and the set was held still. `tv-touchdown-3.webp` is one frame of it, for people who have motion turned off.
