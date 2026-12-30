# Parlay Cards Online

Friends watching a football game each play on their own phone and pull from one shared deck. Live at app.parlaycards.net, not linked from anywhere yet (noindex). The files sit at thegamebureau.com/parlay-cards/app/, which sends people on with their seat, and so does the first address, thegamebureau.com/parlay-online/. How app.parlaycards.net works is in `../domain/README.md`.

- `index.html`, `room.css`, `room.js`: the page. The cards, lettering and colors come from `../` (`cards.js`, `letters.js`, `cards.css`), so a new look there shows up here. If the deck, details or points change there, change `server/game.js` too: a test compares them.
- `server/game.js`: the rules, with no network or database in it. `server/api.js`: one request in, one answer out. `server/index.ts`: the Supabase part. `server/schema.sql`: the database.
- The server is the Supabase project `parlay-cards-online` (free), Edge Function `room`. It keeps the deck and every hand, and checks every move. Everybody can see everybody's cards, but no phone is ever told what's next in the deck. Phones can't read the database.
- `.github/workflows/parlay-online-awake.yml` calls the server once a day, because free Supabase projects pause after about a week with no use.
- `qrcode.js`: qrcode-generator 2.0.4 by Kazuhiko Arase (MIT).

## Changing the page
Run `node parlay-cards/app/stamp.mjs` after any change here, or to `cards.js`, `cards.css` or `letters.js` in `../`. Files are cached for 4 hours, and the stamps make phones load the new ones.

## Changing the server
The live function is a few lines that import `server/index.ts` from GitHub at one exact commit. Push the change, then deploy the function `room` again (JWT check off, since phones aren't signed in; `api.js` checks each player's own key) with the new commit in the address.

## Trying it
- Alone, with no referee: https://app.parlaycards.net/?test (`solo.js`). The real player's screen and rules, made-up players, and a black bar that starts and ends the drives. Nothing is saved, and nothing links to it.
- Tests: `node --test parlay-cards/app/test/game.test.mjs`
- On this computer, with no Supabase: `node parlay-cards/app/test/local.mjs`, then http://localhost:8787/parlay-cards/app/

## Choices to revisit
- Open hands: everybody can see everybody's cards (Kevin, 2026-12-29).
- Missing a Result, Detail or Number card: draw one, discard one, face up, until there is one (Kevin, 2026-12-29). Nobody discards their last card of a kind, so the first one drawn is the one they keep. It's optional. `missing` in `server/game.js` says which kinds a player can still draw. If no Result cards are left in the deck or the discards, a player with none takes a time out. Kevin is still thinking about that part: see `needFor`. One player finishes looking for a Result card before the next starts; looking for the other kinds holds the others up only until the discard.
- Parlays are face up for the whole room as soon as they're laid down (Kevin, 2026-12-28). Once they're down, they can't be changed (Kevin, 2026-12-29). Somebody taking a time out can still change their mind.
- "Go for it!" (Kevin, 2026-12-29): once a quarter and once in overtime, with all three cards down, a perfect parlay is 12 and anything else is 0. Drives that start in the 4th quarter or overtime count double in every game, so that can be 24. The referee has five switches (1st, 2nd, 3rd, 4th, OT), and fixing a drive can fix its quarter too.
- One 54-card deck for every 6 players, up to 18 players and three decks, like the rule book. If somebody is looking for a Result card, the next player waits their turn.
- Keep the rules the same as the rule book (Kevin, 2026-12-29). Online only: the referee, and every room starts with two decks (`START_DECKS` in `server/game.js`, Kevin, 2026-12-29); 13 or more players get a third.
- The player's screen is three questions, one at a time, with every answer as a card (Kevin picked it from three demos, 2026-12-30; the other two are in git at PR 723, `parlay-cards/app/demos/`). Then the parlay in plain words, a football rolling down the field, and HIT or MISS one card at a time. See `pickScreen`, `watching` and `resultScreen` in `room.js`. The rows that swipe are in git before that.
- The player's screen is only about them (Kevin, 2026-12-29): other players, their status and PEEK AT CARDS are only on the score card.
- Buttons show only when they can be used, next to what they're for, and are never gray (Kevin, 2026-12-29; replaces the bar with every button at the bottom). See `foot()` and `control()` in `room.js`.
- No waiting page (Kevin, 2026-12-29): everybody lands on the main screen, and gets six cards the moment they join (no deal step). INVITE (QR code, share buttons) and ROOM (who's here) are in everybody's header.
- What the game has to say is one plain line above the buttons, on the players' and the referee's screens (Kevin, 2026-12-29: "remove the ticker"). `telling()` in `room.js` picks it. It never repeats what the numbered steps or the buttons say. Errors over a pop-up or on the start screen still show where the person is typing. The ticker is in git before PR 721, `ticker.js`.
- Everybody has the same screen (Kevin, 2026-12-29). The referee only has another background and a REFEREE button in the header that opens all the controls: `ref()` in `room.js`.
- When a drive ends, a box shows every player's cards from it, yours first: hits, misses, and a Number that was right after a miss (no points). SCORE CARD is in everybody's header for good, next to INVITE and ROOM, and nowhere else (Kevin, 2026-12-29). Kevin may put the box and the score card together later.
- A question a player has no card for is a card back with a DRAW button. The card they were after is picked for them (a wildcard asks for its call), and after the discard the next question comes up. The buttons with a check mark go back to a question.
- The name box starts with a random sportscaster from `names.js` who isn't in the room yet. A name can be used once in a room (Kevin, 2026-12-29).
- The referee doesn't play for now (Kevin, 2026-12-29: "we'll revisit later"): no cards, no score, not counted for decks. Their main screen is the control panel, `control()` in `room.js`. To bring back a referee who plays, set `REFEREE_PLAYS` to true in `server/game.js`, deploy, and change the words in `start` and `crew` in `room.js`; the REFEREE button and its menu are still there for rooms like that. A new referee gives their cards back and keeps their points, and the old one gets six cards (Claude's choices).
- Every tab is its own player, so one computer can test a whole room. A saved seat is never open in two tabs: `sit()` in `room.js`.
- Whoever creates the room is the referee (Kevin, 2026-12-29; `admin` in the code). Starting a room shows what the job is first. The referee's background is striped, everybody else's is turf. Only they start a drive, which locks everybody's cards, and only they enter or fix how it ended. They can hand the job over, and have to before leaving a game that's going. Players can't take over (Kevin, 2026-12-30, "it may change later"): `TAKE_OVER` in `server/game.js` brings that back. If the referee's phone is gone, the game waits until they open the room again.
- Picks are played when the drive starts, even if nobody tapped LOCK IN YOUR PARLAY (Kevin, 2026-12-30), never as a Go for it!. Each pick goes to the server as it's made (`keep()` in `room.js`, `pick` in `server/game.js`), and only its owner can see it.
- Every player's screen has the same order (Kevin, 2026-12-30): information, cards, buttons right under them. No points or explaining under the questions, and no buttons under the cards you tap. TIME OUT is in the header while it can be used.
- Rooms are deleted after 3 days without use. A lost phone or a cleared browser means joining again as a new player.
- One accent color, bright blue, for what you picked or got right: `--accent` at the top of `room.css`. Green, yellow and orange mean Touchdown, Field Goal and Turn Over, so they're never used for that (Kevin, 2026-12-30). The big buttons keep their colors.
- Chevrons beside the cards go back and forward between the questions (`arrows` in `room.js`). The right one shows only once the question has an answer. Going back keeps every pick; a different result drops the Detail and Number, because RUN would silently turn into GOOD.
