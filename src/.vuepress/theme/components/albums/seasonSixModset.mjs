// Reader-facing notes for the current CBRX Season 6 preset in CBRX-S6.
export const modGroups = [
  {
    id: 'combat',
    title: 'Game Rules and Combat',
    mods: [
      {
        name: 'Various Mod Components v94',
        brief: 'The bundled DLL supports 62 major-civilization slots and supplies the engine features behind larger CPU only games and many mod effects.',
      },
      {
        name: 'Unit Limits',
        brief: 'Caps new military training by domain and unit class as empires grow. Existing units stay in play, and civilians are exempt.',
      },
      {
        name: 'Global – Capture Great People',
        brief: 'Capturing a Great Person can claim the unit or award a one-time benefit to the captor or capturing unit, depending on the Great Person class.',
      },
    ],
    changes: [
      ['Flavors and Biases', 'Leaders put more weight on war, expansion, attack, and defense. Island settling thresholds change, cities need 3 population to train Settlers, and uprisings require 8 cities.'],
      ['Conquest and Air Capacity', 'Captured cities retain more population and buildings. Cities hold 4 aircraft by default, and the nuclear city destruction threshold is 3 population.'],
      ['Naval Movement and Blockades', 'Forts and Citadels can serve as canals. Allied warships can screen a port approach, and embarked combat units blockade their own tile and adjacent tiles.'],
      ['Embarkation and Open Borders', 'Optics lets eligible land units embark. Scouts and submarines can enter rival territory without Open Borders.'],
      ['Military Unit Changes', 'Helicopters, Hovertanks, and Nexii can cross water directly. Carriers heal and make ranged attacks. General rebalancing of numbers throughout the military unit roster.'],
      ['Early City Gifts', 'Before turn 100, a city transferred outside conquest is returned if the donor has fewer than 4 cities left or the capitals are at least 15 tiles apart.'],
      ['Razing and Refugees', 'Empires stop razing once they have positive excess happiness. A razed city can send one resident to its former owner’s nearest surviving city, once per 10 turns for each displaced civilization.'],
      ['Total War', 'When enabled, living civilizations are locked in war and Holy War recruitment pauses. Switching Total War off releases the peace locks.'],
    ],
  },
  {
    id: 'technology',
    title: 'Technology and Terrain',
    mods: [
      {
        name: 'CBRX Tech Tree',
        brief: 'Combines Enlightenment Era, Future Worlds, and Rise to Power technologies into one research tree with shared prerequisites, era transitions, and unlocks.',
      },
      {
        name: 'Enlightenment Era',
        brief: 'Adds an era between the Renaissance and Industrial Era, with new buildings, wonders, and military upgrades such as Line Infantry.',
      },
      {
        name: 'Future Worlds Lite',
        brief: 'Extends the late game with near-future research, buildings, and wonders, plus combat units such as Hovertanks, Nexii, and Supercarriers.',
        rules: [
          ['Development Paths', 'Pholus Mutagen versus Mnemosyne Facility and Jurassic Park versus Skynet are two independent choices. Each wonder opens different future units or buildings.'],
        ],
      },
      {
        name: 'Lungora’s Islands',
        brief: 'Adds five small island shapes to coastal or ocean tiles. These map features provide Food and Production while still allowing ships through.',
      },
      {
        name: 'Lungora’s Taigas',
        brief: 'Adds boreal forest to tundra. Taiga can host Deer, benefits from forest bonuses, and supports Lumber Mills and normal forest clearing.',
      },
    ],
    changes: [
      ['Research Pace', 'Research costs 4× and Faith costs 3× their base amounts.'],
      ['City Spacing and Reach', 'Cities must be at least 3 tiles apart and can work or buy tiles up to 4 tiles away.'],
      ['Early Sea Connections', 'Lighthouses and Harbors connect eligible coastal cities to the capital before The Wheel. Roads still require The Wheel.'],
      ['Jungle and Archaeology', 'Clearing jungle gives three quarters of forest clearing production. Archaeologists and ordinary dig site generation are disabled.'],
      ['Strategic Resources', 'Most early units can train without their former strategic resources while late units retain their resource requirements. Connected deposits can still add 5 production each to eligible city.'],
      ['Uranium Reserve', 'Each living major civilization receives 10 uranium from a hidden reserve that follows its current capital.'],
      ['Future Tech Rewards', 'Each completion can grant up to 10 Hovertanks, XCOM Squads, or Battlesuits per living civilization on the researching team. Training requirements, unit limits, and space determine what can spawn.'],
    ],
  },
  {
    id: 'politics',
    title: 'Politics, Economy, and Wonders',
    mods: [
      {
        name: 'JFD’s Rise to Power',
        brief: 'Adds political identities, Dark Ages, leader epithets, Neutrality, and government wonders. The CBRX edition combines the original modules into one package.',
        rules: [
          ['Politics', 'Governments and factions describe a civilization’s politics. The courts and wonders themselves supply the gameplay effects.'],
          ['Dark Ages', 'Two turns of negative happiness with no Golden Age progress trigger slower growth and faster Great Person generation. Recovery to nonnegative happiness or a Golden Age ends the effect.'],
          ['Leader Epithets', 'Deeds compete for titles within each era. A leader’s first title pays a reward, and landmark deeds such as retaking and holding an original capital can replace an earlier title.'],
          ['Neutrality and Wonders', 'Neutrality adds ideology tenets. Historical government wonders and future flagships have separate limits and grant direct benefits.'],
        ],
      },
      {
        name: 'JFD’s Workforces',
        brief: 'Workers build most improvements instantly by spending charges. Roads, railroads, repairs, and feature clearing still take turns.',
      },
      {
        name: 'CBRX Wonders',
        brief: 'Adds 18 world wonders, including Paro Taktsang and the Gate of the Sun, and rebalances some existing wonders.',
      },
      {
        name: 'More Luxuries',
        brief: 'Adds more map luxuries and adjusts where resources appear, giving civilizations more variety in local resources and trade goods.',
      },
      {
        name: 'Additional Great People',
        brief: 'Adds 3,325 selectable Great Person names in the Season Six preset.',
      },
    ],
    changes: [
      ['Diplomacy and Economy', 'Trade deals last 45 turns and peace treaties last 15. The preset also adjusts inflation.'],
      ['Honor and Piety', 'Both policy trees open in the Classical Era. Honor strengthens military bonuses and Professional Army halves upgrade costs. Piety increases Faith and improves religious buildings and Holy Sites.'],
    ],
  },
  {
    id: 'religion',
    title: 'Religions and Beliefs',
    mods: [
      {
        name: 'CBRX Religion Expansion',
        brief: 'Expands and rebalances the belief pool to 162 choices across Pantheons, Founder, Follower, Enhancer, and Reformation beliefs.',
      },
      {
        name: 'Historical Religions Complete (CBRX Remastered)',
        brief: 'Combines Tomatekh’s expanded historical religion catalogue with remastered names, artwork, and Civilopedia entries.',
      },
      {
        name: 'Backup Religion Choices',
        brief: 'Lets the season set a civilization’s first-choice faith and ordered alternatives so it can found a suitable religion when its preferred one is taken.',
      },
      {
        name: 'Lungora’s Religions',
        brief: 'Adds 16 religions, from Askseri Buga to Zunism, to the set of faiths available to found.',
      },
      {
        name: 'Grant’s Heathen Religions',
        brief: 'Adds 32 traditional and historical religions to the founding catalogue, including traditions that survive today.',
      },
      {
        name: 'Homusubi’s Japanese Religions',
        brief: 'Adds 14 religions, sects, and denominations from the Japanese archipelago.',
      },
      {
        name: 'Orangechrisy’s California Religions',
        brief: 'Adds Indigenous Californian and neighboring traditions to the religion catalogue, including Kuksu, the Datura Cult, and Waashat.',
      },
      {
        name: 'Australian Religions',
        brief: 'Adds Aboriginal Dreaming traditions and some modern Australian Christian denominations to the founding catalogue.',
      },
    ],
    changes: [
      ['Religion and Conversion', 'Standard through Huge worlds support up to 18 active religions. The preset adjusts religious unit costs and local pressure, gives Settlers a religion, and lets religious buildings affect resistance to conversion.'],
      ['Holy Cities and Holy Wars', 'Piety can transfer founder benefits to a civilization that follows the religion in its capital and owns the Holy City. Holy Wars can draw in nearby followers within 10 tiles, or 15 with Piety.'],
    ],
  },
  {
    id: 'setup',
    title: 'Setup, Observation, and Visuals',
    mods: [
      {
        name: 'Really Advanced Setup',
        brief: 'Sets up the roster, teams, and true starts. The game starts in the Ancient Era on Deity with a Babylon observer, Domination victory, and Complete Kills. There are no city-states or barbarians.',
      },
      {
        name: 'Ingame Editor',
        brief: 'Lets the showrunner inspect tiles, cities, and civilizations, edit the game when needed, and manage Total War with a checkpoint before major changes.',
      },
      {
        name: 'JFD’s AI Observer Interface',
        brief: 'Gives the observer a dashboard for switching the civilization in view and checking its statistics, diplomacy, and politics as CPU turns play out.',
      },
      {
        name: 'InfoAddict',
        brief: 'Records civilization statistics, diplomacy, and empire history. The observer can compare two turns, track survivors, and see where wars and alliances stand.',
      },
      {
        name: 'Notification Logger',
        brief: 'Archives the observer’s notifications and world events, including conquests and eliminations, for turn-by-turn review and export.',
      },
      {
        name: 'UI – Religion Spread',
        brief: 'Adds a map of religion spread and follower totals to the in-game Religion Overview.',
      },
      {
        name: 'TableSaverLoader Helper',
        brief: 'Keeps scripted mod state available across saves and reloads.',
      },
      {
        name: 'Single Unit Graphics',
        brief: 'Shows each unit as one model. Former multi-model formations get larger models for readability, while most single model units keep their original scale.',
      },
    ],
    changes: [
      ['Scenario Starts', 'The CBR scenario sets true starts and map edits. It grants six starting techs, a Worker, and two Archers.'],
      ['Observer Display', 'Floating damage and healing numbers are hidden.'],
    ],
  },
];
