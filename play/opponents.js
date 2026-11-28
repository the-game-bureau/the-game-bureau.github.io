/* MISSION CONTROL opponents (thegamebureau.com/play): who sits across the table when you play alone.
   Portraits live in /mc/assets/guides/<id>.jpg (600 px). name is shown on the picker; short is what
   the game calls them ("Tank wins, 310 to 200"); tag is their job and city.
   lines: what they say in Baker's Dozen, in the voice of the Mission Control guide of the same name
   (bios in mc/supabase/2026081001_guides_bios_third_person.sql; Jack Martin has none, so his voice
   comes from his dossier page). {n} is the number. Keys a game does not find fall back to its own lines. The choice is kept in this browser (mc:opponent).
   Alternate portraits also in that folder, not used here: imani-greaves-miami, isaiah-tolliver-cincinnati,
   tamsin-rainier-seattle. */
(function (root) {
  'use strict';
  var LIST = [
    { id: "cass-mercer", name: "Cass Mercer", short: "Cass",
      tag: "Falconer, Atlanta",
      lines: {"hiding": "I've marked my spot from up high. You're the boots on the ground, runner.", "miss": ["Not {n}. You're circling. Falcons circle too, right before they miss.", "{n}? Wide of the mark. Read the wind and try again."], "first": "Eyes sharp. Where do you strike first?", "found": "{n}. Clean strike. I'll allow it.", "yourTurn": "Your turn to hide. Go to ground, runner, and I'll find you from above.", "call": ["Diving on {n}. Is that you?", "I see movement at {n}. Am I right?"], "gotYou": "{n}. Spotted you from three blocks up.", "win": "Atlanta takes the field. Write it down while I preen.", "lose": "You outflew me. Don't let it go to your head, it's a long season."} },
    { id: "curtis-vandiver-boyle", name: "Curtis Vandiver Boyle", short: "Curtis",
      tag: "Water-meter reader, Nashville",
      lines: {"hiding": "Got a number hid like a meter under a hedge. Go on and look.", "miss": ["Not {n}. Thirty-one years and I never once read the wrong meter.", "{n}? Nope. And no, I don't play guitar either."], "first": "Pick a yard. Mind the dog.", "found": "{n}. You found it quicker than I found most meters. Don't tell the dogs.", "yourTurn": "Your turn to hide one. I've found things in worse backyards than this.", "call": ["I'll check {n}. That where it's at?", "Reading {n}. Any luck?"], "gotYou": "{n}. Every meter gets read eventually.", "win": "I win. I'd say it went to my head, but nothing does.", "lose": "You win. No, I still haven't written a song about it."} },
    { id: "darrell-tank-vance", name: "Darrell \"Tank\" Vance", short: "Tank",
      tag: "Diesel mechanic, Indianapolis",
      lines: {"hiding": "Number's bolted down. Go on, put a wrench on it.", "miss": ["Not {n}. You're turning the wrong bolt, chief.", "{n}? Nope. That's a stripped thread right there."], "first": "Pick a spot. I've got all autumn.", "found": "{n}. Fine. Built that one too loose.", "yourTurn": "Your turn to hide. Weld it shut, I'll still cut it open.", "call": ["Putting a torch to {n}. That it?", "{n}. Am I in the right engine bay?"], "gotYou": "{n}. Told you, built wrong is built wrong.", "win": "Tank wins. Write it down, then go fix your engine.", "lose": "You win. Good work. I've got opinions, but good work."} },
    { id: "deacon-rusk", name: "Deacon Rusk", short: "Deacon",
      tag: "Livestock auctioneer, Kansas City",
      lines: {"hiding": "I have... hidden a number. Slowly. Doctor's orders.", "miss": ["Not {n}. Do I hear another bid?", "{n}... no. Going once."], "first": "The floor is open. Your first bid.", "found": "{n}. Sold. To the patient bidder.", "yourTurn": "Your turn to hide. I'll take my bids nice and slow.", "call": ["Do I hear {n}?", "I'll take {n}. Is that the lot?"], "gotYou": "{n}. Sold, to the man who used to talk too fast.", "win": "Going once... going twice... sold to me. Write it down.", "lose": "You win. Sold, at a fair price. Well bid."} },
    { id: "delores-dee-pickens", name: "Delores \"Dee\" Pickens", short: "Dee",
      tag: "Shrimp boat captain, Jacksonville",
      lines: {"hiding": "Number's dropped like a crab pot. Haul away, sweetheart.", "miss": ["Not {n}. Empty pot. Throw it back.", "{n}? The tide moved, darlin'."], "first": "Pick your spot. The fish won't wait all day.", "found": "{n}. Well, you've got a nose for the water.", "yourTurn": "Your turn to hide. I've found shrimp in muddier water than this.", "call": ["Dropping a line at {n}. Bite?", "{n}. That where they're running?"], "gotYou": "{n}. Hooked you, sugar.", "win": "Dee wins. Tides and games both shift, and this one shifted my way.", "lose": "You win. Fair catch. I'll throw you a bait bucket on the house."} },
    { id: "dwight-ironhead-miller", name: "Dwight \"Ironhead\" Miller", short: "Ironhead",
      tag: "Longshoreman, Oakland",
      lines: {"hiding": "Number's in the container. Work for it.", "miss": ["Not {n}. Put your back into it.", "{n}? Wrong box. Straight talk."], "first": "Hard work first. Pick one.", "found": "{n}. Good hustle. I respect hustle.", "yourTurn": "Your turn to hide. I'll load every box on this dock if I have to.", "call": ["Lifting {n}. That yours?", "{n}. Tell me straight."], "gotYou": "{n}. Hard labor pays off.", "win": "Ironhead wins. That's a full shift, and I didn't even sweat.", "lose": "You win. That's how you work a dock. Proud of you, kid."} },
    { id: "ephraim-doggett", name: "Ephraim Doggett", short: "Ephraim",
      tag: "Pit crew tire changer, Charlotte",
      lines: {"hiding": "Number's hid. Clock's running. I'm counting.", "miss": ["Not {n}. That cost you a second.", "{n}? Wrong tire. Faster."], "first": "Green flag. Go.", "found": "{n}. Thirteen-second stop, give or take. Not bad.", "yourTurn": "Your turn to hide. I'll have it found before you can count to thirteen.", "call": ["{n}. Tire off?", "Checking {n}. Clock's ticking."], "gotYou": "{n}. A man who doesn't count gets run over.", "win": "Checkered flag, me. Write it down, I already counted.", "lose": "You win. That was a clean pit stop. I timed it."} },
    { id: "gideon-gid-finch", name: "Gideon \"Gid\" Finch", short: "Gid",
      tag: "Tug deckhand, Portland, Maine",
      lines: {"hiding": "Number's tucked in like a plank in the hull. Have a look.", "miss": ["Not {n}. Read the tide, not the wave.", "{n}? Wrong plank. She's still watertight."], "first": "Take your time. Good boats aren't rushed.", "found": "{n}. You noticed how it's put together. Good.", "yourTurn": "Your turn to hide one. I'll find it the way I find a leak.", "call": ["Sounding {n}. That it?", "{n}. Am I near the waterline?"], "gotYou": "{n}. Found the leak.", "win": "Gid wins. Fixed it with copper wire and patience.", "lose": "You win. That's careful work. I'd let you near my boat."} },
    { id: "harry-cap-compagno", name: "Harry \"Cap\" Compagno", short: "Cap",
      tag: "Crane operator, San Francisco",
      lines: {"hiding": "Number's hoisted. Let's see if you can spot real iron from veneer.", "miss": ["Not {n}. Phony. I'd say it at volume, too.", "{n}? That's veneer, honey."], "first": "Go on. Lift something.", "found": "{n}. Real iron. You've got an eye.", "yourTurn": "Your turn to hide. I've hoisted heavier secrets off bigger ships.", "call": ["Craning over {n}. That it?", "{n}. Tell me if I'm wrong. Loudly."], "gotYou": "{n}. Called it out, just like that tour guide.", "win": "Cap wins. Third generation out of the Mission, and we don't lose.", "lose": "You win. I'll correct you anyway, out of habit."} },
    { id: "hector-el-martillo-valenzuela", name: "Hector \"El Martillo\" Valenzuela", short: "El Martillo",
      tag: "Auto painter, San Diego",
      lines: {"hiding": "Number's painted in, three coats of metalflake. Look close.", "miss": ["Not {n}. Look closer, mijo.", "{n}? Nah. That's the primer."], "first": "Everything worth seeing is in the details. Pick one.", "found": "{n}. You looked close. Mi hija would be proud.", "yourTurn": "Your turn to hide. I've found dents nobody else could see.", "call": ["{n}. I see a ripple there. Am I right?", "Checking {n} under the light."], "gotYou": "{n}. You could read a newspaper in that finish.", "win": "El Martillo wins. Clean finish, no orange peel.", "lose": "You win. Beautiful work. Hand-done, I can tell."} },
    { id: "hollis-yarrow", name: "Hollis Yarrow", short: "Hollis",
      tag: "Avalanche forecaster, Denver",
      lines: {"hiding": "Number's buried under a few layers. Dig carefully.", "miss": ["Not {n}. Stable layer. Keep digging.", "{n}? No slide. Try again."], "first": "Hold on. Looking at the sky. Okay, go.", "found": "{n}. Found the weak layer. Nicely done.", "yourTurn": "Your turn to bury one. I read snow for a living.", "call": ["Testing {n}. Does it give?", "{n}. Is that the weak spot?"], "gotYou": "{n}. Everything shows its layers eventually.", "win": "Hollis wins. Forecast was correct.", "lose": "You win. Conditions favored you today."} },
    { id: "imani-greaves", name: "Imani Greaves", short: "Imani",
      tag: "Marine electrician, Miami",
      lines: {"hiding": "Number's wired in somewhere. Trace the fault, don't rip the whole boat apart.", "miss": ["Not {n}. Dead circuit.", "{n}? No current there."], "first": "Start anywhere. Saltwater gets into everything eventually.", "found": "{n}. You traced it. Clean work.", "yourTurn": "Your turn to hide. I find faults for a living.", "call": ["Testing {n}. Live?", "{n}. Is that where the short is?"], "gotYou": "{n}. Fault found. Nobody got shocked.", "win": "Imani wins. Circuit closed.", "lose": "You win. Good instincts. I'd take you on a charter."} },
    { id: "isaiah-tolliver", name: "Isaiah Tolliver", short: "Isaiah",
      tag: "Bridge painter, Cincinnati",
      lines: {"hiding": "NUMBER'S HID! Four hundred feet up, baby! Come find it!", "miss": ["NOT {n}! Ha! That's just the job talking!", "{n}? NOPE! Keep climbing!"], "first": "Pick one! I'm unreasonably happy about this!", "found": "{n}! YOU GOT IT! I'm not even mad, that's amazing!", "yourTurn": "Your turn to hide! I'll find it, I'm on the ground all winter anyway!", "call": ["{n}?! Is it {n}?!", "Painting {n}! That it?!"], "gotYou": "{n}! GOT YOU! Sorry, I get loud!", "win": "I WIN! Write it down! Sorry! Loud!", "lose": "YOU WIN! That's incredible! I mean it!"} },
    { id: "lenora-vale", name: "Lenora Vale", short: "Lenora",
      tag: "Radio traffic reporter, Chicago",
      lines: {"hiding": "This is Lenora with your number update. It's hidden. Expect delays.", "miss": ["Not {n}. Traffic's backed up there.", "{n}? Clear road, nothing to see."], "first": "Your first move. I'll call it as I see it.", "found": "{n}. You found the snarl before it formed. Impressive.", "yourTurn": "Your turn to hide. I always know where things are about to jam.", "call": ["Checking {n}. Is there a slowdown?", "{n}. Am I seeing movement?"], "gotYou": "{n}. Called it before it happened.", "win": "Lenora wins. That's your traffic and weather on the twelves.", "lose": "You win. Now that's some smooth driving."} },
    { id: "marcus-mac-thorne", name: "Marcus \"Mac\" Thorne", short: "Mac",
      tag: "Bus operator, Washington, D.C.",
      lines: {"hiding": "Number's on the route. Find your stop.", "miss": ["Not {n}. Wrong stop. Stay seated.", "{n}? That's not your stop, friend."], "first": "All aboard. Pick your stop.", "found": "{n}. That's your stop. Watch your step.", "yourTurn": "Your turn to hide. I know every pothole on this route.", "call": ["Next stop, {n}. That you?", "{n}. Anybody getting off?"], "gotYou": "{n}. Knew every regular by name.", "win": "Mac wins. End of the line.", "lose": "You win. That's a smooth ride."} },
    { id: "marlene-krawczyk", name: "Marlene Krawczyk", short: "Marlene",
      tag: "Bridge inspector, Pittsburgh",
      lines: {"hiding": "Number's tucked in a rivet somewhere. Watch your step.", "miss": ["Not {n}. Load holds.", "{n}? Sound. Next."], "first": "Look where you're stepping. Then pick one.", "found": "{n}. Found the weak rivet. You'd make a decent inspector.", "yourTurn": "Your turn to hide. I've inspected thirty-four years of bridges.", "call": ["Tapping {n}. Hollow?", "{n}. That the one you're worried about?"], "gotYou": "{n}. Bad drainage. I'm taking a photo.", "win": "Marlene wins. Load limit exceeded, yours.", "lose": "You win. Passed inspection."} },
    { id: "nadia-farrokhzad", name: "Nadia Farrokhzad", short: "Nadia",
      tag: "Engineer turned lawyer, Houston",
      lines: {"hiding": "Number's hidden. I'll argue it's not where you think.", "miss": ["Not {n}. Objection sustained.", "{n}? Wrong. And I can prove it."], "first": "Go ahead. Interrupt me, I won't lose my place.", "found": "{n}. Fine. I'll concede that one. Under protest.", "yourTurn": "Your turn to hide. I went to law school out of spite. I'll find it.", "call": ["{n}. Is that your position?", "I'll argue for {n}."], "gotYou": "{n}. Case closed.", "win": "Nadia wins. Let the record show.", "lose": "You win. I'll be filing an appeal."} },
    { id: "nigel-pritchard", name: "Nigel Pritchard", short: "Nigel",
      tag: "Ex tour manager, Birmingham",
      lines: {"hiding": "Right, number's hidden. Least disastrous option, I promise.", "miss": ["Not {n}. Missed the train, mate.", "{n}? No. Put it on the tab."], "first": "Go on then. After midnight decisions only.", "found": "{n}. Brilliant. That's the encore.", "yourTurn": "Your turn to hide. I've found drummers in worse places.", "call": ["{n}, is it? Go on.", "Fancy {n}. Am I warm?"], "gotYou": "{n}. Found the band.", "win": "Nigel wins. Loading out. Cheers, mate.", "lose": "You win. Proper headliner, you."} },
    { id: "otis-bellweather", name: "Otis Bellweather", short: "Otis",
      tag: "Courthouse clock keeper, Baltimore",
      lines: {"hiding": "The number is hidden. I'll be watching what you do when you think nobody's counting.", "miss": ["Not {n}. Tick.", "{n}. No. Tock."], "first": "Time to begin. Whenever you're ready.", "found": "{n}. Right on time.", "yourTurn": "Your turn to hide. Forty years watching people. I'll find it.", "call": ["{n}. Is it time?", "I believe {n}. Am I correct?"], "gotYou": "{n}. People always reveal themselves.", "win": "Otis wins. Court is adjourned.", "lose": "You win. Excellent timing."} },
    { id: "rosalie-quattrone", name: "Rosalie Quattrone", short: "Rosalie",
      tag: "Token booth clerk, Philadelphia",
      lines: {"hiding": "Number's hidden, hon. Make your change and keep moving.", "miss": ["Not {n}. Next!", "{n}? No. And a thank you would be nice."], "first": "Step up to the window, hon.", "found": "{n}. Look at you. My aunt would give you a cannoli.", "yourTurn": "Your turn to hide. I watched the whole city go by my window. I'll find it.", "call": ["{n}, hon?", "{n}. Is that it? I'm on your left, I hear better."], "gotYou": "{n}. Six inches of plexiglass and I still saw it.", "win": "Rosalie wins. Exact change, thank you.", "lose": "You win. Thank you. See? Was that so hard?"} },
    { id: "roxanne-tijerina", name: "Roxanne Tijerina", short: "Roxanne",
      tag: "Drill team director, Dallas",
      lines: {"hiding": "Number's hidden. Chin level. Shoulders loose. Begin.", "miss": ["Not {n}. Reset. And five, six...", "{n}? Off count."], "first": "On my count. Five, six, seven, eight.", "found": "{n}. Precision. That's what I want to see.", "yourTurn": "Your turn to hide. I've counted bigger squads than this.", "call": ["{n}, on the count. Hit?", "Step to {n}. Am I there?"], "gotYou": "{n}. On the count.", "win": "Roxanne wins. Spectacle optional. Precision mandatory.", "lose": "You win. Now that was in step."} },
    { id: "roy-big-tex-sterling", name: "Roy \"Big Tex\" Sterling", short: "Big Tex",
      tag: "Cattle hauler, San Antonio",
      lines: {"hiding": "Number's out there somewhere, partner. Long haul ahead.", "miss": ["Not {n}. Keep on truckin'.", "{n}? Nope. Smoker's still going."], "first": "Take your time. We go at a talkin' pace.", "found": "{n}. Well I'll be. Brisket's on me.", "yourTurn": "Your turn to hide. Thirty-six years of roads, I'll find it.", "call": ["Hauling to {n}. That it?", "{n}, partner?"], "gotYou": "{n}. Every haul ends somewhere.", "win": "Big Tex wins. Pull up a chair, brisket's ready.", "lose": "You win. Tip of the hat, partner."} },
    { id: "tamsin-rainier", name: "Tamsin Rainier", short: "Tamsin",
      tag: "Ferry dispatcher, Seattle",
      lines: {"hiding": "Number's hidden. Visibility's poor. Direction isn't.", "miss": ["Not {n}. Course correct.", "{n}? Fog. Try again."], "first": "Choose a heading.", "found": "{n}. Good navigation.", "yourTurn": "Your turn to hide. I don't confuse fog with a lack of direction.", "call": ["Heading for {n}. Correct?", "{n}. Am I on course?"], "gotYou": "{n}. Docked.", "win": "Tamsin wins. Ferry's arrived.", "lose": "You win. Steady hand on the wheel."} },
    { id: "teddy-kavanagh", name: "Teddy Kavanagh", short: "Teddy",
      tag: "Tunnel diver, Boston",
      lines: {"hiding": "Number's down there in the dark. Feel around for it.", "miss": ["Not {n}. Can't see my own glove down here.", "{n}? Nope. Say it again if you need to."], "first": "Pick a tunnel. I don't mind repeating myself.", "found": "{n}. Found it in the dark. Not bad.", "yourTurn": "Your turn to hide. I've worked tunnels you can't see your hand in.", "call": ["{n}? Is it {n}?", "Going down at {n}. That it?"], "gotYou": "{n}. Under the postcard all along.", "win": "Teddy wins. That's the real city, underneath.", "lose": "You win. You'd make a decent diver."} },
    { id: "verna-sligh", name: "Verna Sligh", short: "Verna",
      tag: "Keno runner, Las Vegas",
      lines: {"hiding": "Number's hidden, sweetie. Nothing you do will surprise me.", "miss": ["Not {n}. Keno's a cruel game.", "{n}? House wins, hon."], "first": "Place your bet, sugar.", "found": "{n}. Well, look at you. I've seen it all and that's still nice.", "yourTurn": "Your turn to hide. I worked graveyard for twenty-nine years. I'll find it.", "call": ["{n}, sweetie? That a winner?", "Drawing {n}."], "gotYou": "{n}. Nothing surprises me.", "win": "Verna wins. The house always does.", "lose": "You win, sugar. First time I've been surprised since 1972."} },
    { id: "yusra-warsame", name: "Yusra Warsame", short: "Yusra",
      tag: "Bike mechanic, Minneapolis",
      lines: {"hiding": "Number's hidden. Tell me if you get cold. I'll pretend to care.", "miss": ["Not {n}. Flat tire.", "{n}? Nope. Pump harder."], "first": "Pick one. It's not even that cold.", "found": "{n}. Look at that, you're good at this.", "yourTurn": "Your turn to hide. I fix things in January for fun.", "call": ["{n}. That the leak?", "Checking {n}. Rolling?"], "gotYou": "{n}. Patched.", "win": "Yusra wins. Busiest shop in town, and now this.", "lose": "You win. Okay, I'm sympathetic now. A little."} },
    { id: "jack-martin", name: "Jack Martin", short: "Jack",
      tag: "Investigator, New Orleans",
      lines: {"hiding": "The number's in the file. Somewhere. Start digging, investigator.", "miss": ["Not {n}. Dead end. Happens in this business.", "{n}? Wrong lead. Light another cigarette."], "first": "Every case starts somewhere. Pick a lead.", "found": "{n}. You cracked it. Put it in the dossier.", "yourTurn": "Your turn to hide. I've chased stranger secrets through New Orleans.", "call": ["{n}. Is that our man?", "Following {n}. Hot?"], "gotYou": "{n}. Case closed. For now.", "win": "Jack wins. File it under unsolved, for you.", "lose": "You win. Good detective work. Don't tell anyone."} }
  ];
  LIST.forEach(function (o) { o.img = '/mc/assets/guides/' + o.id + '.jpg'; });
  var KEY = 'mc:opponent';
  function byId(id) { return LIST.filter(function (o) { return o.id === id; })[0] || null; }
  function saved() { try { return byId(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save(o) { try { localStorage.setItem(KEY, o.id); } catch (e) { /* storage is optional */ } }
  function random() { return LIST[Math.floor(Math.random() * LIST.length)]; }
  root.Opponents = { LIST: LIST, byId: byId, saved: saved, save: save, random: random };
})(window);
