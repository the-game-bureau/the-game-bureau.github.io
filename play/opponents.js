/* MISSION CONTROL opponents (thegamebureau.com/play): who sits across the table when you play alone.
   Portraits live in /mc/assets/guides/<id>.jpg (600 px). name is shown on the picker; short is what
   the game calls them ("Tank wins, 310 to 200"). The choice is kept in this browser (mc:opponent).
   Alternate portraits also in that folder, not used here: imani-greaves-miami, isaiah-tolliver-cincinnati,
   tamsin-rainier-seattle. */
(function (root) {
  'use strict';
  var LIST = [
    { id: "cass-mercer", name: "Cass Mercer", short: "Cass" },
    { id: "curtis-vandiver-boyle", name: "Curtis Vandiver Boyle", short: "Curtis" },
    { id: "darrell-tank-vance", name: "Darrell \"Tank\" Vance", short: "Tank" },
    { id: "deacon-rusk", name: "Deacon Rusk", short: "Deacon" },
    { id: "delores-dee-pickens", name: "Delores \"Dee\" Pickens", short: "Dee" },
    { id: "dwight-ironhead-miller", name: "Dwight \"Ironhead\" Miller", short: "Ironhead" },
    { id: "ephraim-doggett", name: "Ephraim Doggett", short: "Ephraim" },
    { id: "gideon-gid-finch", name: "Gideon \"Gid\" Finch", short: "Gid" },
    { id: "harry-cap-compagno", name: "Harry \"Cap\" Compagno", short: "Cap" },
    { id: "hector-el-martillo-valenzuela", name: "Hector \"El Martillo\" Valenzuela", short: "El Martillo" },
    { id: "hollis-yarrow", name: "Hollis Yarrow", short: "Hollis" },
    { id: "imani-greaves", name: "Imani Greaves", short: "Imani" },
    { id: "isaiah-tolliver", name: "Isaiah Tolliver", short: "Isaiah" },
    { id: "lenora-vale", name: "Lenora Vale", short: "Lenora" },
    { id: "marcus-mac-thorne", name: "Marcus \"Mac\" Thorne", short: "Mac" },
    { id: "marlene-krawczyk", name: "Marlene Krawczyk", short: "Marlene" },
    { id: "nadia-farrokhzad", name: "Nadia Farrokhzad", short: "Nadia" },
    { id: "nigel-pritchard", name: "Nigel Pritchard", short: "Nigel" },
    { id: "otis-bellweather", name: "Otis Bellweather", short: "Otis" },
    { id: "rosalie-quattrone", name: "Rosalie Quattrone", short: "Rosalie" },
    { id: "roxanne-tijerina", name: "Roxanne Tijerina", short: "Roxanne" },
    { id: "roy-big-tex-sterling", name: "Roy \"Big Tex\" Sterling", short: "Big Tex" },
    { id: "tamsin-rainier", name: "Tamsin Rainier", short: "Tamsin" },
    { id: "teddy-kavanagh", name: "Teddy Kavanagh", short: "Teddy" },
    { id: "verna-sligh", name: "Verna Sligh", short: "Verna" },
    { id: "yusra-warsame", name: "Yusra Warsame", short: "Yusra" },
    { id: "jack-martin", name: "Jack Martin", short: "Jack" }
  ];
  LIST.forEach(function (o) { o.img = '/mc/assets/guides/' + o.id + '.jpg'; });
  var KEY = 'mc:opponent';
  function byId(id) { return LIST.filter(function (o) { return o.id === id; })[0] || null; }
  function saved() { try { return byId(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save(o) { try { localStorage.setItem(KEY, o.id); } catch (e) { /* storage is optional */ } }
  function random() { return LIST[Math.floor(Math.random() * LIST.length)]; }
  root.Opponents = { LIST: LIST, byId: byId, saved: saved, save: save, random: random };
})(window);
