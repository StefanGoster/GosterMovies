/* The survival guide. Everything here is text in the page, so it opens with no
   network at all. Figures were checked on 19 December 2026 against the pages
   in SOURCES. The kit ticks and the contact card stay in this browser. */
(() => {
  'use strict';
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  };
  const keep = (key, value) => {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* Private browsing: kept until the page closes. */ }
    return null;
  };

  const FIRST = [
    ['Are you safe here?', 'Fire, flooding, gas smell or a damaged building: get out first, then think about the rest.'],
    ['Find out what is going on', 'Battery, crank or car radio, AM and FM. Two official sources beat ten posts.'],
    ['Send one text', 'Safe, where you are, where you are going. Texts get through when calls do not.'],
    ['Save water and power', 'Fill clean containers while the taps run. Phone on low power, screen dim.'],
  ];

  const TOPICS = [
    ['network', 'Phones and internet are down', 'Text, do not call', [
      'Send short texts instead of calling. A text needs far less of the network and can wait in line, then send itself when there is room.',
      'Emergency numbers may still connect on another carrier when yours has no signal. Try 911, and try again.',
      'Try Wi-Fi calling if any internet works, and a landline if you can find one.',
      'Choose one person out of town that everyone reports to. A far-away call can get through when local ones fail.',
      'Agree on three meeting places now: at home, in the neighbourhood, and outside town. Write them down.',
      'Keep maps, numbers and tickets on paper or saved on the phone. Download the map of your area before you need it.',
      'Turn on airplane mode between checks. Searching for a signal drains the battery quickly.',
      'Card machines may stop with the network. Keep some small bills at home.',
    ]],
    ['radio', 'Getting real news', 'Radio still works', [
      'A battery or hand-crank radio with AM and FM is the one thing that keeps working. A car radio counts, with the car outside, never in a closed garage.',
      'In the United States, a NOAA Weather Radio with tone alert gives warnings day and night.',
      'In Canada, Weatheradio was shut down in March 2026. Use local AM and FM stations, and Alert Ready messages on phones and television.',
      'FRS walkie-talkies need no licence in the United States and reach about half a mile to two miles in real terrain. Agree on a channel and a time, such as the top of every hour.',
      'Check a rumour before you act on it or repeat it. Who says so, when, and does an official source say the same?',
    ]],
    ['water', 'Water', '1 gallon, 4 litres a day each', [
      'Store at least one gallon, about 4 litres, for each person for each day. Half is for drinking, the rest for food and washing. Very hot weather can double it.',
      'Boiling is the surest way to make water safe from germs. Let cloudy water settle, pour it through a clean cloth, then bring it to a rolling boil for 1 minute. Above 6,500 feet, about 2,000 metres, boil for 3 minutes.',
      'No way to boil: use plain, unscented household bleach of 5 to 9 percent, as in the table. Stir and wait at least 30 minutes.',
      'Neither boiling nor bleach removes fuel, chemicals or radioactive material. If the water smells of fuel or has been near a spill, do not use it.',
    ], [['Clear water', 'Plain bleach, 5 to 9%'], ['1 litre or quart', '2 drops'], ['1 gallon, about 4 litres', '8 drops'], ['Cloudy water', 'Double the drops']]],
    ['food', 'Food without power', 'Fridge: 4 hours', [
      'Keep the doors shut. A closed fridge stays safe for about 4 hours. A full freezer holds about 48 hours, a half-full one about 24.',
      'After 4 hours without power, throw out meat, fish, milk, eggs, soft cheese and leftovers from the fridge, unless they went into a cooler with ice in time.',
      'Frozen food that still has ice crystals, or is at 40 °F (4 °C) or below, can be refrozen or cooked.',
      'Never taste food to find out. When in doubt, throw it out.',
      'Eat from the fridge first, then the freezer, then the cupboard. Keep a hand can opener.',
    ]],
    ['warm', 'Staying warm', 'One room, dry layers', [
      'Pick one small room, hang blankets over doors and windows, and bring everyone in.',
      'Dry beats thick. Change out of wet clothes at once, then add loose layers, a hat and dry socks.',
      'Signs of hypothermia: shivering, confusion, fumbling hands, slurred speech, drowsiness. Below 95 °F (35 °C) is an emergency. It can happen well above freezing to someone who is wet.',
      'Warm the middle of the body first: chest, neck, head. Dry blankets, skin to skin, and a warm drink only if the person is fully awake. No alcohol.',
      'Get medical help if they are confused, very sleepy or have stopped shivering.',
    ]],
    ['air', 'Generators, stoves and candles', '20 feet from the house', [
      'Run a generator outside only, at least 20 feet (6 metres) from doors, windows and vents, with the exhaust pointing away. Open windows are not enough.',
      'Never use a grill, camp stove or charcoal indoors, or in a garage, tent or porch. Carbon monoxide has no smell.',
      'Headache, dizziness, weakness, upset stomach or confusion in more than one person: everyone outside now, then call for help.',
      'Have a carbon monoxide alarm that runs on batteries. Test it today.',
      'Use flashlights rather than candles. If a candle is all there is, never leave it alone or sleep with it lit.',
      'Never wire a generator into the house yourself. Plug things straight into it with an outdoor cord.',
    ]],
    ['aid', 'First aid', 'Press hard, keep pressing', [
      'Heavy bleeding: press hard with a clean cloth and do not let up to look. Add more cloth on top if it soaks through.',
      'Life-threatening bleeding from an arm or leg that pressure cannot stop: use a real tourniquet if you have one and know how. Put it above the wound, not on a joint, and note the time. A belt or scarf does not work well.',
      'Burns: cool running water for at least 10 minutes, then cover loosely with something clean. No ice, no butter.',
      'No breathing, or only gasping: start chest compressions, hard and fast in the middle of the chest, and send someone for help.',
      'Keep a week of any daily medicine, and a written list with the doses.',
    ]],
    ['go', 'Leaving or staying', 'Turn around, don’t drown', [
      'If officials tell you to leave, leave early. If not, home is often safest: you have water, warmth and neighbours there.',
      'Never drive or walk through moving water. Six inches can knock an adult over, 12 inches can carry off a small car and two feet most vehicles. You cannot judge the depth by looking.',
      'Keep the tank at least half full. Gas pumps need electricity.',
      'Take the bag, medicine, documents, chargers, water and warm clothes. Tell your out-of-town contact the route.',
      'Stay away from fallen power lines and anything touching them.',
      'Check on the neighbour who lives alone. People who know each other come through better.',
    ]],
  ];

  const KIT = [
    ['water', (n) => 'Water, ' + n * 12 + ' litres (' + n * 3 + ' gallons) for 3 days'],
    ['food', (n) => 'Food that keeps, ' + n * 9 + ' meals for 3 days'],
    ['opener', () => 'Hand can opener'],
    ['radio', () => 'Battery or crank radio, AM and FM'],
    ['light', (n) => 'Flashlight and spare batteries' + (n > 2 ? ', one for every two people' : '')],
    ['bank', () => 'Charged power bank and cables'],
    ['aid', () => 'First aid kit'],
    ['medicine', () => 'A week of daily medicine, spare glasses'],
    ['papers', () => 'Copies of documents in a waterproof bag'],
    ['cash', () => 'Cash in small bills'],
    ['map', () => 'Paper map of the area'],
    ['warm', (n) => n + (n === 1 ? ' warm blanket or sleeping bag' : ' warm blankets or sleeping bags')],
    ['clothes', () => 'Dry clothes, rain jacket, sturdy shoes'],
    ['clean', () => 'Soap, wipes, toilet paper, bin bags'],
    ['tools', () => 'Whistle, duct tape, multi-tool, matches'],
    ['alarm', () => 'Carbon monoxide and smoke alarms, tested'],
    ['bleach', () => 'Plain unscented bleach and a dropper'],
    ['pets', () => 'Food and water for pets and babies'],
    ['fun', () => 'Cards, a book, and films saved offline'],
  ];

  const SOURCES = [
    ['Ready.gov, build a kit', 'https://www.ready.gov/kit'],
    ['CDC, make water safe', 'https://www.cdc.gov/water-emergency/media/pdfs/make-water-safe-during-emergency-p.pdf'],
    ['CDC, carbon monoxide', 'https://www.cdc.gov/natural-disasters/psa-toolkit/avoiding-carbon-monoxide-poisoning.html'],
    ['CDC, hypothermia', 'https://www.cdc.gov/winter-weather/prevention/index.html'],
    ['FoodSafety.gov, power outages', 'https://www.foodsafety.gov/blog/three-ways-keep-food-safe-when-you-lose-power'],
    ['National Weather Service, floods', 'https://www.weather.gov/safety/flood-during'],
    ['Canada, emergency kits', 'https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/emergency-kits.html'],
    ['American Red Cross, bleeding', 'https://www.redcross.org/take-a-class/resources/learn-first-aid/bleeding-life-threatening-external'],
  ];

  function kit() {
    const box = el('aside', 'guide-kit');
    box.setAttribute('aria-label', 'Emergency kit checklist');
    const ticks = new Set(Array.isArray(keep('gm-kit')) ? keep('gm-kit') : []);
    let people = Math.min(12, Math.max(1, Number(keep('gm-kit-people')) || 2));
    const title = el('h2', '', 'The 72-hour kit'), count = el('p');
    count.setAttribute('role', 'status');
    const lines = [];
    const tell = () => {
      count.textContent = ticks.size === KIT.length ? 'Everything is packed. Look again in six months.' : ticks.size + ' of ' + KIT.length + ' packed';
      for (const [text, name] of lines) text.textContent = KIT.find((item) => item[0] === name)[1](people);
      number.textContent = String(people);
    };
    const crowd = el('div', 'kit-people'), number = el('b');
    const label = el('label', 'kit-people'), steps = el('span');
    const step = (text, change, name) => {
      const control = el('button', '', text);
      control.setAttribute('aria-label', name);
      control.onclick = () => { people = Math.min(12, Math.max(1, people + change)); keep('gm-kit-people', people); tell(); };
      return control;
    };
    steps.append(step('−', -1, 'Fewer people'), number, step('+', 1, 'More people'));
    label.append(document.createTextNode('People'), steps);
    crowd.append(label);
    box.append(title, count, crowd);
    for (const [name] of KIT) {
      const row = el('label'), tick = el('input'), text = el('span');
      tick.type = 'checkbox';
      tick.checked = ticks.has(name);
      tick.onchange = () => { if (tick.checked) ticks.add(name); else ticks.delete(name); keep('gm-kit', [...ticks]); tell(); };
      lines.push([text, name]);
      row.append(tick, text);
      box.append(row);
    }
    tell();
    return box;
  }

  function mount(holder, topic) {
    const guide = el('div', 'guide'), first = el('ol', 'guide-first');
    for (const [title, text] of FIRST) {
      const step = el('li');
      step.append(el('strong', '', title), el('span', '', text));
      first.append(step);
    }
    const main = el('div'), topics = el('div', 'guide-topics');
    for (const [name, title, short, lines, table] of TOPICS) {
      const part = el('details', 'guide-topic'), head = el('summary', '', title), list = el('ul');
      part.dataset.topic = name;
      part.open = name === (topic || 'network');
      head.append(el('span', '', short));
      for (const line of lines) list.append(el('li', '', line));
      part.append(head, list);
      if (table) {
        const grid = el('table');
        table.forEach((cells, i) => {
          const row = el('tr');
          for (const cell of cells) row.append(el(i ? 'td' : 'th', '', cell));
          grid.append(row);
        });
        part.append(grid);
      }
      topics.append(part);
    }
    const card = el('section', 'guide-card'), notes = el('textarea');
    notes.id = 'guideContacts';
    notes.maxLength = 4000;
    notes.value = keep('gm-contacts') || '';
    notes.placeholder = 'Out-of-town contact and number\nMeeting place at home, nearby, outside town\nDoctor, medicines and doses\nNeighbours to check on';
    notes.oninput = () => keep('gm-contacts', notes.value);
    const caption = el('h2', '', 'People and places');
    caption.id = 'guideContactsTitle';
    notes.setAttribute('aria-labelledby', caption.id);
    const print = el('button', 'button secondary', 'Print the guide and this card');
    print.style.marginTop = '.9rem';
    print.onclick = () => window.print();
    card.append(caption, el('p', 'offline-note', 'Saved in this browser only. A printed copy on the fridge also works when the battery is flat.'), notes, print);
    const sources = el('p', 'guide-sources', 'Checked on 19 December 2026. Local officials come first, and this does not replace medical help. Sources: ');
    SOURCES.forEach(([text, url], i) => {
      const link = el('a', '', text);
      link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      sources.append(i ? ', ' : '', link);
    });
    sources.append('.');
    main.append(topics, card, sources);
    guide.append(first, main, kit());
    holder.replaceChildren(guide);
    if (topic) topics.querySelector('[data-topic="' + topic + '"]')?.scrollIntoView({ block: 'start' });
  }
  // Paper cannot unfold, so every topic opens before printing.
  addEventListener('beforeprint', () => { for (const part of document.querySelectorAll('.guide-topic')) part.open = true; });
  window.GosterSurvival = Object.freeze({ mount, TOPICS, KIT });
})();
