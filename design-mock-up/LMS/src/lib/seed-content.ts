import type { Passage, Question } from './types';

/* Invented teaching content: passages, questions and student writing. */

export const passages: Passage[] = [
  {
    id: 'pa-lighthouse',
    title: 'The Lighthouse Keeper',
    body: `Every evening at six, Mara climbed the ninety-two steps of the Bellcliff light. Her knees complained on the fortieth step, as they always did, and she answered them the way her father had taught her: one more, then one more. At the top the lamp waited, patient as an old dog. She polished the glass until the room swam with her own reflection, then lit the wick and watched the beam swing out across the water.

The ships no longer needed her. A satellite told them where the rocks were, and a voice from the city told them when the storms would come. Still, some nights a fishing boat would blink its lights twice as it passed, and Mara would blink the lamp back. Nobody had asked her to. Nobody had asked her to stop, either.

In spring a letter arrived. The light would be automated by June. Mara read it twice, folded it into a small square, and climbed the steps a little more slowly than usual.`,
  },
  {
    id: 'pa-kite',
    title: 'The Red Kite',
    body: `Ana's kite caught the wind and tugged at the string like a fish on a line. She laughed and let out more string, and more, until the kite was a tiny red dot above the hill. "Look, Dad!" she shouted. "It's touching the clouds!"`,
  },
  {
    id: 'pa-harbour',
    title: 'Harbour, Early',
    body: `The ferries shoulder through the grey,
their engines muttering the same old prayer.
A gull hangs, unpaid, above the wharf;
the city has not yet put on its face.
I count the windows waking, one by one,
small yellow promises across the water,
and think of you, still sleeping, far inland,
where no tide asks you anything at all.`,
  },
];

function q(
  id: string,
  subjectLevelId: string,
  topicCodes: string[],
  body: string,
  options: string[],
  correct: number | number[],
  explanation: string,
  extra: Partial<Question> = {},
): Question {
  const c = Array.isArray(correct) ? correct : [correct];
  return {
    id,
    subjectLevelId,
    body,
    options,
    correct: c,
    mode: c.length > 1 ? 'MULTIPLE' : 'SINGLE',
    points: 1,
    difficulty: 2,
    explanation,
    topicIds: topicCodes.map((x) => `kp-${x.toLowerCase()}`),
    ...extra,
  };
}

const EN8 = 'sl-en8';
const MA8 = 'sl-ma8';
const SC8 = 'sl-sc8';
const EN5 = 'sl-en5';
const MA5 = 'sl-ma5';
const EN10 = 'sl-en10';

