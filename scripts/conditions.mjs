export const CONDITIONS = {
  gravity: {
    kind: 'condition', id: 'gravity', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-arrows-down-to-line', color: '#E46F9C', ink: '#ffffff', glyph: '#FFE3EE',
    groundEveryone: true, jumpPenalty: 2,
    defaultDuration: 4, rules: ['ground', 'jump', 'duration']
  },
  ionDeluge: {
    kind: 'condition', id: 'ionDeluge', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-bolt-lightning', color: '#F6C343', ink: '#3a2f10', glyph: '#FFF6C4',
    convertType: { normal: 'electric' },
    defaultDuration: 0, rules: ['convert', 'duration']
  },
  mudSport: {
    kind: 'condition', id: 'mudSport', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-mound', color: '#C4A35A', ink: '#ffffff', glyph: '#5B4521',
    powerZero: ['electric'], noSuperEffectiveFrom: ['electric'],
    defaultDuration: 4, rules: ['power', 'se', 'duration']
  },
  waterSport: {
    kind: 'condition', id: 'waterSport', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-droplet', color: '#4A8FD0', ink: '#ffffff', glyph: '#DDF0FF',
    powerZero: ['fire'], noSuperEffectiveFrom: ['fire'],
    defaultDuration: 4, rules: ['power', 'se', 'duration']
  },
  trickRoom: {
    kind: 'condition', id: 'trickRoom', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-arrow-down-up-across-line', color: '#E46F9C', ink: '#ffffff', glyph: '#FFE3EE',
    invertInitiative: true,
    defaultDuration: 4, rules: ['order', 'duration']
  },
  wonderRoom: {
    kind: 'condition', id: 'wonderRoom', scope: 'battlefield', group: 'battlefield',
    icon: 'fa-solid fa-eye', color: '#D2669A', ink: '#ffffff', glyph: '#FFE3EE',
    swapDefense: true,
    defaultDuration: 4, rules: ['swap', 'optional', 'duration']
  },

  reflect: {
    kind: 'condition', id: 'reflect', scope: 'user', group: 'side',
    icon: 'fa-solid fa-shield-halved', color: '#E46F9C', ink: '#ffffff', glyph: '#FFE3EE',
    forceField: ['physical'],
    defaultDuration: 4, rules: ['field', 'duration']
  },
  lightScreen: {
    kind: 'condition', id: 'lightScreen', scope: 'user', group: 'side',
    icon: 'fa-solid fa-shield', color: '#EE8DB8', ink: '#4a2238', glyph: '#ffffff',
    forceField: ['special'],
    defaultDuration: 4, rules: ['field', 'duration']
  },
  auroraVeil: {
    kind: 'condition', id: 'auroraVeil', scope: 'user', group: 'side',
    icon: 'fa-solid fa-rainbow', color: '#4FC3DD', ink: '#10313A', glyph: '#ffffff',
    forceField: ['physical', 'special'], requiresWeather: ['hail', 'snow'],
    defaultDuration: 4, rules: ['field', 'weather', 'duration']
  },
  safeguard: {
    kind: 'condition', id: 'safeguard', scope: 'user', group: 'side',
    icon: 'fa-solid fa-shield-virus', color: '#A39E88', ink: '#ffffff', glyph: '#F4F1E6',
    blockAilments: { list: 'all' },
    defaultDuration: 4, rules: ['immune', 'remain', 'duration']
  },
  mist: {
    kind: 'condition', id: 'mist', scope: 'user', group: 'side',
    icon: 'fa-solid fa-eye-low-vision', color: '#59C6DE', ink: '#10313A', glyph: '#ffffff',
    blockStatDrops: true,
    defaultDuration: 4, rules: ['block', 'remain', 'duration']
  },
  luckyChant: {
    kind: 'condition', id: 'luckyChant', scope: 'user', group: 'side',
    icon: 'fa-solid fa-clover', color: '#A8A77A', ink: '#ffffff', glyph: '#F6F3D6',
    noCrits: true, freeRerolls: 1,
    defaultDuration: 4, rules: ['crit', 'reroll', 'duration']
  },
  tailwind: {
    kind: 'condition', id: 'tailwind', scope: 'user', group: 'side',
    icon: 'fa-solid fa-fan', color: '#8C9FD4', ink: '#ffffff', glyph: '#E9F7F2',
    dexterityBonus: 2,
    defaultDuration: 4, rules: ['dex', 'duration']
  },

  spikes: {
    kind: 'condition', id: 'spikes', scope: 'foe', group: 'hazard',
    icon: 'fa-solid fa-burst', color: '#C4A35A', ink: '#ffffff', glyph: '#5B4521',
    hazard: { damage: 1, damageType: null, groundedOnly: true },
    defaultDuration: 0, rules: ['hazard', 'effect', 'stack', 'ground']
  },
  stealthRock: {
    kind: 'condition', id: 'stealthRock', scope: 'foe', group: 'hazard',
    icon: 'fa-solid fa-gem', color: '#B09A62', ink: '#ffffff', glyph: '#F3E7C2',
    hazard: { damage: 1, damageType: 'rock' },
    defaultDuration: 0, rules: ['hazard', 'effect', 'stack']
  },
  stickyWeb: {
    kind: 'condition', id: 'stickyWeb', scope: 'foe', group: 'hazard',
    icon: 'fa-solid fa-spider', color: '#98AE36', ink: '#ffffff', glyph: '#F2F7DC',
    hazard: { statChange: { stat: 'dexterity', amount: -1 }, groundedOnly: true },
    defaultDuration: 0, rules: ['hazard', 'effect', 'ground']
  },
  toxicSpikes: {
    kind: 'condition', id: 'toxicSpikes', scope: 'foe', group: 'hazard',
    icon: 'fa-solid fa-skull-crossbones', color: '#A45BB0', ink: '#ffffff', glyph: '#F4E2F8',
    hazard: { ailment: 'poison', upgrade: { ailment: 'badlyPoisoned', chanceDice: 1 }, groundedOnly: true },
    defaultDuration: 0, rules: ['hazard', 'effect', 'ground']
  }
};

