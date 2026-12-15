// The same normalization drives static routes, roster links and name searches.
export function normalizeName(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’‘ʼ']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
}

export function historyPath(edition, name) {
  return '/civilizations/' + edition + '/' + normalizeName(name).replaceAll(' ', '-') + '/';
}

// Historical spellings and abbreviations used in published albums.
export const aliases = {
  s1: {
    'Canton Pirates': ['Canton'], 'Holy Roman Empire': ['HRE'], Aztec: ['Aztecs'],
    'Czech Republic': ['Czechs', 'Czechia', 'Czech'], 'Khamug Khanate': ['Khamugs Khanate', 'Khamugs', 'Khamug'],
    Seljuqs: ['Seljuks', 'Seljuk'], Iroquois: ['Iroqouis'],
  },
  s2: {
    'Dutch East India Company': ['VOC'], 'Provisional All-Russian Government': ['PARG', 'PA-RG'],
    'Taiping Heavenly Kingdom': ['Taiping'], 'Three Affiliated Tribes': ['TAT'],
    'Quilombo dos Palmares': ['Palmares'], 'New Netherland': ['New Netherlands'],
    'Soviet Russia': ['USSR', 'Soviets'], 'Neutral Nation': ['Neutrals'], Wales: ['Cymru'],
    'Burkina Faso': ['Burkino Faso'], Marajoara: ['Marajora'], 'Teutonic Order': ['Teutons'],
    Anangu: ['Republic of Anangu', 'Republic of Amata'],
  },
  s3: { 'Great Ming': ['Ming'], 'Kyivan Rus\'': ['Kievan Rus'], America: ['USA', 'United States'],
    "The Kwakwaka'wakw": ['Kwak', 'Kwaks'], Qocho: ['Quocho'],
    'The Permians': ['Perm'], Castile: ['Castille'], 'Timor-Leste': ['Timor'] },
  s4: { 'Faroe Islands': ['Faroes', 'Faroe Island', 'Faroes Islands'], Ndongo: ['Ndongo-Matamba'],
    Goguryeo: ['Gogureyo'], Nivkh: ['Nivikh'], Latvia: ['Lativia'], Noongar: ['Noogar'],
    "Saba-D'mt": ['Saba'], 'Rio Grande': ['Big River'] },
  s5: { Bjarmians: ['Bjarmia'], 'Kalmar Union': ['Kalmar'], 'New South Wales': ['NSW'],
    'Papal States': ['Papal State', 'Papacy'], 'Hanseatic League': ['Hansa', 'Hanse'],
    Wassoulou: ['Wassalou'], Kipchaks: ['Kipchaps'], Onondaga: ['Onodaga'], Sumer: ['Sumeria'], Teotihuacan: ['Teo'] },
  mk2: { USA: ['United States', 'America'], USSR: ['Soviet Union', 'Soviets'] },
};