export const questions: Question[] = [
  /* ---- English · Year 8 ---- */
  q('en8-q1', EN8, ['EN8-INF'], 'Why does Mara keep lighting the lamp?', [
    'Ships cannot find the rocks without it',
    'It is a habit and a connection she values',
    'The city has asked her to keep going',
    'She is waiting for the letter to arrive',
  ], 1, 'The passage says the ships no longer need her and nobody asked her to, yet she still answers the fishing boats: the lamp matters to her personally.', { passageId: 'pa-lighthouse', points: 2, difficulty: 3 }),
  q('en8-q2', EN8, ['EN8-FIG'], '“Patient as an old dog” is an example of…', ['A metaphor', 'A simile', 'Alliteration', 'Onomatopoeia'], 1, 'It compares the lamp to a dog using “as”, which makes it a simile.', { passageId: 'pa-lighthouse', difficulty: 1 }),
  q('en8-q3', EN8, ['EN8-VOC'], 'In the passage, “automated” most nearly means…', [
    'Run by machines, without a keeper',
    'Made brighter',
    'Closed down',
    'Painted and repaired',
  ], 0, 'Automated means a machine does the job, so the light will no longer need Mara.', { passageId: 'pa-lighthouse' }),
  q('en8-q4', EN8, ['EN8-INF'], 'What does “climbed the steps a little more slowly than usual” suggest?', [
    'She has hurt her knee',
    'She feels the weight of the news',
    'The steps are slippery after rain',
    'She has decided to leave tonight',
  ], 1, 'The slower climb comes straight after the letter: the writer shows her sadness through action rather than saying it.', { passageId: 'pa-lighthouse', difficulty: 3 }),
  q('en8-q5', EN8, ['EN8-STR'], 'Which details does the writer use to show time passing? Choose all that apply.', [
    'Every evening at six',
    'In spring a letter arrived',
    'The light would be automated by June',
    'Patient as an old dog',
  ], [0, 1, 2], 'The first three are time markers. “Patient as an old dog” describes the lamp, not time.', { passageId: 'pa-lighthouse', points: 2, difficulty: 3 }),
  q('en8-q6', EN8, ['EN8-PUN'], 'Which sentence is punctuated correctly?', [
    'Its been a long day, said Mara.',
    '“It’s been a long day,” said Mara.',
    '“Its been a long day” said Mara.',
    'It’s been a long day said, Mara.',
  ], 1, '“It’s” is short for “it has”, the spoken words go inside quotation marks, and a comma separates them from “said Mara”.'),
  q('en8-q7', EN8, ['EN8-PER'], '“Nine out of ten students say homework stresses them out.” This is an example of…', [
    'A rhetorical question',
    'Statistics',
    'Emotive language',
    'Repetition',
  ], 1, 'Numbers used to persuade are statistics.', { difficulty: 1 }),
  q('en8-q8', EN8, ['EN8-PER'], 'Which sentence uses a rhetorical question?', [
    'Homework takes two hours a night.',
    'Do we really want children too tired to play?',
    'Schools should set less homework.',
    'Many parents agree with this view.',
  ], 1, 'A rhetorical question is asked for effect, not to get an answer.'),
  q('en8-q9', EN8, ['EN8-VOC'], 'The bridge was “precarious”. Which word is closest in meaning?', ['Unsafe', 'Ancient', 'Enormous', 'Narrow'], 0, 'Precarious means likely to fall or fail: unsafe.'),
  q('en8-q10', EN8, ['EN8-VOC'], 'She gave a “curt” reply. A curt reply is…', ['Long and detailed', 'Rudely short', 'Funny', 'Whispered'], 1, 'Curt means short to the point of rudeness.'),
  q('en8-q11', EN8, ['EN8-VOC'], 'Which word completes the sentence? “The crowd fell ___ as the lights went down.”', ['silent', 'silence', 'silently', 'silents'], 0, '“Fell” needs an adjective here: the crowd became silent.', { difficulty: 3 }),
  q('en8-q12', EN8, ['EN8-FIG'], '“The wind howled through the streets” is an example of…', ['Personification', 'A simile', 'Hyperbole', 'Rhyme'], 0, 'Howling is something a person or animal does, so the wind is given a living quality.'),
  q('en8-q13', EN8, ['EN8-FIG'], '“I’ve told you a million times” is an example of…', ['Hyperbole', 'A metaphor', 'Personification', 'A simile'], 0, 'It is a deliberate exaggeration.', { difficulty: 1 }),
  q('en8-q14', EN8, ['EN8-VOC'], 'Which words could replace “happy” without changing the meaning? Choose all that apply.', ['Content', 'Cheerful', 'Anxious', 'Glad'], [0, 1, 3], 'Anxious means worried, the opposite of happy.'),
  q('en8-q15', EN8, ['EN8-FIG'], '“Time is a thief” is an example of…', ['A metaphor', 'A simile', 'Alliteration', 'An oxymoron'], 0, 'It says time IS a thief, without “like” or “as”: a metaphor.'),
  q('en8-q16', EN8, ['EN8-VOC'], '“Reluctant” means…', ['Unwilling', 'Excited', 'Curious', 'Late'], 0, 'A reluctant person does not want to do something.'),

  /* ---- Maths · Year 8 ---- */
  q('ma8-q1', MA8, ['MA8-LIN'], 'Solve 3x + 5 = 20.', ['x = 5', 'x = 15', 'x = 25 ÷ 3', 'x = 4'], 0, 'Subtract 5 from both sides: 3x = 15. Divide by 3: x = 5.', { difficulty: 1 }),
  q('ma8-q2', MA8, ['MA8-LIN'], 'Solve 2(x − 4) = 10.', ['x = 9', 'x = 7', 'x = 3', 'x = 14'], 0, 'Expand: 2x − 8 = 10, so 2x = 18 and x = 9.'),
  q('ma8-q3', MA8, ['MA8-LIN'], 'Which value of x makes 5x − 7 = 3x + 9 true?', ['8', '1', '2', '16'], 0, 'Collect x terms: 2x − 7 = 9, so 2x = 16 and x = 8.', { points: 2, difficulty: 3 }),
  q('ma8-q4', MA8, ['MA8-INT'], 'Use the number line. Which number is 7 less than 3?', ['−4', '4', '−10', '10'], 0, 'Start at 3 and move 7 to the left: 3 − 7 = −4.', { figure: 'number-line' }),
  q('ma8-q5', MA8, ['MA8-LIN'], 'A phone plan costs $15 a month plus $2 per GB. Which equation gives the monthly cost C for g GB?', ['C = 15 + 2g', 'C = 2 + 15g', 'C = 17g', 'C = 15g + 2g'], 0, 'The $15 is fixed; the $2 is charged for each GB, so 2g.'),
  q('ma8-q6', MA8, ['MA8-INT'], '−6 × −3 = ?', ['18', '−18', '−9', '9'], 0, 'A negative times a negative is positive.', { difficulty: 1 }),
  q('ma8-q7', MA8, ['MA8-RAT'], 'Simplify the ratio 12 : 18.', ['2 : 3', '3 : 2', '6 : 9', '4 : 6'], 0, 'Divide both parts by 6, the highest common factor. 6 : 9 is equivalent but not simplest.'),
  q('ma8-q8', MA8, ['MA8-RAT'], 'Share $60 in the ratio 1 : 4.', ['$12 and $48', '$15 and $45', '$10 and $50', '$20 and $40'], 0, 'There are 5 parts, so one part is $12: $12 and 4 × $12 = $48.', { difficulty: 3 }),
  q('ma8-q9', MA8, ['MA8-RTE'], 'Which is the best buy?', ['500 g for $4.00', '750 g for $5.25', '1 kg for $8.00', 'They all cost the same per gram'], 1, 'Per 100 g: $0.80, $0.70 and $0.80. The 750 g pack is cheapest per gram.', { difficulty: 3 }),
  q('ma8-q10', MA8, ['MA8-RTE'], 'A cyclist rides 45 km in 1.5 hours. What is their average speed?', ['30 km/h', '67.5 km/h', '45 km/h', '22.5 km/h'], 0, 'Speed = distance ÷ time = 45 ÷ 1.5 = 30 km/h.'),
  q('ma8-q11', MA8, ['MA8-RAT'], 'Which ratios are equivalent to 3 : 5? Choose all that apply.', ['6 : 10', '9 : 15', '5 : 3', '12 : 25'], [0, 1], 'Multiply both parts by the same number: ×2 gives 6 : 10, ×3 gives 9 : 15.', { points: 2 }),
  q('ma8-q12', MA8, ['MA8-PCT'], 'What is 15% of 80?', ['12', '15', '8', '1.2'], 0, '10% of 80 is 8 and 5% is 4, so 15% is 12.', { difficulty: 1 }),
  q('ma8-q13', MA8, ['MA8-PCT'], 'A $40 shirt is reduced by 25%. What is the new price?', ['$30', '$10', '$35', '$15'], 0, '25% of $40 is $10; $40 − $10 = $30.'),
  q('ma8-q14', MA8, ['MA8-PCT'], 'The chart shows votes for a class trip. What percentage chose the museum?', ['32%', '8%', '25%', '40%'], 0, '8 of 25 votes: 8 ÷ 25 = 0.32 = 32%.', { figure: 'bar-chart', difficulty: 3 }),
  q('ma8-q15', MA8, ['MA8-PCT'], 'Write 0.35 as a percentage.', ['35%', '3.5%', '0.35%', '350%'], 0, 'Multiply by 100: 0.35 × 100 = 35%.', { difficulty: 1 }),

  /* ---- Science · Year 8 ---- */
  q('sc8-q1', SC8, ['SC8-CEL'], 'In the diagram, which part controls what enters and leaves the cell?', ['Cell membrane', 'Nucleus', 'Cell wall', 'Vacuole'], 0, 'The membrane is selectively permeable: it controls movement in and out.', { figure: 'cell' }),
  q('sc8-q2', SC8, ['SC8-CEL'], 'Which structures are found in plant cells but not animal cells? Choose all that apply.', ['Cell wall', 'Chloroplast', 'Nucleus', 'Cell membrane'], [0, 1], 'Both kinds of cell have a nucleus and a membrane.', { points: 2 }),
  q('sc8-q3', SC8, ['SC8-SYS'], 'Which system carries oxygen to the body’s cells?', ['Circulatory', 'Digestive', 'Skeletal', 'Nervous'], 0, 'Blood, pumped by the heart, carries oxygen.'),
  q('sc8-q4', SC8, ['SC8-SYS'], 'Where does most digestion of food happen?', ['Small intestine', 'Stomach', 'Large intestine', 'Mouth'], 0, 'Most chemical digestion and absorption happens in the small intestine.', { difficulty: 3 }),
  q('sc8-q5', SC8, ['SC8-CEL'], 'What does the nucleus contain?', ['Genetic material (DNA)', 'Water only', 'Chlorophyll', 'Air'], 0, 'The nucleus holds the cell’s DNA.'),

  /* ---- English · Year 5 ---- */
  q('en5-q1', EN5, ['EN5-SPE'], 'Which word is spelt correctly?', ['beautiful', 'beautifull', 'beutiful', 'beautyful'], 0, 'Beauty → beautiful: the y changes to i and the ending is -ful with one l.'),
  q('en5-q2', EN5, ['EN5-GRA'], 'Choose the correct word: “The dogs wagged ___ tails.”', ['their', 'there', 'they’re', 'thier'], 0, '“Their” shows the tails belong to the dogs.'),
  q('en5-q3', EN5, ['EN5-GRA'], 'Which is a complete sentence?', ['The cat sat on the warm mat.', 'On the warm mat.', 'Sitting on the mat.', 'Because the cat.'], 0, 'A sentence needs a subject (the cat) and a verb (sat).', { difficulty: 1 }),
  q('en5-q4', EN5, ['EN5-SPE'], 'What is the plural of “baby”?', ['babies', 'babys', 'babyes', 'baby’s'], 0, 'For words ending in a consonant and y, change y to i and add -es.'),
  q('en5-q5', EN5, ['EN5-REA'], 'How does Ana feel?', ['Happy and excited', 'Scared', 'Bored', 'Angry'], 0, 'She laughs and shouts to her dad: she is having fun.', { passageId: 'pa-kite', points: 2 }),
  q('en5-q6', EN5, ['EN5-GRA'], 'Which words are verbs? Choose all that apply.', ['run', 'jumped', 'blue', 'quickly'], [0, 1], 'Verbs are doing words. “Blue” is an adjective and “quickly” is an adverb.', { points: 2 }),

  /* ---- Maths · Year 5 ---- */
  q('ma5-q1', MA5, ['MA5-FRA'], 'Which fraction is the same as ½?', ['2/4', '1/4', '2/3', '3/4'], 0, 'Two quarters make one half.', { difficulty: 1 }),
  q('ma5-q2', MA5, ['MA5-FRA'], 'What is 1/4 + 2/4?', ['3/4', '3/8', '1/2', '2/4'], 0, 'The quarters stay quarters: 1 + 2 = 3 quarters.'),
  q('ma5-q3', MA5, ['MA5-DEC'], 'Which decimal is the same as 3/10?', ['0.3', '3.0', '0.03', '0.13'], 0, 'Three tenths is 0.3.'),
  q('ma5-q4', MA5, ['MA5-FRA'], 'Which is larger: 2/3 or 3/5?', ['2/3', '3/5', 'They are equal', 'You can’t tell'], 0, 'As fifteenths: 2/3 = 10/15 and 3/5 = 9/15.', { difficulty: 4 }),
  q('ma5-q5', MA5, ['MA5-DEC'], '0.5 + 0.25 = ?', ['0.75', '0.30', '0.525', '7.5'], 0, 'Line up the decimal points: 0.50 + 0.25 = 0.75.'),

  /* ---- English · Year 10 ---- */
  q('en10-q1', EN10, ['EN10-DEV'], '“Their engines muttering the same old prayer” uses…', ['Personification', 'A simile', 'Alliteration', 'Rhyme'], 0, 'Engines cannot mutter or pray: they are given human qualities.', { passageId: 'pa-harbour' }),
  q('en10-q2', EN10, ['EN10-TON'], 'Which best describes the mood of the first four lines?', ['Quiet and expectant', 'Angry', 'Joyful and loud', 'Frightened'], 0, 'Grey light, a hanging gull and a city that “has not yet put on its face” create a still, waiting mood.', { passageId: 'pa-harbour', difficulty: 3 }),
  q('en10-q3', EN10, ['EN10-DEV'], '“Small yellow promises” is an example of…', ['A metaphor', 'A simile', 'Onomatopoeia', 'Hyperbole'], 0, 'The lit windows are called promises directly: a metaphor.', { passageId: 'pa-harbour' }),
  q('en10-q4', EN10, ['EN10-TON'], 'Which lines suggest the speaker misses someone? Choose all that apply.', [
    'and think of you, still sleeping, far inland,',
    'where no tide asks you anything at all.',
    'A gull hangs, unpaid, above the wharf;',
    'The ferries shoulder through the grey,',
  ], [0, 1], 'The final two lines turn from the harbour to the absent “you”.', { passageId: 'pa-harbour', points: 2, difficulty: 4 }),
  q('en10-q5', EN10, ['EN10-CTX'], 'The poem is most likely set…', ['In a harbour city at dawn', 'In the countryside at night', 'On a ship in a storm', 'In a school'], 0, 'Ferries, a wharf and windows “waking” place it in a harbour city early in the morning.', { passageId: 'pa-harbour', difficulty: 1 }),
  q('en10-q6', EN10, ['EN10-DEV'], 'What is the effect of “one by one”?', [
    'It slows the pace, showing the city waking gradually',
    'It shows the speaker is counting money',
    'It creates a rhyme with the next line',
    'It speeds the poem up',
  ], 0, 'The repetition makes the reader linger, matching the slow arrival of light.', { passageId: 'pa-harbour', difficulty: 4 }),
];

