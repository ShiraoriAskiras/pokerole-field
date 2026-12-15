export const TERRAINS = {
  electric: {
    kind: 'terrain', id: 'electric',
    icon: 'fa-solid fa-bolt',
    color: '#F6C343', ink: '#3a2f10', glyph: '#FFF6C4',
    damageDice: { electric: 1 },
    cureOnStart: { list: ['sleep'], groundedOnly: true },
    blockAilments: { list: ['sleep'], groundedOnly: true },
    defaultDuration: 4,
    rules: ['dice', 'sleep', 'duration'],
    visual: 'electric'
  },
  grassy: {
    kind: 'terrain', id: 'grassy',
    icon: 'fa-solid fa-seedling',
    color: '#74BF62', ink: '#ffffff', glyph: '#E8FFD8',
    sideBound: true,
    damageDice: { grass: 1 },
    endOfRoundHeal: { amount: 1 },
    defaultDuration: 4,
    rules: ['side', 'dice', 'heal', 'will', 'duration'],
    visual: 'grassy'
  },
  misty: {
    kind: 'terrain', id: 'misty',
    icon: 'fa-solid fa-cloud',
    color: '#E8A3C6', ink: '#4a2238', glyph: '#ffffff',
    cureOnStart: { list: 'all' },
    blockAilments: { list: 'all' },
    powerZero: ['dragon'],
    defaultDuration: 4,
    rules: ['cure', 'block', 'dragon', 'duration'],
    visual: 'misty'
  },
  psychic: {
    kind: 'terrain', id: 'psychic',
    icon: 'fa-solid fa-brain',
    color: '#E66C93', ink: '#ffffff', glyph: '#FFE3EE',
    damageDice: { psychic: 1 },
    blockReactions: { groundedOnly: true },
    defaultDuration: 4,
    rules: ['dice', 'reaction', 'duration'],
    visual: 'psychic'
  }
};
