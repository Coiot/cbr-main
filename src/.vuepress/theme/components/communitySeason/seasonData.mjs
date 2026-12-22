// The 37 survivors entering Episode 35, in PR 34 order. Use PR 33 for the
// opening trend, then PR 34–36 for scoring. Prices stay fixed across transfers.
export const field = [
  ['New South Wales', 41, 5, 1, [1,1,1], "John Macarthur"],
  ['Tang', 33, 8, 2, [2,2,3], "Taizong"],
  ['Pakistan', 28, 6, 3, [3,4,4], "Muhammad Ali Jinnah"],
  ['Yanomami', 52, 6, 5, [4,3,2], "Davi Kopenawa"],
  ['Seychelles', 20, 5, 6, [5,5,5], "France-Albert Rene"],
  ['Tlingit', 43, 5, 4, [6,6,6], "Sheiyksh I"],
  ['Anishinaabe', 44, 1, 8, [7,8,7], "Pontiac"],
  ['Japan', 35, 5, 9, [8,9,10], "Toyotomi Hideyoshi"],
  ['Chono', 55, 3, 7, [9,11,11], "Martin Olleta"],
  ['Aures', 16, 4, 10, [10,10,8], "Dihya"],
  ['Bjarmia', 3, 1, 11, [11,7,9], "Harekr"],
  ['Rouran', 26, 4, 16, [12,12,12], "Yujilulu Mugulu"],
  ['Susquehannock', 46, 7, 12, [13,14,14], "Old Sheehays"],
  ['Scythia', 10, 6, 15, [14,13,13], "Ateas"],
  ['Itelmen', 31, 2, 14, [15,15,15], "Harchin"],
  ['Ket', 25, 2, 13, [16,18,16], "Olgit"],
  ['Scotland', 1, 3, 17, [17,17,17], "Mary I"],
  ['France', 5, 5, 18, [18,16,18], "Maximillien Robespierre"],
  ['Bangladesh', 29, 1, 19, [19,19,20], "Sheikh Mujibur Rahman"],
  ['Cebu', 39, 2, 21, [20,20,22], "Humabon"],
  ['Zazzau', 18, 8, 25, [21,24,26], "Amina"],
  ['Portugal', 4, 6, 22, [22,22,19], "Joao II"],
  ['Kalmar Union', 3, 5, 20, [23,36,null], "Margarethe I"],
  ['Qara Khitai', 27, 4, 24, [24,21,21], "Yelu Dashi"],
  ['Kipchaks', 25, 4, 26, [25,23,23], "Togortak"],
  ['Umhaill', 2, 5, 28, [26,25,30], "Grace O'Malley"],
  ['Circassia', 12, 4, 27, [27,27,25], "Ismail Berzeg"],
  ['Bactria', 24, 1, 29, [28,26,24], "Demetrius I"],
  ['Wallachia', 8, 10, 31, [29,33,32], "Vlad III Tepes"],
  ['Mysore', 30, 5, 30, [30,29,27], "Tipu Sultan"],
  ['Onondaga', 45, 5, 32, [31,28,28], "Tadodaho"],
  ['Herero', 22, 2, 23, [32,30,35], "Jacob Morenga"],
  ['Caral', 53, 4, 34, [33,31,29], "Capac"],
  ['Luba', 21, 6, 35, [34,37,null], "Illunga Sungu"],
  ['Yunnan', 34, 8, 36, [35,32,31], "Long Yun"],
  ['Karankawa', 47, 4, 37, [36,34,34], "Joseph Maria"],
  ['Hanseatic League', 6, 5, 33, [37,35,33], "Jurgen Wullenwever"],
].map(([name, region, slot, previousRank, ranks, leader]) => ({
  name, region, slot, previousRank, ranks, leader,
  cost: ranks[0] <= 6 ? 6 : ranks[0] <= 21 ? 4 : 2,
}));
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
      ['war', 'Bjarmia', 'Kalmar Union', 44], ['elimination', 'Seychelles', 'Luba', 55],
      ['capture', 'Bjarmia', 'Gothenburg', 71], ['elimination', 'Bjarmia', 'Kalmar Union', 71],
    ],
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
  },
];

export function living(index) {
  const gone = new Set(episodes.slice(0, index).flatMap(ep => ep.events.filter(e => e[0] === 'elimination').map(e => e[2])));
  return civs.filter(name => !gone.has(name));
}

// Rotation is fixed by episode. Everyone in a week sees the same question.
export const voteTopics = [
  { key: 'mvp', label: 'MVP', prompt: 'Who made the biggest impact this episode?' },
  { key: 'surprise', label: 'Biggest surprise', prompt: 'Who exceeded your expectations?' },
  { key: 'defense', label: 'Best defense', prompt: 'Who held their ground against the odds?' },
  { key: 'setback', label: 'Biggest setback', prompt: 'Who lost the most ground this episode?' },
];
export function polls(index) {
  // Include civilizations that fell during the episode.
  return [{ ...voteTopics[index % voteTopics.length], options: living(index) }];
}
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