/* ---------- Writing ---------- */

export type Essay = { text: string; fixes: [string, string][] };

export const zaraWriting: Record<string, Essay> = {
  'hw-en8-1': {
    text: `Homework should not be banned, but it should be smarter. Every night students across Australia sit at the kitchen table for two hours or more, and alot of that time is spent copying out answers they already know. Is that really learning?

Short tasks that practise one skill, like reading for twenty minutes or solving five equations, help us remember what we learnt in class. Long worksheets just make us tired and grumpy. A survey at our school found that most students spend more time on homework than on sport.

Some people say homework teaches responsibility. That is true, however responsibility can also be learnt by helping at home or playing in a team. Teachers should set less homework and make every task count. Then students would actually want to do it.`,
    fixes: [
      ['alot', 'a lot'],
      ['That is true, however', 'That is true; however,'],
    ],
  },
  'hw-en8-2': {
    text: `My grandmother's kitchen smells like cardamom and burnt toast. The window above the sink is always fogged, and someone has drawn a smiley face in the steam that nobody ever wipes away. The kettle whistles like a train coming into a station, and the radio murmurs the news to nobody in particular.

On Sundays the table disappears under bowls of rice, plates of samosas and a tower of mismatched cups. My cousins argue about football while my grandmother moves between us like a quiet storm, filling every plate before its empty. The floor tiles are cold under my socks but the room is so warm that I never notice.

When I am stressed at school, I close my eyes and I'm back there, the kettle singing, the window fogged, my grandmother humming a song she says she has forgotten the words to.`,
    fixes: [
      ['before its empty', 'before it is empty'],
      ['under my socks but', 'under my socks, but'],
    ],
  },
  'hw-en8-4': {
    text: `The door appeared on a Tuesday, which was strange, because nothing interesting ever happened on a Tuesday.

It was set into the brick wall at the back of the school library, between the encyclopedias nobody read and the fire extinguisher. It was painted a deep, impossible blue, and it had a brass handle shaped like a fish.

I looked around. Mrs Okafor was stamping books at the front desk. Two Year 7s were asleep on the beanbags. Nobody else seemed to notice that a door had grown out of a wall overnight.

I reached for the handle. It was warm, as if someone on the other side had been holding it a moment ago.`,
    fixes: [],
  },
  'hw-sc8-1': {
    text: `Aim: To investigate how salt water affects potato cells.

Method: We cut six potato strips of equal length and put three in fresh water and three in salty water for 30 minutes. Then we measured each strip again.

Results: The strips in fresh water grew by an average of 2 mm. The strips in salt water shrank by an average of 4 mm and felt floppy.

Conclusion: Water moved out of the potato cells in salt water by osmosis, which made them shrink. Water moved into the cells in fresh water. Next time I would use more strips and measure the mass as well as the length.`,
    fixes: [],
  },
};

