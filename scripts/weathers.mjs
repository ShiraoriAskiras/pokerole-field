export const WEATHERS = {
  sunny: {
    kind: 'weather', id: 'sunny',
    icon: 'fa-solid fa-sun',
    color: '#5CC9F5', ink: '#2f3b40', glyph: '#FFD84D',
    damageDice: { fire: 1 },
    damageReduction: { water: 1 },
    blockAilments: ['frozen'],
    rules: ['dice', 'reduce', 'limit', 'status', 'interact'],
    visual: { particles: null, tint: 'sunny' }
  },
  rain: {
    kind: 'weather', id: 'rain',
    icon: 'fa-solid fa-cloud-showers-heavy',
    color: '#6BA4BF', ink: '#ffffff', glyph: '#EEF4F7',
    damageDice: { water: 1 },
    damageReduction: { fire: 1 },
    blockAilments: ['burn2', 'burn3'],
    rules: ['dice', 'reduce', 'limit', 'status', 'interact'],
    visual: { particles: 'rain', tint: 'rain' }
  },
  sandstorm: {
    kind: 'weather', id: 'sandstorm',
    icon: 'fa-solid fa-smog',
    color: '#A49674', ink: '#ffffff', glyph: '#5E5238',
    endOfRound: { damage: 1, damageType: null, immuneTypes: ['rock', 'ground', 'steel'] },
    statBonus: [{ types: ['rock'], stat: 'spDef', amount: 1 }],
    rules: ['damage', 'cover', 'stat', 'limit', 'interact'],
    visual: { particles: 'pkfSandstorm', tint: 'sandstorm' }
  },
  snow: {
    kind: 'weather', id: 'snow',
    icon: 'fa-solid fa-snowman',
    color: '#2A6496', ink: '#ffffff', glyph: '#ffffff',
    damageDice: { ice: 1 },
    statBonus: [{ types: ['ice'], stat: 'def', amount: 1 }],
    chanceBonus: { frozen: 1 },
    iceBlock: { hp: 7, def: 3 },
    rules: ['dice', 'stat', 'chance', 'ice', 'interact'],
    visual: { particles: 'snow', tint: 'snow' }
  },
  hail: {
    kind: 'weather', id: 'hail',
    icon: 'fa-solid fa-cloud-meatball',
    color: '#74C7EF', ink: '#2f3b40', glyph: '#ffffff',
    endOfRound: { damage: 1, damageType: null, immuneTypes: ['ice'] },
    chanceBonus: { frozen: 1 },
    rules: ['damage', 'cover', 'chance', 'limit', 'interact'],
    visual: { particles: 'pkfHail', tint: 'hail' }
  },
  desolate: {
    kind: 'weather', id: 'desolate',
    icon: 'fa-solid fa-volcano',
    color: '#F4842F', ink: '#3a2412', glyph: '#FFE27A',
    damageDice: { fire: 2 },
    failMoves: ['water'],
    blockAilments: ['frozen'],
    lock: { overriddenBy: ['typhoon', 'strongWinds'] },
    startOfRound: { attribute: 'vitality', max: 4, successes: 2, damage: 2, damageType: 'fire', immuneTypes: ['fire'] },
    rules: ['dice', 'fail', 'lock', 'status', 'check'],
    visual: { particles: 'pkfDesolate', tint: 'desolate' }
  },
  typhoon: {
    kind: 'weather', id: 'typhoon',
    icon: 'fa-solid fa-hurricane',
    color: '#10313A', ink: '#ffffff', glyph: '#9FB7C2',
    damageDice: { water: 2 },
    failMoves: ['fire'],
    blockAilments: ['burn1', 'burn2', 'burn3'],
    lock: { overriddenBy: ['desolate', 'strongWinds'] },
    startOfRound: { attribute: 'vitality', max: 4, successes: 2, damage: 2, damageType: 'water', immuneTypes: ['water'] },
    rules: ['dice', 'fail', 'lock', 'status', 'check'],
    visual: { particles: 'pkfTyphoon', tint: 'typhoon' }
  },
  strongWinds: {
    kind: 'weather', id: 'strongWinds',
    icon: 'fa-solid fa-wind',
    color: '#5CC9F5', ink: '#2f3b40', glyph: '#ffffff',
    damageDice: { flying: 2 },
    noSuperEffective: ['flying'],
    lock: { overriddenBy: [] },
    startOfRound: {
      attribute: 'dexterity', max: 4, successes: 2, damage: 2, damageType: null,
      immuneTypes: ['flying'], immuneAbilities: ['levitate', 'schwebe']
    },
    rules: ['dice', 'se', 'lock', 'check'],
    visual: { particles: 'pkfWinds', tint: 'winds' }
  }
};

const MILD = {
  overcast: {
    icon: 'fa-solid fa-cloud', color: '#9AA5AE', ink: '#1f2a30', glyph: '#ffffff',
    visual: { particles: null, tint: 'overcast' }
  },
  drizzle: {
    icon: 'fa-solid fa-cloud-rain', color: '#8FB3C9', ink: '#17303a', glyph: '#ffffff',
    visual: { particles: 'pkfDrizzle', tint: 'drizzle' }
  },
  breeze: {
    icon: 'fa-solid fa-leaf', color: '#9ED3B8', ink: '#1d3a2d', glyph: '#ffffff',
    visual: { particles: 'pkfBreeze', tint: 'breeze' }
  },
  fog: {
    icon: 'fa-solid fa-water', color: '#B7BEC6', ink: '#232a30', glyph: '#ffffff',
    visual: { particles: 'pkfMildFog', tint: 'fog' }
  },
  lightSnow: {
    icon: 'fa-solid fa-snowflake', color: '#CFE3F2', ink: '#1f2a30', glyph: '#ffffff',
    visual: { particles: 'pkfLightSnow', tint: 'lightsnow' }
  }
};
for (const id of ['overcast', 'drizzle', 'breeze', 'lightSnow']) MILD[id].outdoor = true;
for (const [id, d] of Object.entries(MILD)) {
  WEATHERS[id] = { kind: 'weather', id, mild: true, rules: ['mild'], ...d };
}

export function blockedIndoors(def) {
  return !!def && (def.rules?.includes('limit') || !!def.outdoor);
}

export function canReplaceWeather(currentId, nextId) {
  const current = WEATHERS[currentId];
  if (!current?.lock) return true;
  if (!nextId) return true;
  return current.lock.overriddenBy.includes(nextId);
}
