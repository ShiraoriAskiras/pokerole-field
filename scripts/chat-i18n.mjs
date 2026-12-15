import { escapeHtml } from './util.mjs';

const BASE = { weather: 'Weather', terrain: 'Terrain', condition: 'Condition' };
const full = (k) => (k.startsWith('PKF.') || k.startsWith('POKEROLE.') ? k : `PKF.${k}`);

export const K = (key) => ({ $k: full(key) });
export const J = (...parts) => ({ $j: parts });
export const FA = (key, args = {}) => ({ $f: full(key), a: args });

export const kType = (t) => {
  const key = CONFIG.POKEROLE?.i18n?.types?.[t];
  return key ? { $k: key } : String(t ?? '');
};
export const kTypes = (list = []) => J(...list.flatMap((t, i) => (i ? [', ', kType(t)] : [kType(t)])));
export const kAilment = (a) => {
  const key = CONFIG.POKEROLE?.i18n?.ailments?.[a];
  return key ? { $k: key } : String(a ?? '');
};
export const kField = (def) => (def ? K(`${BASE[def.kind]}.${def.id}.Name`) : '');
export const kWeather = (id) => K(id ? `Weather.${id}.Name` : 'Weather.none');
export const kSide = (side) => K(side === null || side === undefined ? 'Side.all' : `Side.${side}`);
export const kAttr = (a) => K(`Attr.${a}`);

function resolve(v) {
  if (v && typeof v === 'object') {
    if ('$k' in v) return game.i18n.localize(v.$k);
    if ('$j' in v) return v.$j.map(resolve).join('');
    if ('$f' in v) return formatText(v.$f, v.a);
  }
  return v === null || v === undefined ? '' : String(v);
}

export function formatText(key, args = {}) {
  const r = {};
  for (const [k, v] of Object.entries(args ?? {})) r[k] = resolve(v);
  return game.i18n.format(full(key), r);
}

export function CF(key, args = {}) {
  const data = escapeHtml(JSON.stringify({ k: full(key), a: args }));
  return `<span class="pkf-i18n" data-pkf-f="${data}">${escapeHtml(formatText(key, args))}</span>`;
}
export const CL = (key) => CF(key);

export function effectivenessCF(score) {
  if (score === Number.NEGATIVE_INFINITY) return CF('Eff.Immune');
  if (score > 0) return CF('Eff.Super', { n: score });
  if (score < 0) return CF('Eff.NotVery', { n: score });
  return null;
}

export const speakerFlag = (key) => ({ speakerKey: full(key) });