export const leoWriting: Record<string, Essay> = {
  'hw-en5-1': {
    text: `My favourite place is the park near my house. It has a big slide that is very fast and a tree that is good for climbing. In summer the grass is soft and green and in winter it is muddy.

I go there with my dad on saturdays and we play soccer. Sometimes we see ducks in the pond and we give them peas. I like the park because it is fun and I can run around alot.`,
    fixes: [
      ['saturdays', 'Saturdays'],
      ['alot', 'a lot'],
      ['soft and green and in winter', 'soft and green, and in winter'],
    ],
  },
  'hw-en5-2': {
    text: `I read "The Secret of Willow Creek". It is about a girl called Pip who finds a map in her grandpas shed. The map leads to a hidden cave by the creek.

I liked this book because it was exciting and there were lots of clues. My favourite part was when Pip and her dog get stuck in the cave and have to find another way out.

I would give this book 4 stars because the ending was a bit to quick. I think kids who like adventures would enjoy it.`,
    fixes: [
      ['grandpas shed', "grandpa's shed"],
      ['a bit to quick', 'a bit too quick'],
    ],
  },
};

/* Other students' writing: a few variants per task, chosen by name */
export const variants: Record<string, Essay[]> = {
  'hw-en8-1': [
    {
      text: `Imagine coming home after six hours of school only to face another three hours of work. Homework should be banned for students under fourteen. Research shows that young students get very little benefit from homework, and it can cause stress and arguments at home. Families deserve time together in the evenings.

Without homework, students could play sport, read for fun, learn an instrument or simply rest. These activities build skills that worksheets never will. Teachers could use class time better instead of sending unfinished work home. It's time to give students there evenings back.`,
      fixes: [['there evenings', 'their evenings']],
    },
    {
      text: `Homework is important and it should stay. It helps students practise what they learn, it shows parents what their child is studying, and it prepares us for high school and university where nobody will remind you to study. If we banned homework, many students would forget what they learnt by the next lesson.

However homework should be fair. It should not take more than an hour, and teachers should talk to each other so that every subject doesn't set a big task on the same night. With these changes, homework would be useful instead of stressful.`,
      fixes: [['However homework', 'However, homework']],
    },
  ],
  'hw-en8-2': [
    {
      text: `The beach at Shelly Bay is my favourite place. In the morning the sand is cold and hard, and the water is as flat as a mirror. Seagulls stand in a line like they are waiting for a bus.

Later the sun comes out and the beach fills with umbrellas of every colour, and the air smells of sunscreen and hot chips. I like to sit on the rocks at the end and watch the waves crash and fizz. When the sun goes down, everything turns orange and pink. Its the place where I feel most calm.`,
      fixes: [['Its the place', "It's the place"]],
    },
    {
      text: `The library at my school is quiet in a way that feels alive. Pages whisper when someone turns them, and the old air conditioner hums like a sleepy bee. Light falls through the tall windows in long gold stripes, and dust floats in them like tiny planets.

The beanbags in the corner have sunk into the shape of a hundred readers. I always choose the blue one because it smells like rain and old paper. When the bell rings the spell breaks, but for forty minutes the library belongs to me.`,
      fixes: [['When the bell rings the spell', 'When the bell rings, the spell']],
    },
    {
      text: `My uncle's garage is crowded with tools, bikes and boxes that nobody has opened in years. It smells of oil and cut grass. A radio on the shelf plays old songs and my uncle sings along badly.

There is a workbench covered in scratches and every scratch has a story. We fixed my first bike there, and he let me use the drill even though mum said not too. The garage is messy and loud but it's where I learnt that broken things can be fixed.`,
      fixes: [
        ['mum said not too', 'Mum said not to'],
        ['messy and loud but', 'messy and loud, but'],
      ],
    },
  ],
  'hw-en8-3': [
    {
      text: `Mr Feld owns the corner shop on our street. He is a small man with enormous eyebrows that move when he talks, like two grey caterpillars having an argument.

He never smiles, but he always slips an extra lolly into the bag when he thinks your not looking. He counts change slowly, coin by coin, and he knows the name of every dog on the street. Once, when it rained, he lent me his umbrella and refused to take it back.`,
      fixes: [["your not looking", "you're not looking"]],
    },
    {
      text: `My sister Layla is fifteen and she is always busy. She walks fast, talks fast and eats fast, and her phone buzzes so often that it sounds like a beehive in her pocket.

She acts like she doesnt care about anything, but when I was sick she stayed up all night reading to me. She keeps a list of goals on her mirror written in purple pen. The top one says "Be brave."`,
      fixes: [['doesnt', "doesn't"]],
    },
    {
      text: `The bus driver on route 609 has a voice like gravel and a laugh that fills the whole bus. He wears the same faded cap every day. He says "Morning, champion" to everyone, even the grumpy old men.

When a kid runs for the bus he always waits, even if he is running late. I think he is the kindest person I've never really met.`,
      fixes: [['When a kid runs for the bus he', 'When a kid runs for the bus, he']],
    },
  ],
  'hw-en8-4': [
    {
      text: `Nobody in our street believed me when I said there was a door in the old fig tree. "Trees don't have doors," my brother said, rolling his eyes.

But every morning on the way to school I saw it: a small green door, no taller than my knee, with a round window the size of a coin. One morning the window was glowing. I knelt down and knocked twice. For a long moment nothing happened. Then, very slowly, the door swung open, and a smell of cinnamon and woodsmoke drifted out.`,
      fixes: [],
    },
    {
      text: `The door was not there yesterday. I am sure of that because I walk past the empty block on Henley Street every day and there is only grass, a shopping trolley and a sign that says FOR SALE.

Today, right in the middle of the grass, stands a door in a frame, with no house around it. It is red, the paint is peeling and there is a number on it: 13. I walk all the way round it. From the back it is just a door. From the front, through the keyhole, I can see a beach.`,
      fixes: [['I am sure of that because', 'I am sure of that, because']],
    },
  ],
  'hw-ma8-1': [
    {
      text: `To find the best buy I worked out the price for 100 g of each pack. Pack A: $4.00 ÷ 5 = $0.80. Pack B: $5.25 ÷ 7.5 = $0.70. Pack B is cheaper per 100 g so it is the best buy.`,
      fixes: [],
    },
  ],
  'hw-sc8-1': [
    {
      text: `Aim: To see what salt water does to potato.

Method: We put potato in salt water and normal water and waited.

Results: The salt water ones got smaller.

Conclusion: Salt water makes potato cells lose water.`,
      fixes: [],
    },
  ],
  'hw-en5-1': [
    {
      text: `My favourite place is my nans house. She has a cat called Biscuit who sleeps on the heater. Her house always smells like cake. We play cards at the kitchen table and she always wins. I like her house because it is cosy and warm.`,
      fixes: [['nans house', "nan's house"]],
    },
    {
      text: `My favourite place is the pool. The water is cold at first but then it feels nice. I like jumping off the edge and doing handstands. The lifeguard blows a whistle when people run. After swimming we get a icy pole from the kiosk.`,
      fixes: [['a icy pole', 'an icy pole']],
    },
  ],
  'hw-en5-2': [
    {
      text: `I read "Rocket Dog". It is about a dog who builds a rocket to go to the moon. It was very funny. My favourite part was when the rocket landed in a swimming pool. I give it 5 stars because I laughed the whole time.`,
      fixes: [],
    },
    {
      text: `The book I read was "The Clockwork Garden". A boy named Theo finds a garden where all the flowers are made of metal. I liked the pictures and the mystery but some parts were confusing. I would give it 3 stars. It is good for people who like puzzles.`,
      fixes: [['the mystery but', 'the mystery, but']],
    },
  ],
  'hw-en5-3': [
    {
      text: `Dear Principal, I think we should have a longer lunch because we don't have enough time to eat and play.`,
      fixes: [],
    },
  ],
  'hw-en10-1': [
    {
      text: `In Macbeth, Shakespeare presents power as something that corrupts those who seize it unlawfully. At the start of the play Macbeth is a loyal soldier, praised as "brave Macbeth", yet the witches' prophecy awakens a "vaulting ambition" that overrides his conscience. Once he murders Duncan, power does not bring him security; instead it isolates him. He orders the deaths of Banquo and Macduff's family, each act more desperate then the last.

Lady Macbeth is equally changed. Her early command to "unsex me here" shows her rejecting the expectations placed on women in Jacobean society, but by Act 5 she is sleepwalking, unable to wash away the imagined blood. Shakespeare suggests that power gained through violence destroys the mind as well as the kingdom.

Ultimately the play reassures its original audience, which included King James, that rightful order will return. Malcolm's coronation restores legitimate power, and Macbeth is remembered only as a "dead butcher".`,
      fixes: [['more desperate then the last', 'more desperate than the last']],
    },
    {
      text: `Power in Macbeth is shown as dangerous. Macbeth wants to be king after he hears the witches and he kills Duncan to get the crown. After this he can't sleep and he sees a ghost at the banquet. This shows that having power makes him feel guilty and paranoid.

Lady Macbeth also wants power, she tells Macbeth to "look like th' innocent flower, but be the serpent under't". Later she dies. Shakespeare is showing that people who take power the wrong way will be punished. This would of been important to the audience at the time because they believed the king was chosen by God.`,
      fixes: [
        ['also wants power, she tells', 'also wants power; she tells'],
        ['would of been', 'would have been'],
      ],
    },
    {
      text: `Shakespeare explores power through the contrast between Duncan, Macbeth and Malcolm. Duncan's power is generous: he rewards loyalty and speaks of "planting" Macbeth so he can grow. Macbeth's power, by contrast, is built on fear.

The repeated imagery of blood and darkness, from "stars, hide your fires" to "blood will have blood", shows a reign that must keep killing to survive. Malcolm, who tests Macduff before trusting him, represents a wiser and more careful kind of power. By the end the audience sees that true authority depends on legitimacy and trust, not on force.`,
      fixes: [],
    },
  ],
  'hw-en10-2': [
    {
      text: `Both "Harbour, Early" and "Night Shift" explore loneliness in the city, but they treat it differently. "Harbour, Early" finds hope in small details, describing lit windows as "small yellow promises", while "Night Shift" presents the city as cold and mechanical. The first poem's gentle rhythm contrasts with the second's short, broken lines.`,
      fixes: [],
    },
    {
      text: `The two poems are similar because they are both about the city at a quiet time. In the first poem the speaker is thinking about someone they miss. In the second poem the speaker is tired from work. I think the first poem is more hopeful because of the yellow windows.`,
      fixes: [],
    },
  ],
};

