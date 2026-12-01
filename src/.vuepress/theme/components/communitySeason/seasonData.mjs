// Selected Season 5 album highlights. Fantasy event points cover this published set.
// Rank columns are the actual overall places in the Episode 34, 35 and 36 PR albums.
export const field = [
  ['Tang', 33, 8, [2, 2, 3]], ['Pakistan', 28, 6, [3, 4, 4]],
  ['Yanomami', 52, 6, [4, 3, 2]], ['Seychelles', 20, 5, [5, 5, 5]],
  ['Anishinaabe', 44, 1, [7, 8, 7]], ['Bjarmia', 3, 1, [11, 7, 9]],
  ['Scythia', 10, 6, [14, 13, 13]], ['France', 5, 5, [18, 16, 18]],
  ['Portugal', 4, 6, [22, 22, 19]], ['Kalmar Union', 3, 5, [23, 36, null]],
  ['Wallachia', 8, 10, [29, 33, 32]], ['Herero', 22, 2, [32, 30, 35]],
].map(([name, region, slot, ranks], i) => ({ name, region, slot, ranks, cost: [6, 4, 2][Math.floor(i / 4)] }));
export const civs = field.map(civ => civ.name);
export const sceneLink = (ep, scene) => '/albums/s5/Episode' + ep + '/' + (scene ? '#scene-' + scene : '');
export const prLink = ep => '/albums/pr/s5pr' + ep + '/';
export const episodes = [
  {
    number: 35, title: 'Blunders and Breakthroughs', narrator: 'NopeCopter', scenes: 74, turn: 645,
    events: [
      ['capture', 'Kalmar Union', 'Rostock', 9], ['capture', 'Scythia', 'Rostock', 14],
      ['wonder', 'Tang', 'Shimizu Mega-Pyramid', 11], ['capture', 'Herero', 'Okakarara', 28],
      ['peace', 'Seychelles', 'Herero', 39], ['capture', 'Anishinaabe', 'Conestoga', 42],
      ['war', 'Bjarmia', 'Kalmar Union', 44], ['capture', 'Bjarmia', 'Gothenburg', 71],
      ['elimination', 'Bjarmia', 'Kalmar Union', 71],
    ],
    captureChoices: ['Rostock', 'Peshawar', 'Bogura'], attacker: 'Scythia',
    warChoices: ['Bjarmia / Kalmar Union', 'France / Tang', 'Pakistan / Portugal'],
    passages: [[11, 'Bass Champion Shop'], [23, 'Keep Calm and Carrier On'], [44, 'Bjagnarok!']],
    blunders: [[23, 'Carriers without planes'], [39, 'Herero signs away six cities'], [42, 'Conestoga left exposed']],
    bingo: { flip: 14, peace: 39, capital: 42, war: 44, wonder: 11, surrender: 39, elimination: 71, navy: 23, surprise: 44 },
  },
  {
    number: 36, title: 'Heads, Horrors, and Hopes', narrator: 'Shaggysnorlax', scenes: 68, turn: 710,
    events: [
      ['capture', 'Scythia', 'Fagaras', 6], ['wonder', 'Pakistan', 'Kalt Geymsla Data Haven', 10],
      ['capture', 'Portugal', 'Bissandugu', 12], ['capture', 'Portugal', 'Kerouane', 12],
      ['war', 'Bjarmia', 'France', 16], ['capture', 'France', 'Kiel', 16],
      ['capture', 'France', 'Schwerin', 17], ['capture', 'Portugal', 'Kajuru', 24],
      ['wonder', 'Anishinaabe', 'Skynet', 32], ['peace', 'Yanomami', 'Caral', 37],
      ['war', 'Yanomami', 'Umhaill', 48], ['elimination', 'Seychelles', 'Herero', 52],
      ['capture', 'Yanomami', 'Le Havre-Marat', 65],
    ],
    captureChoices: ['Gothenburg', 'Kajuru', 'Kerouane'], attacker: 'Portugal',
    warChoices: ['Bjarmia / France', 'Portugal / Tang', 'Yanomami / Umhaill'],
    passages: [[32, 'Anishinaabe builds Skynet'], [36, 'Infrastructure Week'], [65, 'Brittany Buckles']],
    blunders: [[7, 'Wallachia retreats to Campulung'], [16, 'Bjarmia leaves Kiel open'], [21, 'France runs short of air cover']],
    bingo: { flip: 17, peace: 37, capital: 50, war: 16, wonder: 32, surrender: 7, elimination: 52, borders: 36, prophecy: 51, navy: 65 },
  },
];

export function living(index) {
  const gone = new Set(episodes.slice(0, index).flatMap(ep => ep.events.filter(e => e[0] === 'elimination').map(e => e[2])));
  return civs.filter(name => !gone.has(name));
}

