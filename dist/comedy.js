// Public identifiers, release years and running times checked against
// Cinemeta. Browsing a shelf does not register its films in the PC library.
(function (root) {
  'use strict';
  const groups = [
    { key: "spoofs", label: "Spoofs", title: "Scary Movie & other spoofs",
      description: "Slashers, teen movies and superheroes all take a hit.", titles: [
        ["tt0175142","Scary Movie",2000,88,"A masked caller picks the wrong group of teenagers. Every horror movie rule is about to go out the window."],
        ["tt0257106","Scary Movie 2",2001,82],
        ["tt0306047","Scary Movie 3",2003,84],
        ["tt0362120","Scary Movie 4",2006,83],
        ["tt0795461","Scary Movie 5",2013,86],
        ["tt0277371","Not Another Teen Movie",2001,89],
        ["tt0426592","Superhero Movie",2008,82],
        ["tt2243537","A Haunted House",2013,86],
        ["tt2828996","A Haunted House 2",2014,87],
        ["tt1666186","Vampires Suck",2010,82],
        ["tt1073498","Meet the Spartans",2008,84],
        ["tt0466342","Date Movie",2006,83],
        ["tt0799949","Epic Movie",2007,85],
        ["tt1213644","Disaster Movie",2008,87],
        ["tt0116126","Don't Be a Menace to South Central While Drinking Your Juice in the Hood",1996,89],
        ["tt0132347","Mystery Men",1999,121],
        ["tt0102059","Hot Shots!",1991,85],
        ["tt0107144","Hot Shots! Part Deux",1993,88],
        ["tt0080339","Airplane!",1980,88],
    ] },
    { key: "jackie", label: "Jackie Chan", title: "Jackie Chan on the run",
      description: "From Rush Hour to Shanghai Noon, stunts and impossible escapes.", titles: [
        ["tt0120812","Rush Hour",1998,97,"A Hong Kong inspector lands in Los Angeles and gets paired with a detective who never stops talking."],
        ["tt0266915","Rush Hour 2",2001,90],
        ["tt0293564","Rush Hour 3",2007,90],
        ["tt0184894","Shanghai Noon",2000,110],
        ["tt0300471","Shanghai Knights",2003,115],
        ["tt0290095","The Tuxedo",2002,99],
        ["tt0113326","Rumble in the Bronx",1996,106],
        ["tt0117786","Mr. Nice Guy",1998,95],
        ["tt0127357","Who Am I?",1998,120],
        ["tt0111512","Drunken Master II",2000,102],
        ["tt0288045","The Medallion",2003,88],
        ["tt0327437","Around the World in 80 Days",2004,120],
        ["tt0116704","First Strike",1997,107],
        ["tt0271946","The Accidental Spy",2001,107],
        ["tt1273678","The Spy Next Door",2010,94],
        ["tt2238032","Skiptrace",2016,107],
        ["tt0089374","Police Story",1985,99],
        ["tt0095403","Police Story 2",1988,105],
        ["tt0104558","Police Story 3: Supercop",1996,95],
        ["tt0091431","Armour of God",1987,97],
        ["tt0099558","Operation Condor",1997,107],
        ["tt0087578","Wheels on Meals",1984,108],
        ["tt0103950","City Hunter",1993,99],
    ] },
    { key: "academy", label: "Police Academy", title: "Police Academy & friends",
      description: "Every intake of cadets, plus the officers who should have stayed home.", titles: [
        ["tt0087928","Police Academy",1984,97,"A new admissions policy sends an unlikely group of recruits through police training. Their instructors are in for a long week."],
        ["tt0089822","Police Academy 2: Their First Assignment",1985,87],
        ["tt0091777","Police Academy 3: Back in Training",1986,84],
        ["tt0093756","Police Academy 4: Citizens on Patrol",1987,88],
        ["tt0095882","Police Academy 5: Assignment: Miami Beach",1988,90],
        ["tt0098105","Police Academy 6: City Under Siege",1989,84],
        ["tt0110857","Police Academy: Mission to Moscow",1994,83],
        ["tt0095705","The Naked Gun: From the Files of Police Squad!",1988,86],
        ["tt0102510","The Naked Gun 2½: The Smell of Fear",1991,85],
        ["tt0110622","Naked Gun 33 1/3: The Final Insult",1994,83],
        ["tt0107659","Loaded Weapon 1",1993,84],
        ["tt0116130","Down Periscope",1996,92],
        ["tt0247745","Super Troopers",2002,100],
        ["tt1114740","Paul Blart: Mall Cop",2009,91],
        ["tt0086960","Beverly Hills Cop",1984,105],
    ] },
    { key: "pink", label: "Pink Panther", title: "Pink Panther & undercover disasters",
      description: "Inspectors, spies and other terrible disguises.", titles: [
        ["tt0383216","The Pink Panther",2006,93,"Inspector Clouseau has a stolen diamond to find and a trail of perfectly avoidable accidents behind him."],
        ["tt0838232","The Pink Panther 2",2009,92],
        ["tt0057413","The Pink Panther",1964,115],
        ["tt0058586","A Shot in the Dark",1965,102],
        ["tt0072081","The Return of the Pink Panther",1975,113],
        ["tt0075066","The Pink Panther Strikes Again",1976,103],
        ["tt0078163","Revenge of the Pink Panther",1978,99],
        ["tt0274166","Johnny English",2003,87],
        ["tt1634122","Johnny English Reborn",2011,101],
        ["tt6921996","Johnny English Strikes Again",2018,88],
        ["tt0425061","Get Smart",2008,110],
        ["tt0117723","Spy Hard",1996,81],
        ["tt0118655","Austin Powers: International Man of Mystery",1997,89],
        ["tt0145660","Austin Powers: The Spy Who Shagged Me",1999,95],
        ["tt0295178","Austin Powers in Goldmember",2002,94],
        ["tt0120483","The Man Who Knew Too Little",1997,94],
        ["tt0279493","Undercover Brother",2002,86],
        ["tt0464913","OSS 117: Cairo, Nest of Spies",2008,99],
        ["tt3079380","Spy",2015,120],
    ] },
    { key: "buddy", label: "Buddy cops", title: "Badges & bad decisions",
      description: "Partners who can barely agree on which car to take.", titles: [
        ["tt0112442","Bad Boys",1995,119,"Two Miami detectives trade lives to protect a witness. Keeping the story straight is half the job."],
        ["tt0172156","Bad Boys II",2003,146],
        ["tt0425112","Hot Fuzz",2007,121],
        ["tt0181316","Blue Streak",1999,93],
        ["tt0271668","National Security",2003,89],
        ["tt0119807","Nothing to Lose",1997,97],
        ["tt0381707","White Chicks",2004,109],
        ["tt0208003","Big Momma's House",2000,98],
        ["tt0421729","Big Momma's House 2",2006,99],
        ["tt1464174","Big Mommas: Like Father, Like Son",2011,107],
        ["tt1232829","21 Jump Street",2012,109],
        ["tt2294449","22 Jump Street",2014,112],
        ["tt1924435","Let's Be Cops",2014,104],
        ["tt1408253","Ride Along",2014,99],
        ["tt1489889","Central Intelligence",2016,107],
        ["tt2404463","The Heat",2013,117],
        ["tt1469304","Baywatch",2017,116],
        ["tt0152930","Taxi",1998,86],
        ["tt0183869","Taxi 2",2000,82],
        ["tt0295721","Taxi 3",2003,87],
        ["tt0804540","Taxi 4",2007,91],
        ["tt0281364","Wasabi",2002,94],
    ] },
    { key: "slapstick", label: "Slapstick", title: "Faces you can hear",
      description: "Jim Carrey, Rowan Atkinson and a lot of physical comedy.", titles: [
        ["tt0315327","Bruce Almighty",2003,101,"A TV reporter gets a chance to run the universe. His first priority is settling a few personal scores."],
        ["tt0109040","Ace Ventura: Pet Detective",1994,86],
        ["tt0112281","Ace Ventura: When Nature Calls",1995,90],
        ["tt0119528","Liar Liar",1997,86],
        ["tt0109686","Dumb and Dumber",1994,107],
        ["tt2096672","Dumb and Dumber To",2014,110],
        ["tt0115798","The Cable Guy",1996,96],
        ["tt0118689","Bean",1997,89],
        ["tt0453451","Mr. Bean's Holiday",2007,90],
        ["tt0250687","Rat Race",2001,112],
        ["tt0383010","The Three Stooges",2012,92],
        ["tt0302640","The Hot Chick",2002,104],
        ["tt0255798","The Animal",2001,83],
        ["tt0205000","Deuce Bigalow: Male Gigolo",1999,88],
        ["tt0430304","Little Man",2006,98],
        ["tt0116483","Happy Gilmore",1996,92],
        ["tt0490086","Big Stan",2008,109],
        ["tt0115697","Black Sheep",1996,86],
        ["tt0415306","Talladega Nights: The Ballad of Ricky Bobby",2006,108],
        ["tt0116705","Jingle All the Way",1996,89],
    ] },
    { key: "weekend", label: "Party movies", title: "Unsupervised weekends",
      description: "Road trips, reunions and house parties gone wrong.", titles: [
        ["tt0163651","American Pie",1999,95,"Four friends make a pact before graduation. The closer they get to prom, the less control they have over the plan."],
        ["tt0252866","American Pie 2",2001,111],
        ["tt0328828","American Wedding",2003,103],
        ["tt1605630","American Reunion",2012,113],
        ["tt0356150","EuroTrip",2004,92],
        ["tt0215129","Road Trip",2000,93],
        ["tt0283111","Van Wilder",2002,92],
        ["tt1723121","We're the Millers",2013,110],
        ["tt1951261","The Hangover Part III",2013,100],
        ["tt1488555","The Change-Up",2011,112],
        ["tt0437863","The Benchwarmers",2006,85],
        ["tt0489282","Strange Wilderness",2008,85],
        ["tt0456554","Grandma's Boy",2006,95],
        ["tt0131857","BASEketball",1998,103],
        ["tt0258038","Pootie Tang",2001,81],
        ["tt0196229","Zoolander",2001,89],
        ["tt0212338","Meet the Parents",2000,108],
        ["tt0290002","Meet the Fockers",2004,115],
        ["tt0970866","Little Fockers",2010,98],
    ] },
    { key: "horror", label: "Horror comedy", title: "Is it supposed to be scary?",
      description: "Horror comedies and unlikely survivors.", titles: [
        ["tt1156398","Zombieland",2009,88,"A cautious survivor and a stranger who loves road trips team up in a country overrun by zombies."],
        ["tt1465522","Tucker and Dale vs Evil",2010,89],
        ["tt1278340","Dead Snow",2009,88],
        ["tt0365748","Shaun of the Dead",2004,99],
        ["tt0251075","Evolution",2001,102],
        ["tt0094721","Beetlejuice",1988,92],
        ["tt0099700","Gremlins 2: The New Batch",1990,106],
        ["tt0101272","The Addams Family",1991,100],
        ["tt0106220","Addams Family Values",1993,94],
        ["tt0106308","Army of Darkness",1993,89],
        ["tt0207957","Alvin and the Chipmunks Meet Frankenstein",1999,78],
        ["tt0104070","Death Becomes Her",1992,104],
        ["tt3416742","What We Do in the Shadows",2015,86],
    ] },
  ];
  const films = new Map();
  for (const group of groups) {
    group.titles = group.titles.map(([imdbId,title,year,runtimeMinutes,description])=>{
      const item = {id:'imdb-'+imdbId, imdbId, title, year, type:'movie', shelf:'comedy',
        poster:'https://images.metahub.space/poster/small/'+imdbId+'/img',
        source:'https://v3-cinemeta.strem.io/meta/movie/'+imdbId+'.json',
        runtimeMinutes, description, genres:['Comedy']};
      films.set(imdbId,item);
      return item;
    });
  }
  function program({ stock, resolve, state, cycle }) {
    const seen = new Set();
    const rows = [];
    const add = (key,label,title,description,titles) => {
      const items = [];
      for (const f of titles) {
        const film = resolve(f);
        if (!film || seen.has(film.id)) continue;
        seen.add(film.id);
        items.push(film);
      }
      if (items.length) rows.push({id:'comedy-'+key,label,title,description,films:items});
    };
    for (const g of groups) add(g.key,g.label,g.title,g.description,g.titles);
    const extra = stock.filter(m=>m.shelf==='comedy' && m.year>=1995 && !films.has(m.imdbId));
    add('90s','1995–99','Late ’90s rentals','The movies you used to take home on a Friday night.',extra.filter(m=>m.year<2000));
    add('00s','2000–09','The 2000s','From awkward first dates to office disasters.',extra.filter(m=>m.year>=2000 && m.year<2010));
    add('10s','2010s','Into the 2010s','More faces from the next decade.',extra.filter(m=>m.year>=2010));
    const anchors = rows.slice(0,groups.length).map(row =>
      row.films.find(f=>state[f.id]?.rating!=='disliked') || row.films[0]);
    const pool = [0,1,2,3].map(i=>anchors[(i + cycle*4)%anchors.length]);
    return {rows, pool, discoveryCount:seen.size};
  }
  const api = {program, movies:[...films.values()]};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GosterComedy = api;
})(typeof window !== 'undefined' ? window : {});