export const CONDITION_GROUPS = ['battlefield', 'side', 'hazard'];

const CH = (id, d) => {
  CONDITIONS[id] = { kind: 'condition', id, scope: 'battlefield', group: 'challenge', defaultDuration: 0, ...d };
};
CH('fogDarkness', {
  icon: 'fa-solid fa-eye-slash', color: '#2B2B2B', ink: '#ffffff', glyph: '#C9C9C9',
  accuracyPenaltyFoes: 1, rules: ['accuracy']
});
CH('underwater', {
  icon: 'fa-solid fa-stopwatch', color: '#1565C0', ink: '#ffffff', glyph: '#CFE6FF',
  counter: true,
  breath: { attribute: 'vitality', immuneTypes: ['water'], includeTrainers: true, step: 2 },
  rules: ['breath', 'faint']
});
CH('onFire', {
  icon: 'fa-solid fa-fire', color: '#D4501E', ink: '#ffffff', glyph: '#FFD9A8',
  chanceAilment: { ailment: 'burn2', dice: 3 }, rules: ['burn']
});
CH('muddy', {
  icon: 'fa-solid fa-shoe-prints', color: '#7B4B45', ink: '#ffffff', glyph: '#F1D9C9',
  groundedDexterity: -1, groundedBlocked: true, rules: ['dex', 'blocked']
});
CH('electricPoles', {
  icon: 'fa-solid fa-tower-broadcast', color: '#C9A227', ink: '#2f2610', glyph: '#FFF6C4',
  damageDice: { electric: 1 }, rules: ['dice']
});
CH('lovelyFlowers', {
  icon: 'fa-solid fa-spa', color: '#EF77A8', ink: '#ffffff', glyph: '#FFE3EE',
  damageDiceAll: -2, noEvasion: true, rules: ['damage', 'evasion']
});
CH('cemetery', {
  icon: 'fa-solid fa-ghost', color: '#5562B0', ink: '#ffffff', glyph: '#E3E6FF',
  skillBonus: { intimidate: 2 }, rules: ['intimidate', 'runAway']
});
CH('sewer', {
  icon: 'fa-solid fa-dumpster', color: '#8A4FA8', ink: '#ffffff', glyph: '#F0DDF8',
  chanceAilment: { ailment: 'poison', dice: 3 }, rules: ['poison']
});
CH('minefield', {
  icon: 'fa-solid fa-bomb', color: '#9A6232', ink: '#ffffff', glyph: '#FFE2C4',
  hazard: { damage: 1, damageType: null }, rules: ['mines']
});
CH('jungle', {
  icon: 'fa-solid fa-tree', color: '#4E9A3C', ink: '#ffffff', glyph: '#E3F7D6',
  skillBonus: { stealth: 2, nature: 2 }, rules: ['skills']
});
CH('healingPits', {
  icon: 'fa-solid fa-heart-pulse', color: '#E0507E', ink: '#ffffff', glyph: '#FFE3EC',
  healPit: 1, rules: ['heal']
});
CH('highPoles', {
  icon: 'fa-solid fa-person-falling', color: '#6FA8C9', ink: '#10313A', glyph: '#ffffff',
  balance: { pool: ['dexterity', 'athletic'], successes: 1, damage: 2, immuneTypes: ['flying'] },
  rules: ['balance']
});
CH('tornWorld', {
  icon: 'fa-solid fa-shuffle', color: '#4A3F66', ink: '#ffffff', glyph: '#D9CCFF',
  randomTargets: true, rules: ['targets']
});
CH('sprinklers', {
  icon: 'fa-solid fa-shower', color: '#0FA6D6', ink: '#ffffff', glyph: '#DDF6FF',
  setType: 'water', rules: ['type', 'duration']
});
CH('finalDestination', {
  icon: 'fa-solid fa-trophy', color: '#B448A8', ink: '#ffffff', glyph: '#FBE0F7',
  noEvasion: true, noClash: true, noItems: true, rules: ['items', 'evasion']
});

export const CHALLENGE_GROUP = 'challenge';

export const DEFAULT_JUMP_MOVES = [
  'Fly', 'Bounce', 'Sky Drop', 'High Jump Kick', 'Jump Kick', 'Flying Press', 'Splash', 'Magnet Rise', 'Telekinesis', 'Floaty Fall',
  'Fliegen', 'Sprungfeder', 'Freier Fall', 'Turmkick', 'Sprungkick', 'Platscher', 'Magnetflug', 'Telekinese', 'Schwebesturz'
].join(', ');