export function questions(index) {
  const ep = episodes[index];
  return [
    { key: 'elimination', label: 'Who loses their last stand?', options: [...living(index), 'Nobody'] },
    { key: 'capture', label: 'Which city will ' + ep.attacker + ' capture?', options: [...ep.captureChoices, 'None of these'] },
    { key: 'war', label: 'Who will declare war?', options: [...ep.warChoices, 'None of these'] },
    { key: 'rank', label: 'Who climbs furthest in the Power Rankings?', options: living(index) },
  ];
}
export function answers(index) {
  const ep = episodes[index], events = ep.events, rank = field.filter(c => living(index).includes(c.name));
  const gain = c => c.ranks[index] - (c.ranks[index + 1] ?? c.ranks[index]);
  const largest = Math.max(...rank.map(gain));
  const targets = events.filter(e => e[0] === 'capture' && e[1] === ep.attacker && ep.captureChoices.includes(e[2]));
  const wars = events.filter(e => e[0] === 'war' && ep.warChoices.includes(e[1] + ' / ' + e[2]));
  const choices = (values, fallback) => values.length ? values : [fallback];
  return {
    elimination: choices(events.filter(e => e[0] === 'elimination').map(e => e[2]), 'Nobody'),
    capture: choices(targets.map(e => e[2]), 'None of these'),
    war: choices(wars.map(e => e[1] + ' / ' + e[2]), 'None of these'),
    rank: rank.filter(c => gain(c) === largest).map(c => c.name),
  };
}
export function polls(index) {
  const ep = episodes[index];
  return [
    { key: 'mvp', label: 'Episode MVP', options: living(index) },
    { key: 'blunder', label: 'Biggest Blunder', options: ep.blunders.map(([n, text]) => text), scenes: ep.blunders },
    { key: 'narration', label: 'Best Narration', options: ep.passages.map(([n, text]) => text), scenes: ep.passages },
    { key: 'danger', label: 'Most Likely to Die', options: living(index + 1) },
  ];
}
export const squares = {
  flip: 'City flips back', peace: 'Peace deal', war: 'War declared', navy: 'Fleet in focus',
  capital: 'Capital captured', wonder: 'World wonder', elimination: 'Civilization eliminated', surrender: 'Cities for peace',
  prophecy: 'Narrator calls it', borders: 'Border gore', surprise: 'Surprise war', podium: 'PR podium changes',
};
// Full opening roster from the Season 5 Episode 0 Power Rankings.
export const competitors = ["Anishinaabe", "Aures", "Bactria", "Bangladesh", "Bjarmia", "Bunuba", "Caral", "Cebu", "Chono", "Circassia", "Estonia", "Ethiopia", "France", "Green Ukraine", "Guaycuru", "Hanseatic League", "Herero", "Hyksos", "Itelmen", "Japan", "Kalmar Union", "Karankawa", "Ket", "Kipchaks", "Lanfang", "Luba", "Maravi", "Ma’in", "Mysore", "New South Wales", "Onondaga", "Pakistan", "Papal States", "Pegu", "Phoenicia", "Pomo", "Ponca", "Portugal", "Potiguara", "Qara Khitai", "Rapa Nui", "Rouran", "Ryukyu", "Scotland", "Scythia", "Seychelles", "Sumer", "Susquehannock", "Tang", "Teotihuacan", "Ternate", "Tlingit", "Umhaill", "Vyatka", "Wallachia", "Wassoulou", "Xaragua", "Xavante", "Yanomami", "Yunnan", "Zazzau"];
export const awardCategories = [
  { key: 'war', title: 'Best War', seeds: [['Bjarmia vs. Kalmar Union', 35, 44], ['Bjarmia vs. France', 36, 16]] },
  { key: 'upset', title: 'Biggest Upset', seeds: [['The fall of Gothenburg', 35, 71], ['A transatlantic capture', 36, 65]] },
  { key: 'narrator', title: 'Best Narrator', seeds: [['NopeCopter', 35, 44], ['Shaggysnorlax', 36, 36]] },
  { key: 'comeback', title: 'Strongest Comeback', seeds: [['Scythia retakes Rostock', 35, 14], ['France retakes Schwerin', 36, 33]] },
  { key: 'favorite', title: 'Favorite Civilization', seeds: competitors.map(name => [name, 35, null]) },
];

// Local credited examples. Account IDs, including narrator bylines, are linked explicitly.
export const mapCredits = [
  { author: 'mapper', tile: '80,29', note: 'Terrain annotation' },
  { author: 'mapper', tile: '105,30', note: 'Coastal note' },
  { author: 'mapper', tile: '153,55', note: 'City ruins note' },
];
export const narrationCredits = [{ author: 'narrator', episode: 35, byline: 'NopeCopter' }];
