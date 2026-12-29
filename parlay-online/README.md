# Parlay Cards Online

Friends watching a football game each play on their own phone and pull from one shared deck. Live at thegamebureau.com/parlay-online/, not linked from anywhere yet (noindex).

- `index.html`, `room.css`, `room.js`: the page. The cards, lettering and colors come from `../parlay-cards/` (`cards.js`, `letters.js`, `cards.css`), so a new look there shows up here. If the deck, details or points change there, change `server/game.js` too: a test compares them.
- `server/game.js`: the rules, with no network or database in it. `server/api.js`: one request in, one answer out. `server/index.ts`: the Supabase part. `server/schema.sql`: the database.
- The server is the Supabase project `parlay-cards-online` (free), Edge Function `room`. It keeps the deck and every hand, and checks every move. Everybody can see everybody's cards, but no phone is ever told what's next in the deck. Phones can't read the database.
- `.github/workflows/parlay-online-awake.yml` calls the server once a day, because free Supabase projects pause after about a week with no use.
- `qrcode.js`: qrcode-generator 2.0.4 by Kazuhiko Arase (MIT).

## Changing the page
Run `node parlay-online/stamp.mjs` after any change here, or to `cards.js`, `cards.css` or `letters.js` in `../parlay-cards/`. Files are cached for 4 hours, and the stamps make phones load the new ones.

## Changing the server
The live function is a few lines that import `server/index.ts` from GitHub at one exact commit. Push the change, then deploy the function `room` again (JWT check off, since phones aren't signed in; `api.js` checks each player's own key) with the new commit in the address.

## Trying it
- Tests: `node --test parlay-online/test/game.test.mjs`
- On this computer, with no Supabase: `node parlay-online/test/local.mjs`, then http://localhost:8787/parlay-online/

## Choices to revisit
- Open hands: everybody can see everybody's cards (Kevin, 2026-12-29).
- No Result card: draw one, discard one, face up, until there is one. The first Result card or wildcard drawn is the one they keep (Kevin, 2026-12-29). If none are left in the deck or the discards, the player takes a time out. Kevin is still thinking about that last part: see `needFor` in `server/game.js`.
- Parlays are face up for the whole room as soon as they're laid down (Kevin, 2026-12-28). Once they're down, they can't be changed (Kevin, 2026-12-29). Somebody taking a time out can still change their mind.
- "Go for it!" (Kevin, 2026-12-29): once each half and once in overtime, with all three cards down, a perfect parlay is 12 and anything else is 0. Fourth quarter doubles are optional and off unless the person starting the game turns them on before the deal: then drives that start in the fourth quarter or overtime count double, so that can be 24. The admin has a switch for the part of the game (1st half, 2nd half, 4th, OT; no 4th when doubles are off), and fixing a drive can fix that too.
- One 54-card deck for every 6 players, up to 18 players and three decks, like the rule book. If somebody is looking for a Result card, the next player waits their turn.
- Keep the rules the same as the rule book (Kevin, 2026-12-29). Only the admin is online only.
- The player's screen is only about them (Kevin, 2026-12-29): every button is in one bar at the bottom, and other players, their status and PEEK AT CARDS are only on the score card.
- Whoever creates the room is the admin (Kevin, 2026-12-29). Only they start a drive, which locks everybody's cards, and only they enter or fix how it ended. If they leave, the player who has been there longest takes over. They can also hand it over, and if their phone has been gone for a minute, anybody can take over (Claude's choices).
- Rooms are deleted after 3 days without use. A lost phone or a cleared browser means joining again as a new player.
