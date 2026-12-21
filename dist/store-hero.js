/* The night shift at GOSTBUSTERS: a figure that breathes, looks at whoever
   comes by, talks with its hands and knows the shelves. The lines, the choices
   and the film picks are plain data, so they run without any graphics. */
(function (root, factory) {
  var made = factory();
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.GosterStoreHero = made;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const NAME = 'GOST';

  // --- What he says ---------------------------------------------------------
  // The title is a separate recording so the same reading fits a changing shelf.
  const MOODS = {
    action: ['Something loud', ['For this one I move the tea off the speaker. Once was enough.', 'Good for a bad day at the office. Leave the office in the car.', 'When you remember your popcorn, it will be cold.']],
    horror: ['Scare me', ['I watched this alone. For the walk home I took a taxi. I live upstairs.', 'The second time, I knew exactly when to close my eyes. Still missed.', 'Leave a little light on in the kitchen. For the kitchen.']],
    comedy: ['I need a laugh', ['My mother says it’s vulgar. She has seen it eleven times.', 'Bring the friend who laughs before the joke. He is right this time.', 'I know all the lines. They still get me in the middle of a sip.']],
    scifi: ['Get me off this planet', ['Big ideas. By the end you’ll have a small argument in the car.', 'Watch it twice. Once for the world, once for what it costs to live there.', 'On a little television this is a very big trip.']],
    suspense: ['Keep me guessing', ['Put the case face down. Whoever wrote the back should be in court.', 'Somewhere in the middle you’ll feel very clever. Enjoy that minute.', 'Watch the hands. A face can rehearse. Hands, usually no.']],
    crime: ['Bad decisions', ['I keep this one beside the till. A reminder to count the money myself.', 'You see how a reasonable man can ruin his life before lunch.', 'Watch who sits down first. Somebody’s already lost the room.']],
    drama: ['Something that stays with me', ['Leave the credits running. It gives you time to arrange your face.', 'I rang my brother after this. We discussed the price of petrol for an hour.', 'For this one you need a quiet house and the whole evening.']],
    family: ['Something for everybody', ['The little ones explain it as you go. Let them. They see more.', 'You say it’s for the children. I write it on the receipt, we both go home happy.', 'I took this home for my nephew. He went to bed. I finished it twice.']],
  };
  const PITCHES = {
    ...Object.fromEntries(Object.entries(MOODS).map(([key, [, lines]]) => [key, lines])),
    new: ['On the back wall. I put it at eye level so you can find it before my boss does.', 'The sticker’s still wet. I have a good feeling about this one.', 'Just in. First person to bring it back owes me a review.'],
    staff: ['This stays on my shelf. If you hate it, come in tomorrow. I’ll defend it.', 'My pick. You can tell by the coffee ring on the box.', 'I give you this one with some anxiety. It means a lot to me.'],
  };
  // What he noticed on his own last viewing, rather than the blurb on the case.
  const TAKES = {
    'The Matrix': 'All those machines and they still need a telephone booth. Beautiful.',
    'Heat': 'Two men have coffee. You can hear the whole city holding its breath.',
    'Jurassic Park': 'You spend millions on dinosaurs. The glass of water does the acting.',
    'The Big Lebowski': 'Watch the man try to get his rug back. This is how I feel about my deposit.',
    'Fight Club': 'He orders a whole life from a catalogue. I did this once. The chair broke.',
    'Pulp Fiction': 'The dancing, everyone remembers. Me, I worry about the milkshake bill.',
    'Terminator 2: Judgment Day': 'A boy teaches a machine how to be a father. I pretend I came for the truck.',
    'The Fast and the Furious': 'Look at that table at dinner. Now you understand why they drive so fast to get home.',
    'Groundhog Day': 'He gets eternity, and eventually learns piano. I’ve had six winters. Two chords.',
    'The Blair Witch Project': 'For a week after this I was very polite to the trees.',
    'The Lord of the Rings: The Fellowship of the Ring': 'You think the ring is heavy? Watch the friend who carries the cooking pots.',
    'Friday': 'Two men on a porch. By the end you know the whole street.',
    'Drive': 'Listen to the engine when he goes quiet. They split the dialogue fifty fifty.',
    'Home Alone': 'Everyone remembers the traps. I remember the old man in the church.',
    'Shrek': 'He wants a quiet house until he gets one. I understand this fellow.',
    'Memento': 'He takes pictures to remember his life. Watch what he chooses to leave out.',
    'Office Space': 'The printer scene is a documentary. I know the printer.',
    'The Ring': 'A videotape with a seven day deadline. Very difficult film for my profession.',
    'The Descent': 'Before anything happens, there’s a narrow tunnel. Already I’ve seen enough.',
    'Scream': 'You answer one phone call and suddenly there’s an exam on cinema.',
    'Tremors': 'Two handymen against a whole desert. I trust them more than most governments.',
    '28 Days Later': 'London, empty in the morning. He could cross anywhere and still looks both ways.',
    'The Town': 'A bank job is the simple part. Try keeping a secret in your own neighbourhood.',
    'Unstoppable': 'A runaway train, two working men. Finally a thriller about overtime.',
    'Buried': 'One man in a box with a phone. Mine dies at thirty percent. Unbearable.',
    'Red Eye': 'Somebody friendly sits beside you on a flight. This is why I ask for the aisle.',
    'The Score': 'A thief wants to retire and run a jazz club. I think he likes financial danger.',
    'GoodFellas': 'One walk through a kitchen and you understand why the kid wants in.',
    'Reservoir Dogs': 'The job takes place off screen. All the trouble is in the meeting afterwards.',
    'Snatch': 'Watch the little dog. Half the cast could learn discretion from him.',
    'Jackie Brown': 'Watch her face at the airport. She calculates faster than my till.',
    'Training Day': 'First day on the job. By lunch I would be back filling out applications.',
    'Speed': 'One bus has to stay on schedule and the whole city loses its mind.',
    'Casino Royale': 'Watch the way he sits at the card table. His suit is doing a lot of work.',
    'Inception': 'A dream inside a dream. Even there, the poor man has meetings.',
    'The Iron Giant': 'I told my nephew it was dust in my eye. He handed me his sleeve.',
    'Ratatouille': 'A man takes one bite and goes back to his mother’s kitchen. For me, it’s cabbage rolls.',
    'Finding Nemo': 'A father crosses an ocean. My father drove four hours to bring me dry socks. Same man.',
    'Spirited Away': 'The train across the water. Nobody talks. I rewind just for that.',
    'Toy Story': 'Nobody tells you how hard it is to be the old favourite.',
    'Good Will Hunting': 'Two men on a park bench. One finally stops trying to win the conversation.',
    'Lost in Translation': 'A hotel full of people, and one person who understands. I know that feeling.',
    'The Shawshank Redemption': 'He puts on a record so everybody can hear. That’s the part I take home.',
    'Clerks': 'A customer once brought this back and asked if I was all right.',
    'Shaun of the Dead': 'The world ends and he still wants his usual table. A regular is a regular.',
  };
  const SOLD_OUT = { text: 'Empty shelf. Even the box is out on loan.', pose: 'shrug', ask: [['Try another mood', 'mood'], ['Tell me a story', 'stories'], ['Maybe next time', 'bye']] };
  const NODES = {
    hello: {
      say: [['Welcome to GOSTBUSTERS. Coat on the hook. What kind of night have you had?', 'open'], ['Ah, you’re back. I kept the kettle on.', 'nod'], ['Good. A second opinion. What are we watching?', 'shrug']],
      ask: [['Pick me something good', 'mood'], ['What just came in?', 'fresh'], ['Got a story for me?', 'stories'], ['How’s your night?', 'night']],
    },
    again: {
      say: [['Nu, what else?', 'nod'], ['Still raining. We have time.', 'open'], ['I’m here till two. Ask me things.', 'shrug']],
      ask: [['What’s your favourite?', 'pick'], ['Got a story for me?', 'stories'], ['Tell me about this place', 'place'], ['I’m good. Thanks', 'bye']],
    },
    mood: { say: [['Tell me what you need from the film.', 'think'], ['All right. Let’s try another shelf.', 'open']], moods: true },
    night: {
      say: [['A man returned an empty case. I’m sewing up my cuff. Which emergency do we handle first?', 'shrug']],
      ask: [['Who returns an empty case?', 'empty'], ['Who taught you to sew?', 'thread'], ['Anything on the news?', 'tv'], ['What’s out there?', 'lot']],
    },
    empty: { say: [['Same guy. Last week I put a note in it. He rented the note.', 'shrug']], ask: [['Got any candy?', 'candy'], ['Do you like this job?', 'youjob'], ['Back to the movies', 'mood'], ['What’s out there?', 'lot']] },
    candy: { say: [['Junior Mints. Put them in the freezer for ten minutes. This is the entire secret of my success.', 'point'], ['My dentist rents here. He calls this rack his pension.', 'nod']], next: 'again' },
    lot: { say: [['Pizza across the car park. I know the cook. Ask for the part he was saving for me.', 'point'], ['The mountain’s behind those clouds. Twice a year I have a very good view.', 'think'], ['Somebody parked a red Porsche outside. Very practical. Two seats, three hundred tapes.', 'open']], next: 'again' },
    tv: { say: [['Local news. He’s been pointing at the same cloud for twenty minutes. Shall we listen?', 'point']], ask: [['Turn it up', 'news'], ['Pick me something good', 'mood'], ['I’m good. Thanks', 'bye']] },
    place: {
      say: [['Same carpet since ninety-one. Eight aisles. And somewhere under the till, my first paycheque.', 'point'], ['People come in for one film and leave with three. That’s the whole business.', 'open']],
      ask: [['Where’s horror?', 'where'], ['Is Galaga any good?', 'arcade'], ['What’s on your hoodie?', 'hoodie'], ['Let’s talk about you', 'you']],
    },
    where: { say: [['Right side, all the way over. Suspense faces it, so you can warm up first.', 'point']], next: 'again' },
    arcade: { say: [['A kid beat my score on Tuesday. I gave him a free rental. He has school tomorrow. I have all night.', 'nod']], next: 'again' },
    hoodie: { say: [['GOSTLUM. See the red thread? Reminds me of the coat I wore when I left Kazan.', 'chest']], ask: [['Tell me about the coat', 'thread'], ['Where can I buy one?', 'sell'], ['What else?', 'again']] },
    // Listen to the story instead of asking for the shop. Either a thoughtful
    // reply or remembering the detail later earns the card.
    thread: {
      say: [['My mother. She sewed a little red cross inside my coat. Nineteen years old and I still needed a label, I said.', 'chest']],
      ask: [['What did she say?', 'train'], ['Was it for the laundry?', 'laundry'], ['Can I buy the hoodie?', 'sell']],
    },
    laundry: { say: [['The laundry? We had one washing machine and my father was afraid of it.', 'shrug']], ask: [['Then why the cross?', 'train'], ['Let’s talk films', 'mood']] },
    train: { say: [['She said, on the night train you can put a finger on that stitch. Then I’ll know where to find you.', 'think']], ask: [['Did it work?', 'platform'], ['You still have the coat?', 'coat'], ['Do you miss home?', 'youmiss']] },
    coat: { say: [['The coat went to my nephew. The piece with the cross is in my wallet. Don’t tell him.', 'chest']], ask: [['Did it work on the train?', 'platform'], ['How’s your mother?', 'call'], ['Another story', 'stories']] },
    platform: { say: [['All the way to Moscow, I held that thread. In the morning my finger was red. I was a very brave man.', 'chest']], ask: [['Tell her the stitch held', 'held'], ['You should call her', 'call'], ['I’d have held it too', 'company']] },
    call: { say: [['We talk on Sundays. First she asks if I’ve eaten. Then she asks what the people here are watching.', 'nod']], ask: [['What does she watch?', 'mamapick'], ['Tell her the stitch held', 'held'], ['What do you watch?', 'pick']] },
    mamapick: { say: [['Car chases. She shouts the directions at the driver. She’s usually right.', 'open']], ask: [['Give me one for her', 'mood:action'], ['Tell her about the stitch', 'held'], ['What else?', 'again']] },
    held: { say: [['I’ll tell her. You listened. Here, I have something tucked in the sleeve for you.', 'chest']], ask: [['Let me see', 'card'], ['Save it for next time', 'again']] },
    company: { say: [['Da. You and I would have shared the tea. I think you should have this.', 'nod']], tone: 'warm', ask: [['What is it?', 'card'], ['Maybe later', 'again']] },
    sell: { say: [['You see a man pouring out his heart and ask what size he wears. Medium. Now, where was I?', 'shrug']], ask: [['The red thread', 'thread'], ['Sorry. Let’s talk movies', 'mood']] },
    card: { say: [['GOSTLUM. Scan the card or tap it. And if you see that red thread, you know the story.', 'chest']], ask: [['Pick a film for me', 'mood'], ['Thanks, Gost', 'bye']] },
    // Stories. TALES lists the ways in, and `topics` offers three he has not told yet.
    stories: { say: [['Sit. Well, stand. Which one?', 'open'], ['I have a hundred. You pick, I talk.', 'nod'], ['Nu, the night is long. Choose.', 'shrug']], topics: true },
    tape: { say: [['There’s a tape in the drop box some mornings. No label. Nobody rents it. Nobody returns it.', 'think']], ask: [['Did you watch it?', 'tapeplay'], ['Throw it out!', 'tapeout'], ['Another story', 'stories']] },
    tapeplay: { say: [['Four minutes of this store. Empty. Filmed from right where you’re standing.', 'point']], ask: [['Who filmed it?', 'tapewho'], ['How does it end?', 'tapeend'], ['I’m leaving', 'bye']] },
    tapewho: { say: [['That’s the thing. There was a camera up there once. Nobody ever plugged it in.', 'think']], next: 'stories' },
    tapeend: { say: [['The door chimes. Somebody says good evening. It’s my voice. I was off that night.', 'chest']], next: 'stories' },
    tapeout: { say: [['I did. Twice. It’s very punctual.', 'shrug']], ask: [['So what’s on it?', 'tapeplay'], ['Another story', 'stories'], ['I’m leaving', 'bye']] },
    fee: { say: [['Biggest late fee I ever saw? Four hundred and twelve dollars! One movie! Nine years!', 'open']], ask: [['What was the movie?', 'feefilm'], ['Did they pay?', 'feepaid'], ['Another story', 'stories']] },
    feefilm: { say: [['A workout tape. Still in the plastic.', 'nod']], ask: [['Did they pay?', 'feepaid'], ['Another story', 'stories']] },
    feepaid: { say: [['Every cent. In quarters. Then he rented it again!', 'open']], next: 'stories' },
    copy: { say: [['Two people reach for the last copy of the same film. Aisle two, right there. Neither one lets go.', 'point']], ask: [['Who got it?', 'copywho'], ['Let me guess. They got married', 'copywed'], ['Another story', 'stories']] },
    copywho: { say: [['Both! I made them rent it together. Best thing I ever did on a Tuesday!', 'open']], ask: [['And then?', 'copywed'], ['Another story', 'stories']] },
    copywed: { say: [['In June. I was invited. They still owe me for the tape.', 'shrug']], next: 'stories' },
    storm: { say: [['Winter storm. The whole plaza goes dark. Eleven people in here, and nobody can leave.', 'think']], ask: [['What did you do?', 'stormtold'], ['Were you scared?', 'stormfear'], ['Another story', 'stories']] },
    stormtold: { say: [['I told them a movie! The whole thing, by flashlight! I did all the voices!', 'open']], ask: [['Which movie?', 'stormfilm'], ['Another story', 'stories']] },
    stormfilm: { say: [['The one with the shark. I was very good as the shark!', 'chest']], next: 'stories' },
    stormfear: { say: [['Of the dark, no. Of eleven people with popcorn and no movie, yes.', 'nod']], ask: [['So what did you do?', 'stormtold'], ['Another story', 'stories']] },
    rules: { say: [['Night shift has three rules. One. Never rent the last copy to a man in a hurry.', 'point']], ask: [['And two?', 'rulestwo'], ['Another story', 'stories']] },
    rulestwo: { say: [['Two. If the phone rings after one in the morning, let it ring.', 'think']], ask: [['Why?', 'ruleswhy'], ['What’s three?', 'rulesthree']] },
    ruleswhy: { say: [['It’s always somebody asking if we’re open. We always are. Then they come.', 'shrug']], ask: [['What’s three?', 'rulesthree'], ['Another story', 'stories']] },
    rulesthree: { say: [['Three. Never recommend your real favourite. If they hate it, you can’t be friends.', 'chest']], next: 'stories' },
    regular: { say: [['Old lady. Every Friday, nine o’clock. Rents the bloodiest thing on that wall.', 'point']], ask: [['What does she say about them?', 'regularsays'], ['Does she get scared?', 'regularfear'], ['Another story', 'stories']] },
    regularsays: { say: [['She brings it back on Saturday and says, too much talking!', 'open']], next: 'stories' },
    regularfear: { say: [['I asked her once. She said, darling, I was a school teacher for forty years.', 'nod']], next: 'stories' },
    // Opens after three stories, and stays open on this device.
    back: { say: [['You’ve heard enough to be staff. So. What’s behind that door in the back?', 'think']], ask: [['Tell me', 'backroom'], ['I don’t want to know', 'backno']] },
    backroom: { say: [['Movies that never got finished. All of them. Somebody has to keep them warm.', 'chest']], ask: [['Can I see one?', 'backsee'], ['That’s sad', 'backsad']] },
    backsee: { say: [['When yours is done, bring it here. I’ll make room on the shelf. Front row!', 'open']], next: 'again' },
    backsad: { say: [['No, no. Sad is a movie nobody started. These just need one more night.', 'nod']], next: 'again' },
    backno: { say: [['Smart. Most people say that. Then they ask again on the way out.', 'shrug']], next: 'again' },
    you: { say: [['You want my biography? Good. The film rights are still available.', 'open']], ask: [['Do you like this job?', 'youjob'], ['Do you ever sleep?', 'yousleep'], ['If you won the lottery?', 'youluck'], ['Where are you from?', 'youhome']] },
    youjob: { say: [['A man comes in after the worst day of his life. I get to choose how the day ends. Good job.', 'chest']], ask: [['What would you give him?', 'badnight'], ['And on a good day?', 'goodnight'], ['Where are you from?', 'youhome'], ['Tell me about the store', 'place']] },
    badnight: { say: [['First, I let him talk. Then we decide. Do you want to forget for two hours, or feel a little less alone?', 'think']], ask: [['Let me forget', 'mood:comedy'], ['Less alone', 'mood:drama'], ['Actually, I want company', 'teatime']] },
    goodnight: { say: [['On a good day? You’re dangerous. You might finally be ready for subtitles.', 'shrug']], ask: [['Surprise me', 'pick'], ['What do you watch?', 'youhome'], ['I’ll take a risk', 'mood:suspense']] },
    teatime: { say: [['Stay a while, then. The kettle clicks twice. The first time it’s lying.', 'nod']], tone: 'warm', ask: [['How did you get this job?', 'firstday'], ['Tell me something funny', 'stories'], ['Thanks for the tea', 'bye']] },
    firstday: { say: [['My English was very poor. I knew three words from the movies. Freeze. Run. Duck.', 'shrug']], ask: [['And they hired you?', 'interview'], ['Where did you learn English?', 'youtape'], ['More tea?', 'teatime']] },
    interview: { say: [['A shelf fell during the interview. I saved the manager’s life with one third of my vocabulary.', 'nod']], ask: [['Duck?', 'duck'], ['Show me an action film', 'mood:action'], ['What else?', 'again']] },
    duck: { say: [['Exactly. You start Monday.', 'open']], next: 'again' },
    yousleep: { say: [['During the studio logos. The one with the long staircase, I get a proper rest.', 'shrug']], next: 'you' },
    youluck: { say: [['I buy this place. I change nothing. I fix the light in aisle one.', 'nod']], next: 'you' },
    youhome: { say: [['Kazan, in Russia. One video player for the whole building. The caretaker ran a cinema in his kitchen.', 'chest']], ask: [['What was on?', 'youtape'], ['Do you miss it?', 'youmiss'], ['How did you get here?', 'thread'], ['How’d you get this job?', 'firstday']] },
    youtape: { say: [['One man dubbed the whole film. The hero, the girl, the dog. Same tired voice. I loved that man.', 'open']], ask: [['Did you copy him?', 'voices'], ['Do you miss it?', 'youmiss'], ['What else?', 'again']] },
    voices: { say: [['Once, at school. I dubbed the headmaster while he was speaking. A short career.', 'shrug']], next: 'again' },
    youmiss: { say: [['The chairs scraping on the kitchen floor. That meant somebody came in late and we made room.', 'think']], ask: [['I’ll pull up a chair', 'teatime'], ['What’s on your hoodie?', 'hoodie'], ['Find me a film', 'mood']] },
    bye: { say: [['Be kind. Rewind.', 'wave'], ['Drive slowly. The road is wet and I like you in one piece.', 'wave'], ['Bring it back by Friday. Saturday if it’s good.', 'wave']], tone: 'warm', close: true },
  };
  // The first line of each story and what it is called in the list.
  const TALES = [['The tape nobody rented', 'tape'], ['Your biggest late fee', 'fee'], ['The last copy', 'copy'], ['The night the power went out', 'storm'], ['The night shift rules', 'rules'], ['Your strangest regular', 'regular']];
  const LATE = [['GOSTBUSTERS. After midnight I give better advice. Nobody checks.', 'nod'], ['Welcome to GOSTBUSTERS. You can’t sleep either? Good. Two is a cinema.', 'open']];
  // Said across the room, once per visit, with no choices.
  const ASIDES = {
    enter: ['Come in. Bring the rain if you must.', 'Evening. Mind the wet floor.', 'Welcome to GOSTBUSTERS.'],
    'THE BACK WALL': ['New releases. Top row goes first, always.', 'The back wall. Still smells of the truck.'],
    'LEFT WALL': ['That wall is the nineties. My good knees are in there somewhere.'],
    'RIGHT WALL': ['Horror’s down there. Take a friend.', 'If anything whispers your name, come back to the counter.'],
    'AISLE 1': ['Action and science fiction. Both very bad for the furniture.'],
    'AISLE 2': ['Crime on one side, suspense on the other. Pick a lane.'],
    'CENTER AISLE': ['Comedy on your left. If you hear me laughing, rewind it.'],
    BARGAINS: ['Three for ten. Some of them even work.'],
  };

  // These lines belong to the photograph in envelope 911, not the rotating
  // stories. The river owns its clues and can advance between counter visits.
  const PHOTO = {
    photo: {
      say: [['See the thumb in the corner? Mine. October, ninety-nine. First picture I took in America.', 'point']],
      tone: 'warm',
      ask: [['I was your first friend?', 'photoFriend'], ['They said they got home safe', 'photoSafe'], ['What’s this key for?', 'photoKey'], ['Tell me another story', 'stories']],
    },
    photoFriend: {
      say: [['All week I wore my coat indoors. Then you said, see you tomorrow. So I took it off.', 'chest']],
      ask: [['See you tomorrow, Gost', 'photoTomorrow'], ['They got home safe', 'photoSafe'], ['What’s this key for?', 'photoKey'], ['How about some tea?', 'teatime']],
    },
    photoSafe: {
      say: [['Home safe. Twenty-seven years I’ve been standing at this window. Give me a minute, please.', 'think']],
      ask: [['I’ll stay for tea', 'teatime'], ['What’s this key for?', 'photoKey'], ['See you tomorrow, Gost', 'photoTomorrow'], ['Decide what to do about the call', 'river:choose']],
    },
    photoKey: {
      say: [['For the radio in the Porsche. Play side B. That’s my boy laughing. I was doing the shark.', 'nod']],
      tone: 'warm',
      ask: [['How good was the shark?', 'photoShark'], ['I was your first friend?', 'photoFriend'], ['I’ll go listen', 'bye'], ['Decide what to do about the call', 'river:choose']],
    },
    photoShark: {
      say: [['One review. Two little hands clapping so hard I had to pull over.', 'chest']],
      ask: [['See you tomorrow, Gost', 'photoTomorrow'], ['I’ll go listen', 'bye'], ['Tell me another story', 'stories']],
    },
    photoTomorrow: {
      say: [['There. You said it again. I’ll leave your mug beside mine.', 'chest']],
      ask: [['Save me a good film', 'pick'], ['One more story', 'stories'], ['Good night, Gost', 'bye'], ['Decide what to do about the call', 'river:choose']],
    },
  };
  const RIVER = {
    choose: {
      // Same decision, different observations about how you got here.
      say: [
        ['You saved the ticket. I saved six seconds of my boy laughing. We could call him. Should we?', 'chest'],
        ['You made time for people out there. Sit with me a little. If my boy answers, what should I say?', 'nod'],
        ['You went straight to the phone. I stood here counting rings. If my boy answers, what should I say?', 'think'],
      ],
      ask: [['Warn him the bridge is out', 'river:warn'], ['Stay for tea. “See you tomorrow.”', 'river:stay'], ['Tell your son you’re home safe', 'river:send'], ['Leave the tape alone', 'river:leave']],
    },
    warn: { say: [['All those times I said, hurry home. Tonight I’ll say, take the long way, son. I can wait.', 'think']] },
    stay: { say: [['Da. Tea. You know what I missed most? Going to wash one cup and finding two in the sink.', 'chest']] },
    send: { say: [['I’m home safe, son. I love you. There. Usually I make him figure out that last part.', 'chest']] },
    leave: { say: [['Leave it. Just before he laughs, he takes a tiny breath. That’s the part I keep rewinding.', 'think']] },
    receipt: {
      say: [['There’s a receipt under the wiper of the Porsche. I wrote down a film for you. Just this once, no late fees.', 'wave']],
      tone: 'warm', close: true,
    },
  };
  const afterCall = [['I’ll go back to the Porsche', 'river:receipt'], ['Have tea together', 'teatime'], ['Tell me a story', 'stories']];
  const endings = new Set(RIVER.choose.ask.map(([, key]) => key.slice(6)));
  const era = (movie) => movie && movie.year >= 1990 && movie.year <= 2012;
  // `told` is the list of stories somebody has heard, kept by whoever calls this.
  function talk({ films, random = Math.random, told = [], remember = () => {}, hour = () => new Date().getHours(),
    river = () => '', memory = () => 'watch', resolveRiver = () => {}, ending, recommended = () => null }) {
    const said = new Map(), shown = new Set(), heard = new Set(told.filter(key => TALES.some(([, tale]) => key === tale)));
    let hasCard = told.includes('red-stitch');
    const save = () => remember([...heard, ...(hasCard ? ['red-stitch'] : [])]);
    // Every variant comes by once before one repeats.
    const turn = (key, list) => {
      let left = said.get(key);
      if (!left || !left.length) left = list.map((_, i) => i).filter((i) => list.length < 2 || i !== said.get(key + '!'));
      const i = left.splice(Math.floor(random() * left.length), 1)[0];
      said.set(key, left);
      said.set(key + '!', i);
      return list[i];
    };
    let previous;
    const film = (zone) => {
      const list = (films()[zone] || []).filter(era);
      const id = movie => movie.title + movie.year;
      const alternatives = list.filter(movie => id(movie) !== previous);
      const candidates = alternatives.length ? alternatives : list;
      const fresh = candidates.filter(movie => !shown.has(id(movie)));
      // Keep the counter personal without excluding the rest of the shelf.
      const personal = fresh.filter(movie => Object.hasOwn(TAKES, movie.title));
      const pool = personal.length && random() < 0.7 ? personal : fresh.length ? fresh : candidates;
      const movie = pool[Math.floor(random() * pool.length)];
      if (movie) { previous = id(movie); shown.add(previous); }
      return movie || null;
    };
    const offer = (zone, pose) => {
      const movie = film(zone);
      if (!movie) return SOLD_OUT;
      const pitch = Object.hasOwn(TAKES, movie.title) ? TAKES[movie.title] : turn('pitch:' + zone, PITCHES[zone]);
      return { text: movie.title + (/[.!?]$/.test(movie.title) ? ' ' : '. ') + pitch, pose, movie,
        ask: [['Let me see it', 'show'], ['Another one', 'more:' + zone], ['Different mood', 'mood'], ['Rough day, Gost', 'badnight']] };
    };
    // New stories first. Three of them in, there is one more door.
    const tales = () => {
      const fresh = TALES.filter(([, tale]) => !heard.has(tale)), list = [...fresh, ...TALES.filter(([, tale]) => heard.has(tale))];
      const from = fresh.length ? 0 : Math.floor(random() * list.length), ask = [0, 1, 2].map((i) => list[(from + i) % list.length]);
      if (heard.size >= 3) ask[2] = ['What’s behind that door?', 'back'];
      return [...ask, ['That’s enough for tonight', 'bye']];
    };
    let met = false, deciding = false, resolved = '';
    function go(key) {
      // A choice is valid only as the immediate reply to the four options.
      // Reading a print, changing topics and reopening the counter are safe.
      const prompted = deciding;
      deciding = false;
      if (key === 'hello') {
        const [text, pose] = met ? turn('hello', NODES.hello.say.slice(1)) : hour() < 5 ? turn('late', LATE) : NODES.hello.say[0];
        met = true;
        const ask = NODES.hello.ask.slice();
        if (river() === 'print') {
          if (ending) {
            const current = ending();
            resolved = endings.has(current) ? current : '';
          }
          ask[2] = ['Show Gost the photograph', 'photo'];
        } else resolved = '';
        return { text, pose, ask };
      }
      if (Object.hasOwn(PHOTO, key)) {
        if (river() !== 'print') return go('hello');
        const [text, pose] = turn(key, PHOTO[key].say);
        const followUp = resolved && recommended() ? ['What was your pick again?', 'river:receipt'] : afterCall[0];
        const ask = PHOTO[key].ask.map(choice => resolved && choice[1] === 'river:choose' ? followUp : choice);
        return { text, pose, ask };
      }
      if (typeof key === 'string' && key.startsWith('river:')) {
        const choice = key.slice(6);
        if (river() !== 'print' || !Object.hasOwn(RIVER, choice)) return go('hello');
        if (choice === 'choose' && !resolved) {
          const index = ['watch', 'stay', 'reach'].indexOf(memory());
          const [text, pose] = RIVER.choose.say[Math.max(0, index)];
          deciding = true;
          return { text, pose, ask: RIVER.choose.ask };
        }
        if (!resolved) {
          if (!prompted || !endings.has(choice)) return go('hello');
          resolved = choice;
          resolveRiver(choice);
        }
        // The red car is a rewind control now. Offer the actual case here,
        // using the same recorded title and pitch as a regular staff pick.
        const movie = choice === 'receipt' && recommended();
        if (movie) {
          const pitch = TAKES[movie.title] || PITCHES.staff[0];
          return { text: movie.title + '. ' + pitch, pose: 'chest', movie,
            ask: [['Read the case', 'show'], ['Have tea together', 'teatime'], ['Keep exploring', 'bye']] };
        }
        const node = choice === 'receipt' ? RIVER.receipt : RIVER[resolved];
        const [text, pose] = node.say[0];
        return { text, pose, close: Boolean(node.close), ask: node.close ? [] : afterCall };
      }
      if (key === 'fresh') return offer('new', 'point');
      if (key === 'pick') return offer('staff', 'chest');
      const zone = /^(?:mood|more):(\w+)$/.exec(key)?.[1];
      if (zone === 'new' || zone === 'staff') return go(zone === 'new' ? 'fresh' : 'pick');
      if (zone && Object.hasOwn(MOODS, zone)) return offer(zone, turn('mp', ['open', 'nod', 'point']));
      if (key === 'card' && !hasCard) return go('hoodie');
      if ((key === 'company' || key === 'held') && !hasCard) { hasCard = true; save(); }
      const node = Object.hasOwn(NODES, key) ? NODES[key] : NODES.again;
      if (TALES.some(([, tale]) => tale === key) && !heard.has(key)) { heard.add(key); save(); }
      const [text, pose] = turn(key, node.say);
      if (node.topics) return { text, pose, ask: tales() };
      if (node.moods) {
        // Four moods at a time, and a way to the others.
        const names = turn('moods', [['action', 'horror', 'comedy'], ['scifi', 'suspense', 'family'], ['crime', 'drama', 'comedy']]);
        return { text, pose, ask: [...names.map((name) => [MOODS[name][0], 'mood:' + name]), ['Something else', 'mood']] };
      }
      const ask = node.ask || (node.close ? [] : NODES[node.next || 'again'].topics ? tales() : NODES[node.next || 'again'].ask);
      if (hasCard && (key === 'night' || key === 'hoodie')) return { text, pose, ask: [...ask.slice(0, 3), ['Show me the GOSTLUM card', 'card']] };
      return { text, pose, close: Boolean(node.close), shop: key === 'card', ask };
    }
    return { go, aside: (place) => ASIDES[place] ? turn('a' + place, ASIDES[place]) : '' };
  }

  // --- His recorded voice ---
  // A whole thought is one performance. Old title recordings stay reusable
  // even when the shop gets a new voice. No personal movie names are recorded.
  const takeName = words => clip('counter v2 ' + words);
  function recordings(text, movie) {
    if (!movie) return [{ name: takeName(text) }];
    const pitch = text.slice(movie.title.length).replace(/^\.?\s+/, '');
    return [{ name: clip(movie.title), title: true }, { name: takeName(pitch) }];
  }
  // A line is put together from short recordings, so any film on the shelves
  // can be named: [what comes before] [title] [year] [the rest]. A recording's
  // file name is made from its words.
  function clip(words) { let h = 0x811c9dc5; for (const c of words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return 'h-' + h.toString(16).padStart(8, '0'); }
  function clips(text, movie) {
    let line = text;
    if (movie) { const both = movie.title + ', ' + movie.year; line = line.includes(both) ? line.replace(both, '\u0001\u0002') : line.replace(movie.title, '\u0001').replace(String(movie.year), '\u0002'); }
    const out = []; for (const sentence of line.match(/[^.!?]+(?:[.!?]+(?!\S)|$)/g) || []) for (const part of sentence.split(/([\u0001\u0002])/)) {
      const words = part === '\u0001' ? movie.title : part === '\u0002' ? String(movie.year) : part.replace(/^[\s,.]+/, '').trim(); if (/[\p{L}\p{N}]/u.test(words)) out.push(words);
    } return out;
  }

  // How a mouth looks for a letter: jaw, pucker, smile, pressed, lip tucked
  // under the teeth. The measures come with the film head.
  function mouth(letter) {
    const c = letter.toLowerCase();
    if ('aà'.includes(c)) return [0.85, 0, 0.1, 0, 0];
    if (c === 'e') return [0.5, 0, 0.3, 0, 0];
    if ('iy'.includes(c)) return [0.3, 0, 0.42, 0, 0];
    if (c === 'o') return [0.6, 0.5, 0, 0, 0];
    if ('uw'.includes(c)) return [0.16, 0.8, 0, 0, 0];
    if ('mbp'.includes(c)) return [0, 0.05, 0, 1, 0];
    if ('fv'.includes(c)) return [0.05, 0, 0.05, 0, 0.8];
    if (/[a-z0-9]/.test(c)) return [0.28, 0.05, 0.12, 0, 0];
    return [0, 0, 0, 0.1, 0];
  }

  // --- How he moves ---------------------------------------------------------
  // Turns per joint in radians. At rest every joint is parallel to the room:
  // x tips forward, y turns, z leans. Right is mirrored from left.
  const arm = (side, upper, fore, hand = [0, 0, 0], shrug = 0) => ({
    ['clavicle' + side]: [0, 0, shrug], ['arm' + side]: upper, ['fore' + side]: fore, ['hand' + side]: hand,
  });
  const mirror = ([x, y, z]) => [x, -y, -z];
  const both = (upper, fore, hand, shrug = 0) => ({ ...arm('L', upper, fore, hand, shrug), ...arm('R', mirror(upper), mirror(fore), mirror(hand || [0, 0, 0]), -shrug) });
  const REST = { ...both([0.06, 0, -0.27], [-0.2, 0.1, -0.2], [0.05, 0, -0.04]), spine: [0.01, 0, 0.012], chest: [0.02, 0, -0.012], neck: [0.03, 0, 0], head: [0, 0, 0] };
  const POSES = {
    rest: {},
    open: both([-0.16, 0, -0.24], [-1.05, 0.3, -0.34], [-0.1, 0.5, 0.15], 0.03),
    shrug: { ...both([-0.1, 0, -0.2], [-1.15, 0.45, -0.12], [-0.15, 0.7, 0.25], 0.13), head: [0.02, 0, 0.12] },
    nod: { ...arm('R', [-0.1, 0, 0.26], [-0.85, -0.2, 0.4]) },
    think: { ...arm('R', [-0.4, 0, 0.3], [-2.05, 0, 0.92], [-0.25, 0, 0.1]), ...arm('L', [-0.2, 0, -0.3], [-1.3, 0, -1.25]), head: [0.04, 0.06, -0.09] },
    point: {
      ...arm('L', [-0.5, 0.2, 0.28], [-0.75, 0.25, 0.1], [0, 0, 0.05]), chest: [0.02, 0.1, -0.02],
      thumb1L: [-0.18, 0.19, 0.04], index1L: [0, 0, 0.02], index2L: [0, 0, -0.045], index3L: [0, 0, -0.02],
      middle1L: [0, 0, -0.56], middle2L: [0, 0, -0.93], middle3L: [0, 0, -0.47],
      ring1L: [0, 0, -0.63], ring2L: [0, 0, -1.02], ring3L: [0, 0, -0.54],
      small1L: [0, 0, -0.7], small2L: [0, 0, -1.08], small3L: [0, 0, -0.56],
    },
    chest: { ...arm('R', [-0.12, 0, 0.24], [-1.55, 0, 1.2], [0, 0, 0.1]), head: [0.1, 0, 0] },
    wave: { ...arm('R', [-0.5, 0, -0.55], [-1.75, 0, -0.35], [0.1, 0, 0]), head: [0, 0, 0.07] },
  };

  function figure(THREE, group) {
    const { bones, eyes } = group.userData, faces = [group.userData.head, group.userData.mouth];
    const now = {}, want = {}, neutral = {}, mood = { jaw: 0, round: 0, smile: 0, press: 0, tuck: 0, brows: 0, knit: 0 };
    // Loose fingers, never a flat palm.
    for (const name of Object.keys(bones)) {
      const found = /^(thumb|index|middle|ring|small)([123])([LR])$/.exec(name);
      if (found) {
        const s = found[3] === 'L' ? 1 : -1, deep = { thumb: 0.1, index: 0.2, middle: 0.27, ring: 0.32, small: 0.36 }[found[1]] * (found[2] === '1' ? 0.8 : 1.15);
        neutral[name] = found[1] === 'thumb' ? [0.05, -s * deep, 0] : [0, 0, -s * deep];
      } else neutral[name] = REST[name] || [0, 0, 0];
      now[name] = [...neutral[name]];
      want[name] = [...neutral[name]];
    }
    const home = { x: group.position.x, z: group.position.z, turn: group.rotation.y };
    let pose = 'rest', poseEnds = 0, blink = 2, glance = 0, glanceEnds = 0, lively = 1, turned = home.turn, lookX = 0, lookY = 0;
    let started = 0, wasEngaged = false, glanceTarget = 0;
    // Small changes belong to the ribs and neck. A larger change
    // loads the supporting leg before the opposite shoe turns.
    let pivot = null, twist = 0;
    const smooth = t => { const f = Math.max(0, Math.min(t, 1)); return f * f * (3 - 2 * f); };
    const stance = [0, 0], steps = [0, 0];
    const eye = new THREE.Vector3();
    const set = (name, value) => { for (const mesh of faces) { const i = mesh.morphTargetDictionary[name]; if (i !== undefined) mesh.morphTargetInfluences[i] = value; } };

    // Build an emphasis track once per line. Anchor a gesture at the vowel
    // of the last content word before a pause, or a longer stressed word.
    let line='', accents=[];
    function stress(text,cursor) {
      if(line!==text) {
        accents=[];line=text;
        for(const m of text.matchAll(/[\p{L}\p{N}’']+/gu)){
          const word=m[0], last=/^\s*[,.:?!…—]/.test(text.slice(m.index+word.length));
          const strong=last||word.length>=6||(/^\p{Lu}{2,}$/u.test(word));
          if(!strong)continue;
          const peak=m.index+Math.max(1,word.search(/[aeiouy]/i));
          const accent={peak,value:last?1:.68};
          if(accents.length&&peak-accents.at(-1).peak<11){
            if(last)accents[accents.length-1]=accent;
          }else accents.push(accent);
        }
      }
      for(const {peak,value} of accents){
        const d=cursor-peak;
        if(d < -4)break;
        if(d < 7)return value*smooth((d+4)/4)*(1-smooth(d/7));
      }
      return 0;
    }

    function update(time, dt, { viewer, engaged, letter = '', still = false, text='',cursor=0 }) {
      const k = (speed) => 1 - Math.exp(-dt * speed);
      if (pose !== 'rest' && time > poseEnds && !letter) pose = 'rest';
      const dx = viewer.x - home.x, dz = viewer.z - home.z, far = Math.hypot(dx, dz);
      const facing = Math.atan2(dx, dz), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const interested = engaged || far < 4.6;
      const direction = interested && far > .08 ? wrap(facing - home.turn) : 0;
      const relative = turned - home.turn;
      let shift = 0;
      if (still) {
        pivot = null;
        steps.fill(0);
        stance.fill(relative);
      } else {
        const offset = direction - relative;
        if (!pivot && (Math.abs(offset) > .69 || (!interested && Math.abs(relative) > .08))) {
          const target = Math.max(-.71, Math.min(.71, direction * .63));
          if (Math.abs(target - relative) > .18) {
            pivot = { from: relative, to: target, elapsed: 0, side: offset > 0 ? 1 : -1 };
          }
        }
        if (pivot) {
          pivot.elapsed += Math.min(.08, dt);
          const { from, to, elapsed: t, side } = pivot;
          shift = side * (smooth(t / .19) - 2 * smooth((t - .4) / .23) + smooth((t - .84) / .19));
          for (let i = 0; i < 2; i++) {
            const first = (i === 0) === (side === 1);
            const turn = smooth((t - (first ? .16 : .59)) / .29);
            stance[i] = from + (to - from) * turn;
            steps[i] = Math.sin(Math.PI * turn);
          }
          turned = home.turn + (stance[0] + stance[1]) / 2;
          if (t >= 1.03) pivot = null;
        }
      }
      group.rotation.y = turned;
      twist += (Math.max(-.29, Math.min(.29, wrap(direction - (turned - home.turn)) * .42)) - twist) * k(still ? 60 : 8);
      if (engaged && !wasEngaged) {
        glance = glanceTarget = 0;
        glanceEnds = time + 0.78;
      } else if (time > glanceEnds) {
        glanceTarget = (Math.random() - 0.5) * (engaged ? 0.12 : 0.9);
        glanceEnds = time + (engaged ? 0.75 + Math.random() * 1.35 : 1.6 + Math.random() * 3.4);
      }
      wasEngaged = !!engaged;
      glance += (glanceTarget - glance) * k(18);
      const aimX = interested ? Math.max(-0.95, Math.min(0.95, wrap(facing - turned) - twist)) + (engaged ? glance : 0) : glance;
      const aimY = interested ? Math.max(-0.35, Math.min(0.35, Math.atan2(1.66 - viewer.y, Math.max(0.6, far)))) : 0.06;
      lookX += (aimX - lookX) * k(5); lookY += (aimY - lookY) * k(5);
      const live = still ? 0 : 1, breath = Math.sin(time * 1.45) * live, drift = Math.sin(time * 0.43) * live, sway = Math.sin(time * 0.61 + 1.3) * live;
      const age = Math.max(0, time - started);
      const action = pose === 'wave' && age > 1.58 ? 'rest' : pose;
      for (const name of Object.keys(now)) {
        const goal = want[name], from = POSES[action][name] || neutral[name];
        goal[0] = from[0]; goal[1] = from[1]; goal[2] = from[2];
      }
      const beat = !still && letter ? stress(text,cursor) : 0;
      want.spine[2] += sway * 0.012; want.spine2[0] = breath * 0.006; want.spine3[0] = breath * 0.008; want.chest[2] -= sway * 0.014; want.chest[0] -= breath * 0.008;
      want.spine[2] += shift * .072;
      want.spine2[1] += twist * .24;
      want.spine3[1] += twist * .35;
      want.chest[1] += twist * .41;
      want.neck[0] += lookY * 0.35; want.neck[1] += lookX * 0.32; want.head[0] += lookY * 0.5 + beat * 0.022 - breath * 0.004; want.head[1] += lookX * 0.55 + drift * 0.03; want.head[2] += drift * 0.015 - beat * 0.012;
      want.clavicleL[2] += breath * 0.01; want.clavicleR[2] -= breath * 0.01;
      if (action === 'rest') {
        want.foreL[0] += drift * 0.02;
        want.foreR[0] -= drift * 0.02;
      } else if (action === 'wave' && !still) {
        const t = Math.min(1, Math.max(0, (age - 0.19) / 1.23));
        const arc = Math.sin(4 * Math.PI * t) * Math.sin(Math.PI * t);
        want.handR[2] += arc * 0.36;
        want.foreR[2] += arc * 0.14;
      } else if (action === 'point') {
        want.foreL[0] += beat * 0.055;
      } else if (action === 'open' || action === 'shrug') {
        want.foreL[0] += beat * 0.035;
        want.foreR[0] += beat * 0.095;
      } else if (action === 'chest' || action === 'nod') {
        want.foreR[0] += beat * 0.048;
      }
      if (action === 'nod' && !still && age < 0.87) {
        const t = age / 0.87;
        want.head[0] += Math.sin(2 * Math.PI * t) * (t < 0.5 ? 0.19 : 0.048);
      }
      const ease = k(still ? 60 : 6.5);
      for (const [name, value] of Object.entries(now)) {
        const goal = want[name];
        const blend = !still && action === 'wave' && name === 'handR' ? k(15) : ease;
        for (let i = 0; i < 3; i++) value[i] += (goal[i] - value[i]) * blend;
        bones[name].rotation.set(value[0], value[1], value[2]);
      }
      if (bones.footL && bones.shinL && bones.thighL) {
        for (let i = 0; i < 2; i++) {
          const side = i === 0 ? 'L' : 'R', sign = i === 0 ? 1 : -1;
          const thigh = bones['thigh' + side], shin = bones['shin' + side], foot = bones['foot' + side];
          if (!thigh || !shin || !foot) continue;
          const delta = stance[i] - (turned - home.turn);
          const lift = .229 * steps[i];
          // Keep the planted ankle at its prior world point while the
          // pelvis turns between the two shoes. Arc the free shoe forward.
          const roll = .214 * sign * (Math.cos(delta) - 1);
          const advance = -.214 * sign * Math.sin(delta) + .032 * steps[i];
          thigh.rotation.set(-lift - advance, 0, roll, 'ZXY');
          shin.rotation.x = lift * 2;
          foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert();
          foot.rotateY(delta);
        }
      }
      // Face
      const [jaw, round, smile, press, tuck] = letter ? mouth(letter) : [0, 0, engaged ? 0.12 : 0.04, 0, 0];
      mood.jaw += (jaw - mood.jaw) * k(20); mood.round += (round - mood.round) * k(16); mood.smile += (smile - mood.smile) * k(12); mood.press += (press - mood.press) * k(24); mood.tuck += (tuck - mood.tuck) * k(22);
      blink -= dt;
      if (blink < -0.16) blink = 1.8 + Math.random() * 3.6;
      const shut = blink < 0 && !still ? Math.sin(Math.min(1, -blink / 0.16) * Math.PI) : 0;
      set('blink', shut); eyes.blink.value = shut;
      set('jaw', mood.jaw); set('pucker', mood.round); set('press', mood.press * 0.8); set('tuck', mood.tuck); set('smile', mood.smile * 0.5);
      set('corners', (engaged ? 0.25 : 0.1) + mood.smile * 0.2); set('lower', mood.jaw * 0.25); set('upper', mood.jaw * 0.18);
      const brows = Math.max(0, beat) * 0.35 + (pose === 'open' || pose === 'shrug' ? 0.3 : 0);
      const knit = pose === 'think' ? 0.4 : 0;
      mood.brows += (brows - mood.brows) * k(still ? 60 : brows > mood.brows ? 17 : 11);
      mood.knit += (knit - mood.knit) * k(still ? 60 : knit > mood.knit ? 13 : 9);
      set('brows', mood.brows); set('knit', mood.knit);
      // The eyes arrive before the head does.
      eyes.gaze.value[0] = Math.max(-0.8, Math.min(0.8, (aimX - lookX) * 1.2 + glance * 0.5
        + (interested ? wrap(facing - turned - twist - aimX * .87) : 0)));
      eyes.gaze.value[1] = Math.max(-0.7, Math.min(0.5, (lookY - aimY) * 1.2 - lookY * 0.25));
      lively = interested ? 1 : 0.5;
    }
    return {
      update,
      gesture(name, time, seconds = 2.6) {
        if (!POSES[name]) return;
        // Voice metadata can revise the duration just after the line begins.
        if (pose !== name || time < started || time - started > 0.55) started = time;
        pose = name;
        poseEnds = time + seconds;
      },
      get pose() { return pose; },
      get eye() { return bones.head.getWorldPosition(eye).setY(eye.y + 0.13); },
      get lively() { return lively; },
      position: home,
    };
  }

  return Object.freeze({ NAME, TALES: Object.freeze(TALES), LATE: Object.freeze(LATE), talk, clip, clips, takeName, recordings, mouth, figure, SOLD_OUT, MOODS: Object.freeze(MOODS), PITCHES: Object.freeze(PITCHES), TAKES: Object.freeze(TAKES), NODES: Object.freeze(NODES), PHOTO: Object.freeze(PHOTO), RIVER: Object.freeze(RIVER), ASIDES: Object.freeze(ASIDES), POSES: Object.freeze(Object.keys(POSES)) });
});
