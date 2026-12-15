// Editorial shortlists from the Season 5 albums. Keep the IDs independent of copy and list order.
const stories = [
  ['mary-grace', 'The Boar and the Unicorn', 'Mary and Grace try to make a marriage work across a border full of citadels.', ['Scotland', 'Umhaill']],
  ['music', 'The War of Music', 'Biggie and Tupac go from sworn rivals to a very reluctant rap duo.', ['Xavante', 'Yanomami']],
  ['cebu', 'Cebu’s main character energy', 'Humabon takes the Pacific by storm. Can even a world embargo stop him?', ['Cebu']],
  ['potential', 'Potential Civ', 'Green Ukraine looks ready to take over Siberia. Maybe next turn.', ['Green Ukraine', 'Itelmen']],
  ['outback', 'Lost in the Outback', 'A wandering settler tells Hotu Matu’a about Uluru. Even a trip to the submarine can’t shake his dream of seeing it.', ['Rapa Nui']],
  ['polynesia', 'The scramble for Polynesia', 'Caral and Chono take their South American rivalry island hopping.', ['Caral', 'Chono']],
  ['bjarmia', 'From Neutrality to Bjagnarok', 'The Bjarmians embrace neutrality, then give Kalmar and Scythia plenty to worry about.', ['Bjarmians', 'Kalmar Union', 'Scythia']],
  ['wallachia', 'Vlad’s empty treasury', 'Wallachia keeps an army in the field and Câmpulung standing on a budget of zero.', ['Wallachia']],
  ['andaman', 'The Andaman merry-go-round', 'Mysore, Bangladesh and Lanfang take turns flying their flags over the islands.', ['Mysore', 'Bangladesh', 'Lanfang']],
  ['ket', 'Ket’s revolving door', 'In Total War, Ket keeps bringing dead neighbours back to buy a little more time.', ['Ket', 'Rouran', 'Qara-Khitai']],
  ['karachi', 'From Karachi to the first nukes', 'Every rematch between Mysore and Pakistan raises the stakes.', ['Mysore', 'Pakistan']],
  ['australia', 'A new power Down Under', 'New South Wales survives a shaky start to challenge the Pacific powers.', ['New South Wales', 'Bunuba', 'Lanfang']],
  ['seychelles', 'Out of the islands', 'Seychelles turns a foothold on the mainland into a march across Africa.', ['Seychelles', 'Luba', 'Herero']],
  ['coast', 'One very long coastline', 'The Tlingit string cities down the Pacific coast and close in on Pomo.', ['Tlingit', 'Pomo']],
  ['teo', 'The road to Tyre', 'Teotihuacan goes from collecting gifted cities in the Americas to a second life in Tyre.', ['Teotihuacan']],
  ['pegu', 'Pegu’s grand projects', 'An expedition to Siberia, a city given away and a wonder to show for it all.', ['Pegu']],

  // References after each new entry are episode.scene in the Season 5 albums.
  ['pesedjet', 'The gospel of Set', 'From the streets of Avaris, Hyksos spreads Pesedjet to 133 cities and makes it the world’s largest religion.', ['Hyksos']], // 1.56, 16.24, 22.54
  ['red-sea', 'The bully of the Red Sea', 'Phoenicia lets Ma’in build the cities, then takes them. Even with Pakistan at his gates, Hiram comes back for Qarnawu.', ['Phoenicia', "Ma'in", 'Pakistan']], // 4.21, 12.56, 27.6, 27.17
  ['wife-guy', 'Eannatum the Wife Guy', 'What starts as a running joke about Sumer’s king ends with two people holding hands as Nibru falls.', ['Sumer']], // 7.33, 10.72, 19.88, 23.59
  ['diplomats', 'The Tang School of Diplomacy', 'Taizong’s diplomats talk their neighbours out of entire cities. The hit musicals practically write themselves.', ['Tang', 'Rouran', 'Yunnan']], // 4.42, 4.68, 26.30
  ['sho-shin', 'First to die. Twice.', 'Sho Shin returns from a room with 63 chairs, only to find the cylinder forming an anti-zombie coalition.', ['Ryukyu', 'Tang', 'Cebu']], // 8.71, 10.60, 11.19
  ['maravi', 'Everyone hates Maravi', 'Maravi’s neighbours pile into the war, and somehow it’s Herero scrambling to defend Otjikune.', ['Maravi', 'Herero', 'Ethiopia']], // 6.21, 6.50, 6.86, 7.47
  ['amina', 'Amina never forgets', 'Three wars and a retreat to Lake Chad later, Zazzau finally takes Gondar and Mek’ele from Ethiopia.', ['Zazzau', 'Ethiopia', 'Luba']], // 23.26, 28.31
  ['mutiny', 'Where is the navy?', 'General Guifang begs Lanfang’s admirals to save Java. It takes a mutiny to get the fleet moving.', ['Lanfang', 'New South Wales']], // 24.38, 25.87, 26.86
  ['host', 'The host that wouldn’t quit', 'Lanfang loses every last city and still hosts the United Nations aboard its last ship.', ['Lanfang']], // 22.50, 27.59, 29.63, 34.10
  ['ravenna', 'A tale of two popes', 'The Hanseatic League takes Ravenna from Julius and inherits his cheese stash, his guards and his predicament.', ['Papal States', 'Hanseatic League']], // 27.10, 33.77, 34.23, 37.71
  ['ebahamo', 'Somebody else’s escape plan', 'Karankawa builds a refuge on the far side of Greenland. It works perfectly for Onondaga.', ['Karankawa', 'Onondaga']], // 12.70, 28.30, 34.21, 38.78
  ['sheehays', 'The sins of Old Sheehays', 'Susquehannock leaves its oldest ally to face Pontiac alone. Guess who’s next?', ['Susquehannock', 'Onondaga', 'Anishinaabe']], // 33.80, 34.6, 35.21
  ['kunming', 'The walls of Kunming', 'Tang gives up on cracking Long Yun’s fortress. New South Wales gets to the gates and signs a peace deal.', ['Yunnan', 'Tang', 'New South Wales']], // 16.62, 17.41, 31.42
  ['peacekeepers', 'The Umhaill Peacekeeping Front', 'Grace’s peacekeepers protest Scythian tanks, win an embargo and regroup just in time to try it all again.', ['Umhaill', 'Scythia']], // 35.08, 35.14, 35.49
  ['resettlement', 'Bring in the settlers', 'Chono and Yanomami bomb their border towns off the map, then race to settle the same land all over again.', ['Chono', 'Yanomami']], // 39.39, 40.26, 41.6
];

