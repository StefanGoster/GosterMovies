/* Shop stock: well-known films from 1990 to 2012 that a rental store of the
   time would carry beside the library. Public facts only, checked against
   Cinemeta. Nothing here is added to a library until someone takes it home.
   Rows are IMDb number, title, year, minutes and shelf. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GosterStoreStock = api;
})(typeof window !== 'undefined' ? window : {}, function () {
  'use strict';
  var rows = [
    ["tt0147800","10 Things I Hate About You",1999,97,"comedy"],
    ["tt0114746","12 Monkeys",1996,129,"scifi"],
    ["tt1232829","21 Jump Street",2012,109,"comedy"],
    ["tt0289043","28 Days Later",2003,113,"horror"],
    ["tt0389722","30 Days of Night",2007,113,"horror"],
    ["tt0416449","300",2007,117,"action"],
    ["tt0298203","8 Mile",2002,111,"drama"],
    ["tt0268978","A Beautiful Mind",2002,136,"drama"],
    ["tt0104257","A Few Good Men",1992,138,"drama"],
    ["tt0105265","A River Runs Through It",1992,123,"drama"],
    ["tt0212720","A.I. Artificial Intelligence",2001,146,"scifi"],
    ["tt0109040","Ace Ventura: Pet Detective",1994,86,"comedy"],
    ["tt0118571","Air Force One",1997,124,"action"],
    ["tt0103639","Aladdin",1992,91,"family"],
    ["tt0181875","Almost Famous",2000,124,"drama"],
    ["tt0211915","Amélie",2002,122,"drama"],
    ["tt0169547","American Beauty",1999,122,"drama"],
    ["tt0765429","American Gangster",2007,157,"crime"],
    ["tt0163651","American Pie",1999,95,"comedy"],
    ["tt0118615","Anaconda",1997,90,"horror"],
    ["tt0357413","Anchorman: The Legend of Ron Burgundy",2004,95,"comedy"],
    ["tt0112384","Apollo 13",1995,140,"drama"],
    ["tt0099052","Arachnophobia",1990,109,"horror"],
    ["tt1024648","Argo",2012,120,"drama"],
    ["tt0120591","Armageddon",1998,151,"scifi"],
    ["tt0106308","Army of Darkness",1993,89,"horror"],
    ["tt1478964","Attack the Block",2011,88,"comedy"],
    ["tt0118655","Austin Powers: International Man of Mystery",1997,89,"comedy"],
    ["tt0145660","Austin Powers: The Spy Who Shagged Me",1999,95,"comedy"],
    ["tt0499549","Avatar",2009,162,"scifi"],
    ["tt0112431","Babe",1995,92,"family"],
    ["tt0099088","Back to the Future Part III",1990,119,"scifi"],
    ["tt0112442","Bad Boys",1995,119,"action"],
    ["tt0172156","Bad Boys II",2003,146,"action"],
    ["tt0103772","Basic Instinct",1992,128,"suspense"],
    ["tt0372784","Batman Begins",2005,140,"action"],
    ["tt0103776","Batman Returns",1992,126,"action"],
    ["tt0101414","Beauty and the Beast",1991,84,"family"],
    ["tt0103786","Beethoven",1992,87,"family"],
    ["tt0142342","Big Daddy",1999,93,"comedy"],
    ["tt0112508","Billy Madison",1995,90,"comedy"],
    ["tt0265086","Black Hawk Down",2002,145,"action"],
    ["tt0120611","Blade",1998,121,"action"],
    ["tt0101507","Boyz n the Hood",1991,112,"crime"],
    ["tt1217209","Brave",2012,93,"family"],
    ["tt0112573","Braveheart",1995,178,"action"],
    ["tt1478338","Bridesmaids",2011,125,"comedy"],
    ["tt0315327","Bruce Almighty",2003,101,"comedy"],
    ["tt0103919","Candyman",1992,100,"horror"],
    ["tt0458339","Captain America: The First Avenger",2011,124,"scifi"],
    ["tt0106519","Carlito's Way",1993,144,"crime"],
    ["tt0112641","Casino",1995,179,"crime"],
    ["tt0381061","Casino Royale",2006,144,"action"],
    ["tt0112642","Casper",1995,100,"family"],
    ["tt0162222","Cast Away",2000,143,"drama"],
    ["tt0264464","Catch Me If You Can",2002,141,"drama"],
    ["tt0120630","Chicken Run",2000,84,"family"],
    ["tt0099253","Child's Play 2",1990,84,"horror"],
    ["tt0206634","Children of Men",2007,109,"scifi"],
    ["tt1706593","Chronicle",2012,84,"scifi"],
    ["tt0317248","City of God",2004,129,"crime"],
    ["tt0109445","Clerks",1994,92,"comedy"],
    ["tt0106582","Cliffhanger",1993,113,"action"],
    ["tt0112697","Clueless",1995,97,"comedy"],
    ["tt0118880","Con Air",1997,116,"action"],
    ["tt0118884","Contact",1997,150,"scifi"],
    ["tt1598778","Contagion",2011,106,"suspense"],
    ["tt0106611","Cool Runnings",1993,98,"family"],
    ["tt1570728","Crazy, Stupid, Love.",2011,118,"comedy"],
    ["tt0112740","Crimson Tide",1995,116,"suspense"],
    ["tt0190332","Crouching Tiger, Hidden Dragon",2001,120,"action"],
    ["tt0099348","Dances with Wolves",1990,181,"drama"],
    ["tt0363547","Dawn of the Dead",2004,101,"horror"],
    ["tt0112818","Dead Man Walking",1996,122,"drama"],
    ["tt0149261","Deep Blue Sea",1999,105,"horror"],
    ["tt0120647","Deep Impact",1998,122,"scifi"],
    ["tt0106697","Demolition Man",1993,115,"scifi"],
    ["tt0112851","Desperado",1995,104,"action"],
    ["tt0112864","Die Hard with a Vengeance",1995,128,"action"],
    ["tt1136608","District 9",2009,112,"scifi"],
    ["tt1853728","Django Unchained",2012,165,"drama"],
    ["tt0364725","Dodgeball: A True Underdog Story",2004,92,"comedy"],
    ["tt0119008","Donnie Brasco",1997,127,"crime"],
    ["tt0103874","Dracula",1992,128,"horror"],
    ["tt0780504","Drive",2011,100,"action"],
    ["tt0242423","Dude, Where's My Car?",2000,83,"comedy"],
    ["tt0109686","Dumb and Dumber",1994,107,"comedy"],
    ["tt0319343","Elf",2003,97,"comedy"],
    ["tt1855199","End of Watch",2012,109,"action"],
    ["tt0195685","Erin Brockovich",2000,131,"drama"],
    ["tt0338013","Eternal Sunshine of the Spotless Mind",2004,108,"scifi"],
    ["tt0119081","Event Horizon",1997,96,"scifi"],
    ["tt0119094","Face/Off",1997,139,"action"],
    ["tt0195714","Final Destination",2000,98,"horror"],
    ["tt0266543","Finding Nemo",2003,100,"family"],
    ["tt1907668","Flight",2012,138,"suspense"],
    ["tt0109830","Forrest Gump",1994,142,"drama"],
    ["tt0106965","Free Willy",1993,112,"family"],
    ["tt0113118","Friday",1995,91,"comedy"],
    ["tt0101921","Fried Green Tomatoes",1992,130,"drama"],
    ["tt0116367","From Dusk Till Dawn",1996,108,"horror"],
    ["tt0177789","Galaxy Quest",1999,102,"scifi"],
    ["tt0217505","Gangs of New York",2002,168,"crime"],
    ["tt0119177","Gattaca",1997,107,"scifi"],
    ["tt0099653","Ghost",1990,127,"drama"],
    ["tt0288477","Ghost Ship",2002,91,"horror"],
    ["tt0172495","Gladiator",2000,155,"action"],
    ["tt0113189","GoldenEye",1995,130,"action"],
    ["tt0187078","Gone in 60 Seconds",2000,118,"action"],
    ["tt0119217","Good Will Hunting",1998,127,"drama"],
    ["tt0099685","GoodFellas",1990,145,"crime"],
    ["tt0107048","Groundhog Day",1993,101,"comedy"],
    ["tt0120693","Half Baked",1998,82,"comedy"],
    ["tt0993842","Hanna",2011,111,"action"],
    ["tt0116483","Happy Gilmore",1996,92,"comedy"],
    ["tt0304141","Harry Potter and the Prisoner of Azkaban",2004,141,"scifi"],
    ["tt0241527","Harry Potter and the Sorcerer's Stone",2001,152,"scifi"],
    ["tt0107120","Hocus Pocus",1993,96,"family"],
    ["tt0099785","Home Alone",1990,103,"family"],
    ["tt0104431","Home Alone 2: Lost in New York",1992,120,"family"],
    ["tt0102057","Hook",1991,142,"family"],
    ["tt1499658","Horrible Bosses",2011,98,"comedy"],
    ["tt0450278","Hostel",2006,94,"horror"],
    ["tt0185371","House on Haunted Hill",1999,93,"horror"],
    ["tt0170016","How the Grinch Stole Christmas",2000,105,"family"],
    ["tt0892769","How to Train Your Dragon",2010,98,"family"],
    ["tt0119345","I Know What You Did Last Summer",1997,102,"horror"],
    ["tt0343818","I, Robot",2004,115,"scifi"],
    ["tt0268380","Ice Age",2002,81,"family"],
    ["tt1375666","Inception",2010,148,"scifi"],
    ["tt0116629","Independence Day",1996,145,"scifi"],
    ["tt1591095","Insidious",2011,102,"horror"],
    ["tt0110148","Interview with the Vampire: The Vampire Chronicles",1994,123,"horror"],
    ["tt0758758","Into the Wild",2007,148,"drama"],
    ["tt0371746","Iron Man",2008,126,"action"],
    ["tt0119396","Jackie Brown",1997,154,"crime"],
    ["tt0263488","Jeepers Creepers",2001,90,"horror"],
    ["tt0116695","Jerry Maguire",1996,139,"drama"],
    ["tt0113497","Jumanji",1995,104,"family"],
    ["tt0107290","Jurassic Park",1993,127,"scifi"],
    ["tt0266697","Kill Bill: Vol. 1",2003,111,"action"],
    ["tt0378194","Kill Bill: Vol. 2",2004,136,"action"],
    ["tt0478311","Knocked Up",2007,129,"comedy"],
    ["tt0441773","Kung Fu Panda",2008,90,"family"],
    ["tt0250494","Legally Blonde",2001,96,"comedy"],
    ["tt0110322","Legends of the Fall",1995,133,"drama"],
    ["tt0122151","Lethal Weapon 4",1998,127,"action"],
    ["tt0119528","Liar Liar",1997,86,"comedy"],
    ["tt0454876","Life of Pi",2012,127,"scifi"],
    ["tt0275847","Lilo & Stitch",2002,85,"family"],
    ["tt1219289","Limitless",2011,106,"scifi"],
    ["tt0120735","Lock, Stock and Two Smoking Barrels",1998,105,"crime"],
    ["tt1276104","Looper",2012,118,"scifi"],
    ["tt0335266","Lost in Translation",2003,102,"drama"],
    ["tt0314331","Love Actually",2003,135,"drama"],
    ["tt0351283","Madagascar",2005,86,"family"],
    ["tt0328107","Man on Fire",2004,146,"action"],
    ["tt0311113","Master and Commander: The Far Side of the World",2003,138,"action"],
    ["tt0117008","Matilda",1996,98,"family"],
    ["tt0377092","Mean Girls",2004,97,"comedy"],
    ["tt0212338","Meet the Parents",2000,108,"comedy"],
    ["tt0119654","Men in Black",1997,98,"scifi"],
    ["tt1409024","Men in Black 3",2012,106,"comedy"],
    ["tt0107554","Menace II Society",1993,97,"crime"],
    ["tt1605783","Midnight in Paris",2011,94,"scifi"],
    ["tt0405159","Million Dollar Baby",2005,132,"drama"],
    ["tt1229238","Mission: Impossible - Ghost Protocol",2011,133,"action"],
    ["tt1210166","Moneyball",2011,134,"drama"],
    ["tt0198781","Monsters, Inc.",2001,92,"family"],
    ["tt0107614","Mrs. Doubtfire",1993,125,"comedy"],
    ["tt0120762","Mulan",1998,88,"family"],
    ["tt0104952","My Cousin Vinny",1992,119,"comedy"],
    ["tt0374900","Napoleon Dynamite",2004,95,"comedy"],
    ["tt0110632","Natural Born Killers",1994,119,"crime"],
    ["tt0477347","Night at the Museum",2006,108,"family"],
    ["tt0125439","Notting Hill",1999,124,"drama"],
    ["tt0190590","O Brother, Where Art Thou?",2001,107,"comedy"],
    ["tt0151804","Office Space",1999,90,"comedy"],
    ["tt0302886","Old School",2003,92,"comedy"],
    ["tt0213149","Pearl Harbor",2001,183,"drama"],
    ["tt0105128","Pet Sematary II",1992,100,"horror"],
    ["tt0134847","Pitch Black",2000,108,"scifi"],
    ["tt0102685","Point Break",1991,122,"action"],
    ["tt0100405","Pretty Woman",1990,120,"drama"],
    ["tt1446714","Prometheus",2012,124,"scifi"],
    ["tt0110912","Pulp Fiction",1994,154,"crime"],
    ["tt1192628","Rango",2011,107,"family"],
    ["tt0117438","Ransom",1996,121,"suspense"],
    ["tt0382932","Ratatouille",2007,111,"family"],
    ["tt0421239","Red Eye",2005,85,"suspense"],
    ["tt0210945","Remember the Titans",2000,113,"drama"],
    ["tt0180093","Requiem for a Dream",2000,102,"drama"],
    ["tt0105236","Reservoir Dogs",1992,99,"crime"],
    ["tt0120804","Resident Evil",2002,100,"horror"],
    ["tt1318514","Rise of the Planet of the Apes",2011,105,"scifi"],
    ["tt0257044","Road to Perdition",2002,117,"crime"],
    ["tt0102798","Robin Hood: Prince of Thieves",1991,143,"action"],
    ["tt0117509","Romeo + Juliet",1996,120,"drama"],
    ["tt0108002","Rudy",1993,114,"drama"],
    ["tt0120812","Rush Hour",1998,97,"action"],
    ["tt0120815","Saving Private Ryan",1998,169,"drama"],
    ["tt0387564","Saw",2004,103,"horror"],
    ["tt0105323","Scent of a Woman",1993,156,"drama"],
    ["tt0108052","Schindler's List",1994,195,"drama"],
    ["tt0332379","School of Rock",2003,110,"comedy"],
    ["tt0117571","Scream",1996,112,"horror"],
    ["tt0120082","Scream 2",1997,120,"horror"],
    ["tt0379786","Serenity",2005,119,"scifi"],
    ["tt0365748","Shaun of the Dead",2004,99,"comedy"],
    ["tt0126029","Shrek",2001,90,"family"],
    ["tt0298148","Shrek 2",2004,92,"family"],
    ["tt1045658","Silver Linings Playbook",2012,122,"drama"],
    ["tt0401792","Sin City",2005,124,"crime"],
    ["tt0105417","Sister Act",1992,100,"comedy"],
    ["tt1074638","Skyfall",2012,143,"action"],
    ["tt0102945","Sleeping with the Enemy",1991,99,"suspense"],
    ["tt0108160","Sleepless in Seattle",1993,105,"drama"],
    ["tt1010048","Slumdog Millionaire",2008,121,"drama"],
    ["tt0208092","Snatch",2001,103,"crime"],
    ["tt0117705","Space Jam",1996,87,"family"],
    ["tt0111257","Speed",1994,116,"action"],
    ["tt0145487","Spider-Man",2002,121,"action"],
    ["tt0316654","Spider-Man 2",2004,127,"action"],
    ["tt0245429","Spirited Away",2003,125,"family"],
    ["tt0227538","Spy Kids",2001,88,"family"],
    ["tt0796366","Star Trek",2009,127,"scifi"],
    ["tt0120915","Star Wars: Episode I - The Phantom Menace",1999,136,"scifi"],
    ["tt0121766","Star Wars: Episode III - Revenge of the Sith",2005,140,"scifi"],
    ["tt0120201","Starship Troopers",1997,129,"scifi"],
    ["tt0838283","Step Brothers",2008,98,"comedy"],
    ["tt0829482","Superbad",2007,113,"comedy"],
    ["tt0936501","Taken",2009,94,"action"],
    ["tt0120855","Tarzan",1999,88,"family"],
    ["tt1637725","Ted",2012,107,"comedy"],
    ["tt0103064","Terminator 2: Judgment Day",1991,137,"action"],
    ["tt0405422","The 40-Year-Old Virgin",2005,116,"comedy"],
    ["tt0948470","The Amazing Spider-Man",2012,136,"scifi"],
    ["tt0848228","The Avengers",2012,143,"scifi"],
    ["tt0118715","The Big Lebowski",1998,117,"comedy"],
    ["tt0185937","The Blair Witch Project",1999,81,"horror"],
    ["tt0144117","The Boondock Saints",2000,108,"crime"],
    ["tt1194173","The Bourne Legacy",2012,135,"action"],
    ["tt1259521","The Cabin in the Woods",2012,95,"horror"],
    ["tt0115963","The Craft",1996,101,"horror"],
    ["tt0468569","The Dark Knight",2008,152,"action"],
    ["tt1345836","The Dark Knight Rises",2012,165,"crime"],
    ["tt0319262","The Day After Tomorrow",2004,124,"scifi"],
    ["tt0435625","The Descent",2006,100,"horror"],
    ["tt0404032","The Exorcism of Emily Rose",2005,122,"horror"],
    ["tt0133751","The Faculty",1998,104,"horror"],
    ["tt0232500","The Fast and the Furious",2001,106,"action"],
    ["tt0119116","The Fifth Element",1997,126,"scifi"],
    ["tt0099674","The Godfather Part III",1990,162,"crime"],
    ["tt0120689","The Green Mile",1999,189,"drama"],
    ["tt1601913","The Grey",2012,117,"action"],
    ["tt0391198","The Grudge",2004,92,"horror"],
    ["tt0104389","The Hand That Rocks the Cradle",1992,110,"suspense"],
    ["tt1119646","The Hangover",2009,100,"comedy"],
    ["tt1454029","The Help",2011,146,"drama"],
    ["tt1392170","The Hunger Games",2012,142,"scifi"],
    ["tt0317705","The Incredibles",2004,115,"family"],
    ["tt0129167","The Iron Giant",1999,86,"family"],
    ["tt0104691","The Last of the Mohicans",1992,112,"action"],
    ["tt0110357","The Lion King",1994,89,"family"],
    ["tt0120737","The Lord of the Rings: The Fellowship of the Ring",2001,179,"scifi"],
    ["tt0167260","The Lord of the Rings: The Return of the King",2003,201,"scifi"],
    ["tt0167261","The Lord of the Rings: The Two Towers",2002,179,"scifi"],
    ["tt0110475","The Mask",1994,101,"comedy"],
    ["tt0133093","The Matrix",1999,136,"scifi"],
    ["tt0234215","The Matrix Reloaded",2003,138,"scifi"],
    ["tt0104868","The Mighty Ducks",1992,101,"family"],
    ["tt0884328","The Mist",2007,126,"horror"],
    ["tt0107688","The Nightmare Before Christmas",1993,76,"family"],
    ["tt0332280","The Notebook",2004,123,"drama"],
    ["tt0120783","The Parent Trap",1998,128,"family"],
    ["tt0247638","The Princess Diaries",2001,115,"family"],
    ["tt0454921","The Pursuit of Happyness",2006,117,"drama"],
    ["tt0298130","The Ring",2002,115,"horror"],
    ["tt0117500","The Rock",1996,137,"action"],
    ["tt0265666","The Royal Tenenbaums",2002,110,"comedy"],
    ["tt0108037","The Sandlot",1993,101,"family"],
    ["tt0111070","The Santa Clause",1994,97,"family"],
    ["tt0111161","The Shawshank Redemption",1994,142,"drama"],
    ["tt1285016","The Social Network",2010,121,"drama"],
    ["tt0324216","The Texas Chainsaw Massacre",2003,98,"horror"],
    ["tt0293662","The Transporter",2002,92,"action"],
    ["tt0120484","The Waterboy",1998,90,"comedy"],
    ["tt1125849","The Wrestler",2009,109,"drama"],
    ["tt0469494","There Will Be Blood",2008,158,"drama"],
    ["tt0129387","There's Something About Mary",1998,120,"comedy"],
    ["tt0245674","Thir13en Ghosts",2001,91,"horror"],
    ["tt0800369","Thor",2011,115,"scifi"],
    ["tt0120338","Titanic",1997,194,"drama"],
    ["tt0114694","Tommy Boy",1995,98,"comedy"],
    ["tt0100802","Total Recall",1990,113,"scifi"],
    ["tt0114709","Toy Story",1995,81,"family"],
    ["tt0120363","Toy Story 2",1999,92,"family"],
    ["tt0435761","Toy Story 3",2010,103,"family"],
    ["tt0139654","Training Day",2001,122,"crime"],
    ["tt0100814","Tremors",1990,96,"horror"],
    ["tt0942385","Tropic Thunder",2008,107,"comedy"],
    ["tt0332452","Troy",2004,163,"action"],
    ["tt0111503","True Lies",1994,141,"action"],
    ["tt0108399","True Romance",1993,119,"crime"],
    ["tt1099212","Twilight",2008,122,"suspense"],
    ["tt0117998","Twister",1996,113,"scifi"],
    ["tt0105690","Under Siege",1992,102,"action"],
    ["tt1049413","Up",2009,96,"family"],
    ["tt0146336","Urban Legend",1998,100,"horror"],
    ["tt0910970","WALL·E",2008,98,"family"],
    ["tt0407304","War of the Worlds",2005,117,"scifi"],
    ["tt1291584","Warrior",2011,140,"action"],
    ["tt0114898","Waterworld",1995,135,"scifi"],
    ["tt0105793","Wayne's World",1992,94,"comedy"],
    ["tt0396269","Wedding Crashers",2005,119,"comedy"],
    ["tt1772341","Wreck-It Ralph",2012,101,"family"],
    ["tt0295700","Wrong Turn",2003,84,"horror"],
    ["tt0120903","X-Men",2000,104,"action"],
    ["tt1270798","X-Men: First Class",2011,132,"scifi"],
    ["tt0290334","X2: X-Men United",2003,133,"action"],
    ["tt0128853","You've Got Mail",1998,119,"drama"],
    ["tt1156398","Zombieland",2009,88,"horror"],
    ["tt0196229","Zoolander",2001,89,"comedy"]
  ];
  // Shelves for films that are already in the public catalog.
  var library = {
    action: "a-history-of-violence-2005 absolute-power-1997 arlington-road-1999 blood-work-2002 body-of-lies-2008 breakdown-1997 collateral-2004 conspiracy-theory-1997 crimson-rivers-ii-2004 enemy-of-the-state-1998 fallen-1998 heat-1995 in-the-line-of-fire-1993 indiana-jones-and-the-kingdom-of-the-crystal-skull-2008 jack-reacher-2012 law-abiding-citizen-2009 mission-impossible-1996 mud-2012 national-treasure-2004 national-treasure-book-of-secrets-2007 pirates-of-the-caribbean-the-curse-of-the-black-pearl-2003 ronin-1998 safe-house-2012 salt-2010 sherlock-holmes-2009 sherlock-holmes-a-game-of-shadows-2011 shooter-2007 source-code-2011 spy-game-2001 the-beach-2000 the-bourne-identity-2002 the-bourne-supremacy-2004 the-bourne-ultimatum-2007 the-chaser-2008 the-devil-s-own-1997 the-fugitive-1993 the-international-2009 the-italian-job-2003 the-negotiator-1998 the-recruit-2003 the-river-wild-1994 the-skulls-2000 the-sum-of-all-fears-2002 unknown-2011 vantage-point-2008",
    scifi: "big-fish-2003 dark-city-1998 deja-vu-2006 donnie-darko-2001 hellboy-2004 knowing-2009 lara-croft-tomb-raider-2001 lara-croft-tomb-raider-the-cradle-of-life-2003 minority-report-2002 paycheck-2003 prince-of-persia-the-sands-of-time-2010 signs-2002 stargate-1994 super-8-2011 the-butterfly-effect-2004 the-devil-s-advocate-1997 the-forgotten-2004 the-illusionist-2006 the-jacket-2005 the-lake-house-2006 the-league-of-extraordinary-gentlemen-2003 the-lovely-bones-2009 the-manchurian-candidate-2004 the-mummy-1999 the-mummy-returns-2001 the-mummy-tomb-of-the-dragon-emperor-2008 the-prestige-2006 the-thirteenth-floor-1999 triangle-2009 unbreakable-2000 van-helsing-2004 vanilla-sky-2001",
    comedy: "cold-weather-2010 hot-fuzz-2007 in-bruges-2008 kiss-kiss-bang-bang-2005 matchstick-men-2003 moonrise-kingdom-2012 sahara-2005 sneakers-1992 the-brothers-bloom-2008 the-ice-harvest-2005 the-librarian-quest-for-the-spear-2004 the-mask-of-zorro-1998 the-rundown-2003 the-truman-show-1998 zero-effect-1998",
    family: "atlantis-the-lost-empire-2001 hugo-2011 journey-to-the-center-of-the-earth-2008 the-adventures-of-tintin-2011 the-secret-garden-1993",
    drama: "the-insider-1999 the-sweet-hereafter-1997",
    suspense: "a-time-to-kill-1996 angels-demons-2009 cape-fear-1991 copycat-1995 disturbia-2007 double-jeopardy-1999 eagle-eye-2008 eyes-wide-shut-1999 flightplan-2005 identity-2003 insomnia-2002 jfk-1991 lantana-2001 lost-highway-1997 memento-2000 misery-1990 mulholland-drive-2001 no-country-for-old-men-2007 panic-room-2002 phone-booth-2002 presumed-innocent-1990 secret-window-2004 shutter-island-2010 the-clearing-2004 the-constant-gardener-2005 the-da-vinci-code-2006 the-firm-1993 the-game-1997 the-hunt-for-red-october-1990 the-machinist-2004 the-ninth-gate-1999 the-pelican-brief-1993 the-secret-in-their-eyes-2009 the-sixth-sense-1999 the-spanish-prisoner-1997 the-village-2004 tinker-tailor-soldier-spy-2011 what-lies-beneath-2000",
    crime: "8mm-1999 a-perfect-murder-1998 a-simple-plan-1998 along-came-a-spider-2001 basic-2003 before-the-devil-knows-you-re-dead-2007 bound-1996 breach-2007 brick-2005 changeling-2008 dead-again-1991 deceiver-1997 devil-in-a-blue-dress-1995 dirty-pretty-things-2002 dolores-claiborne-1995 fargo-1996 fight-club-1999 fracture-2007 frailty-2001 frequency-2000 gone-baby-gone-2007 hannibal-2001 hollywoodland-2006 in-the-electric-mist-2009 in-the-valley-of-elah-2007 inside-man-2006 insomnia-1997 jennifer-8-1992 kiss-the-girls-1997 l-a-confidential-1997 lucky-number-slevin-2006 malice-1993 memories-of-murder-2003 michael-clayton-2007 mother-2009 murder-by-numbers-2002 mystic-river-2003 ocean-s-eleven-2001 primal-fear-1996 red-dragon-2002 red-rock-west-1993 runaway-jury-2003 se7en-1995 shallow-grave-1994 shattered-1991 smilla-s-sense-of-snow-1997 state-of-play-2009 taking-lives-2004 tell-no-one-2006 the-adjustment-bureau-2011 the-black-dahlia-2006 the-body-2012 the-bone-collector-1999 the-client-1994 the-crimson-rivers-2000 the-dancer-upstairs-2002 the-departed-2006 the-general-s-daughter-1999 the-ghost-writer-2010 the-girl-with-the-dragon-tattoo-2009 the-girl-with-the-dragon-tattoo-2011 the-interpreter-2005 the-interview-1998 the-last-seduction-1994 the-life-of-david-gale-2003 the-lincoln-lawyer-2011 the-lookout-2007 the-number-23-2007 the-oxford-murders-2008 the-pledge-2001 the-salton-sea-2002 the-talented-mr-ripley-1999 the-thomas-crown-affair-1999 the-usual-suspects-1995 the-watcher-2000 transsiberian-2008 twisted-2004 under-suspicion-2000 untraceable-2008 winter-s-bone-2010 zodiac-2007",
    horror: "constantine-2005 cure-1997 end-of-days-1999 from-hell-2001 gothika-2003 in-the-mouth-of-madness-1994 jacob-s-ladder-1990 pi-1998 session-9-2001 sleepy-hollow-1999 stigmata-1999 stir-of-echoes-1999 the-cell-2000 the-devil-s-backbone-2001 the-gift-2000 the-mothman-prophecies-2002 the-nameless-1999 the-night-listener-2006 the-order-2003 the-orphanage-2007 the-others-2001 the-silence-of-the-lambs-1991 the-skeleton-key-2005 the-vanishing-1993 timecrimes-2007"
  };
  var shelves = {};
  Object.keys(library).forEach(function (shelf) { library[shelf].split(' ').forEach(function (id) { if (id) shelves[id] = shelf; }); });
  var movies = rows.map(function (row) {
    var source = 'https://v3-cinemeta.strem.io/meta/movie/' + row[0] + '.json';
    var movie = {
      id: 'imdb-' + row[0], imdbId: row[0], type: 'movie', title: row[1], name: row[1], year: row[2],
      poster: 'https://images.metahub.space/poster/small/' + row[0] + '/img', posterSource: source, source: source,
      shelf: row[4], stock: true
    };
    if (row[3]) { movie.runtimeMinutes = row[3]; movie.runtimeSource = source; }
    return Object.freeze(movie);
  });
  // Films added later bring their own genres.
  function shelf(movie) {
    if (movie.shelf || shelves[movie.id]) return movie.shelf || shelves[movie.id];
    var genres = (movie.genres || []).map(String);
    var has = function () { return Array.prototype.some.call(arguments, function (name) { return genres.indexOf(name) >= 0; }); };
    if (has('Horror')) return 'horror';
    if (has('Family', 'Animation')) return 'family';
    if (has('Sci-Fi', 'Fantasy')) return 'scifi';
    if (has('Comedy') && !has('Thriller')) return 'comedy';
    if (has('Action', 'Adventure')) return 'action';
    if (has('Crime')) return 'crime';
    if (genres.length && !has('Thriller', 'Mystery')) return 'drama';
    return 'suspense';
  }
  // Shops file by the first real word.
  function byName(a, b) {
    var name = function (movie) { return String(movie.title).replace(/^(the|an|a)\s+/i, ''); };
    return name(a).localeCompare(name(b), 'en', { numeric: true, sensitivity: 'base' }) || a.year - b.year;
  }
  // Evenly spaced picks keep the whole alphabet on a shelf that is too small.
  function thin(list, size) {
    if (list.length <= size) return list.slice();
    return Array.from({ length: size }, function (_, i) { return list[Math.floor(i * list.length / size)]; });
  }
  // Which films stand where: eight genre faces, the new-release wall, and the
  // long walls with the big rentals of each decade.
  function plan(list, picks) {
    var floor = { new: [], nineties: [], thousands: [], staff: [], posters: [] };
    ['action', 'scifi', 'comedy', 'family', 'drama', 'suspense', 'crime', 'horror'].forEach(function (name) { floor[name] = []; });
    var sorted = list.slice().sort(byName), hits = sorted.filter(function (movie) { return movie.stock; });
    if (hits.length < 40) hits = sorted;
    sorted.forEach(function (movie) { floor[shelf(movie)].push(movie); if (movie.year >= 2010) floor.new.push(movie); });
    floor.nineties = thin(hits.filter(function (movie) { return movie.year < 2000; }), 54);
    floor.thousands = thin(hits.filter(function (movie) { return movie.year >= 2000 && movie.year < 2010; }), 54);
    floor.staff = (picks && picks.length ? picks : sorted).slice(0, 48);
    if (!floor.new.length) floor.new = sorted.slice();
    floor.posters = thin(floor.new, 6);
    return floor;
  }
  // Fill a run of shelf places. Spare places hold more copies of the same film.
  function fill(list, places) {
    if (list.length >= places) return thin(list, places);
    var row = [], spare = places - list.length, total = 0, given = 0;
    var want = list.map(function (movie) {
      var seed = 0, key = String(movie.imdbId || movie.id);
      for (var i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) % 9973;
      total += 1 + (seed % 4);
      return total;
    });
    list.forEach(function (movie, i) {
      var upto = Math.round(spare * want[i] / total);
      for (var n = 0; n <= upto - given; n++) row.push(movie);
      given = upto;
    });
    return row;
  }
  return Object.freeze({ movies: Object.freeze(movies), shelf: shelf, byName: byName, thin: thin, plan: plan, fill: fill });
});
