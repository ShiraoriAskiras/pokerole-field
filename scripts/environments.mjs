export const ENVIRONMENTS = {
  meadow:   { icon: 'fa-solid fa-seedling',        color: '#8CC96B', ink: '#1d3313', glyph: '#F3FFE6', natureType: 'grass' },
  forest:   { icon: 'fa-solid fa-tree',            color: '#3F7D4E', ink: '#ffffff', glyph: '#D8F5C9', natureType: 'grass' },
  mountain: { icon: 'fa-solid fa-mountain',        color: '#8D7B68', ink: '#ffffff', glyph: '#F1E6D6', natureType: 'rock' },
  snowfield:{ icon: 'fa-solid fa-snowflake',       color: '#BFDDF0', ink: '#1f2a30', glyph: '#ffffff', natureType: 'ice' },
  swamp:    { icon: 'fa-solid fa-frog',            color: '#6E7D4A', ink: '#ffffff', glyph: '#E3EBC2', natureType: 'ground' },
  desert:   { icon: 'fa-solid fa-sun-plant-wilt',  color: '#E2B66B', ink: '#3a2a10', glyph: '#FFF4D6', natureType: 'ground' },
  beach:    { icon: 'fa-solid fa-umbrella-beach',  color: '#F0D9A0', ink: '#3a2f10', glyph: '#3E8FC2', natureType: 'ground' },
  water:    { icon: 'fa-solid fa-water',           color: '#3E8FC2', ink: '#ffffff', glyph: '#DDF0FF', natureType: 'water' },
  volcano:  { icon: 'fa-solid fa-volcano',         color: '#B5432D', ink: '#ffffff', glyph: '#FFD08A', natureType: 'fire' },
  city:     { icon: 'fa-solid fa-city',            color: '#7A8794', ink: '#ffffff', glyph: '#E8EEF3', natureType: 'normal' },
  cave:     { icon: 'fa-solid fa-dungeon',         color: '#5B5149', ink: '#ffffff', glyph: '#E6D3B8', natureType: 'rock',   indoor: true },
  building: { icon: 'fa-solid fa-building',        color: '#6C6A8A', ink: '#ffffff', glyph: '#E9E7FF', natureType: 'normal', indoor: true }
};
for (const [id, d] of Object.entries(ENVIRONMENTS)) {
  Object.assign(d, { kind: 'environment', id, rules: d.indoor ? ['mild', 'indoor'] : ['mild'] });
}