/* Feedback written by tutors */
export const zaraFeedback: Record<string, string> = {
  'hw-en8-1': `A clear, balanced argument, Zara. Opening with a rhetorical question pulls the reader in, and the survey detail gives your second paragraph real weight. Your rebuttal of the "responsibility" argument is the strongest part of the piece.

Next step: end with a sharper call to action. "Then students would actually want to do it" is a good idea; make it ring. Check "a lot" (two words) and the semicolon before "however" in the correction.`,
  'hw-en8-2': `Zara, this is a vivid, warm piece. Your sensory details carry the reader straight into the kitchen: cardamom and burnt toast in the first line is a brilliant hook, and the kettle "like a train coming into a station" works because it adds sound and movement. Your ending loops back to the opening images, which gives the piece a satisfying shape.

To lift it further: watch "its" and "it's" (see the correction), and try one or two less familiar comparisons. "Like a quiet storm" is a lovely contradiction; build more images like that one.`,
  'hw-sc8-1': `Clear, well-organised report. Your conclusion names osmosis correctly. To improve, explain why water moves (from higher to lower water concentration) and set out your results in a table.`,
};

export const leoFeedback: Record<string, string> = {
  'hw-en5-1': `Leo, you chose a great place, and your reader can picture the slide, the climbing tree and the ducks. Using summer and winter to show how the park changes is a clever idea.

Next time, add a describing word or two to each thing you mention: what colour is the slide? What sound do the ducks make? Check capital letters for days of the week.`,
};

export const feedbackPool: string[] = [
  `A confident piece with a clear sense of purpose. Your strongest moments come when you slow down and add detail, so do more of that. Check the correction for a few punctuation fixes.`,
  `Good effort. Your ideas are clear, but some sentences run on: read your work aloud and add a full stop where you pause for breath. See the correction for examples.`,
  `Lovely work. Your word choices are precise and your ending lands well. Next step: vary how your sentences begin.`,
  `You answer the task directly and stay on topic throughout. To move up a level, back each point with a specific example or quotation, then explain it in your own words.`,
];

export const aiSample = {
  feedback: `Strengths: a clear focus on one person and a memorable comparison in the opening lines. The reader gets a strong first impression.

Next steps: add one moment where the character acts, so the reader sees their kindness instead of being told about it. Check "your" and "you're".`,
};