const rivalries = [
  ['Anishinaabe', 'Onondaga'],
  ['Anishinaabe', 'Susquehannock'],
  ['Anishinaabe', 'Tlingit'],
  ['Aures', 'Papal States'],
  ['Aures', 'Wassoulou'],
  ['Aures', 'Zazzau'],
  ['Bactria', 'Qara-Khitai'],
  ['Bangladesh', 'Mysore'],
  ['Bjarmians', 'Estonia'],
  ['Bjarmians', 'Kalmar Union'],
  ['Bjarmians', 'Scythia'],
  ['Bjarmians', 'Vyatka'],
  ['Bunuba', 'Lanfang'],
  ['Bunuba', 'New South Wales'],
  ['Caral', 'Chono'],
  ['Caral', 'Teotihuacan'],
  ['Caral', 'Xavante'],
  ['Caral', 'Yanomami'],
  ['Cebu', 'Ryukyu'],
  ['Cebu', 'Tang'],
  ['Cebu', 'Ternate'],
  ['Chono', 'Yanomami'],
  ['Circassia', 'Pakistan'],
  ['Estonia', 'Hanseatic League'],
  ['Estonia', 'Kalmar Union'],
  ['Ethiopia', 'Zazzau'],
  ['France', 'Portugal'],
  ['Green Ukraine', 'Itelmen'],
  ['Guaycuru', 'Potiguara'],
  ['Hanseatic League', 'Kalmar Union'],
  ['Herero', 'Luba'],
  ['Herero', 'Maravi'],
  ['Herero', 'Seychelles'],
  ['Hyksos', 'Luba'],
  ['Itelmen', 'Japan'],
  ['Karankawa', 'Onondaga'],
  ['Ket', 'Rouran'],
  ['Ket', 'Tang'],
  ['Kipchaks', 'Vyatka'],
  ['Lanfang', 'New South Wales'],
  ['Luba', 'Seychelles'],
  ["Ma'in", 'Phoenicia'],
  ['Mysore', 'Pakistan'],
  ['New South Wales', 'Tang'],
  ['Pomo', 'Tlingit'],
  ['Portugal', 'Zazzau'],
  ['Potiguara', 'Xavante'],
  ['Ryukyu', 'Tang'],
  ['Scotland', 'Umhaill'],
  ['Scythia', 'Vyatka'],
  ['Seychelles', 'Sumer'],
  ['Tang', 'Yunnan'],
  ['Teotihuacan', 'Tlingit'],
  ['Wassoulou', 'Zazzau'],
  ['Xaragua', 'Yanomami'],
  ['Xavante', 'Yanomami'],
];

export function communityPicks(civs) {
  const ids = new Map(Object.entries(civs).map(([id, civ]) => [civ.name, id]));
  const participants = names => names.map(name => civs[ids.get(name)]);
  const story = Object.fromEntries(stories.map(([id, name, leader, names]) => [
    'story-' + id, { name, leader, participants: participants(names) },
  ]));
  const rivalry = Object.fromEntries(rivalries.map(names => {
    const pair = participants(names);
    const id = names.map(name => ids.get(name)).sort().join('-vs-');
    return [id, { name: names.join(' vs. '), leader: pair.map(c => c?.leader).join(' · '), participants: pair }];
  }));
  return { story, rivalry };
}
