export const TIMES = {
  morning: {
    kind: 'time', id: 'morning',
    icon: 'fa-solid fa-mug-hot', color: '#F4A259', ink: '#3a2412', glyph: '#FFF1D6',
    darknessSetting: 'darknessMorning',
    rules: ['light', 'evo']
  },
  day: {
    kind: 'time', id: 'day',
    icon: 'fa-solid fa-sun', color: '#7EC8E3', ink: '#17303a', glyph: '#FFE27A',
    darknessSetting: 'darknessDay',
    rules: ['light', 'sun']
  },
  evening: {
    kind: 'time', id: 'evening',
    icon: 'fa-solid fa-cloud-sun', color: '#C2577B', ink: '#ffffff', glyph: '#FFD3A8',
    darknessSetting: 'darknessEvening',
    rules: ['light', 'evo']
  },
  night: {
    kind: 'time', id: 'night',
    icon: 'fa-solid fa-moon', color: '#26335E', ink: '#ffffff', glyph: '#F4E9B0',
    darknessSetting: 'darknessNight',
    isNight: true,
    blocksWeather: ['sunny'],
    accuracyPenalty: 1,
    rules: ['light', 'sun', 'dusk', 'dark']
  }
};

export const IGNORE_TIME_MOVES = ['max flare', 'dyna-flamme', 'dynaflamme'];
