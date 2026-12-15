import { WEATHERS, canReplaceWeather } from './weathers.mjs';
import { TERRAINS } from './terrains.mjs';
import { MODULE_ID, L, F, setting, typeName, battlefield, isGrounded, escapeHtml } from './util.mjs';
import { CF, K, J, kField, kSide, formatText, speakerFlag } from './chat-i18n.mjs';

const delKey = (path, key) => {
  const F = foundry.data.operators?.ForcedDeletion;
  return F ? { [`${path}.${key}`]: new F() } : { [`${path}.-=${key}`]: null };
};

import { TIMES } from './times.mjs';
import { ENVIRONMENTS } from './environments.mjs';
import { blockedIndoors } from './weathers.mjs';
export const KINDS = { weather: WEATHERS, terrain: TERRAINS, time: TIMES, environment: ENVIRONMENTS };
const I18N_BASE = { weather: 'Weather', terrain: 'Terrain', time: 'Time', environment: 'Env' };

export function resolveScene(scene) {
  return scene ?? canvas?.scene ?? game.scenes?.active ?? null;
}

export function getFieldState(kind, scene) {
  scene = resolveScene(scene);
  const state = scene?.getFlag(MODULE_ID, kind);
  if (!state?.id || !KINDS[kind]?.[state.id]) return null;
  return state;
}
export function getField(kind, scene) {
  const state = getFieldState(kind, scene);
  return state ? KINDS[kind][state.id] : null;
}
export const getWeatherState = (scene) => getFieldState('weather', scene);
export const getTerrainState = (scene) => getFieldState('terrain', scene);
export const getWeather = (scene) => getField('weather', scene);
export const getTerrain = (scene) => getField('terrain', scene);

export function fieldName(kind, id) {
  return id ? L(`${I18N_BASE[kind]}.${id}.Name`) : L(`${I18N_BASE[kind]}.none`);
}
export const weatherName = (id) => fieldName('weather', id);
export const terrainName = (id) => fieldName('terrain', id);
export const defName = (def) => def ? fieldName(def.kind, def.id) : '';

export function sideLabel(side) {
  return side === null || side === undefined ? L('Side.all') : L(`Side.${side}`);
}

export function terrainAppliesToSide(scene, side) {
  const state = getTerrainState(scene);
  if (!state) return false;
  const def = TERRAINS[state.id];
  if (!def.sideBound || state.side === null || state.side === undefined) return true;
  return side === state.side;
}

function resolveVisualKey(def, visual) {
  if (!setting('coreVisuals')) return null;
  if (!def || visual === 'none') return '';
  if (visual && visual !== 'default') return visual;
  const key = def.visual?.particles;
  return key && CONFIG.weatherEffects?.[key] ? key : '';
}

export async function setField(kind, id, { scene, duration = 0, visual = 'default', side = null, force = false, announce = true, ignoreTimeOfDay = false, darkness } = {}) {
  if (!game.user.isGM) {
    ui.notifications.warn(L('Notify.GMOnly'));
    return { ok: false };
  }
  scene = resolveScene(scene);
  const defs = KINDS[kind];
  if (!scene || !defs) return { ok: false };
  if (id && !defs[id]) throw new Error(`Unknown ${kind}: ${id}`);

  const current = getFieldState(kind, scene);
  if (kind === 'weather' && !force && current && id && !canReplaceWeather(current.id, id)) {
    return { ok: false, blocked: true };
  }
  const timeDef = getField('time', scene);
  if (kind === 'weather' && id && !force && !ignoreTimeOfDay && timeDef?.blocksWeather?.includes(id)) {
    return { ok: false, nightBlocked: true };
  }
  const envDef = getField('environment', scene);
  if (kind === 'weather' && id && !force && envDef?.indoor && blockedIndoors(defs[id])) {
    return { ok: false, indoorBlocked: true };
  }

  const update = {};
  const remaining = Number(duration) > 0 ? Number(duration) : null;

  if (!id) {
    Object.assign(update, delKey(`flags.${MODULE_ID}`, kind));
    if (kind === 'weather' && setting('coreVisuals') && current && current.prevWeather !== undefined) {
      update.weather = current.prevWeather ?? '';
    }
  } else if (kind === 'weather') {
    const prevWeather = current ? current.prevWeather : (scene.weather ?? '');
    update[`flags.${MODULE_ID}.weather`] = { id, remaining, visual, prevWeather, ignoreTime: !!(ignoreTimeOfDay || force) };
    const key = resolveVisualKey(defs[id], visual);
    if (key !== null) update.weather = key;
  } else if (kind === 'time') {
    const useDark = darkness ?? setting('timeDarkness');
    const prevDarkness = current?.prevDarkness ?? scene.environment?.darknessLevel ?? 0;
    update[`flags.${MODULE_ID}.time`] = { id, prevDarkness, darkness: !!useDark };
    if (useDark) update['environment.darknessLevel'] = Math.min(Math.max(Number(setting(defs[id].darknessSetting)) || 0, 0), 1);
  } else if (kind === 'environment') {
    update[`flags.${MODULE_ID}.environment`] = { id };
  } else {
    const def = defs[id];
    update[`flags.${MODULE_ID}.terrain`] = { id, remaining, side: def.sideBound ? side : null };
  }
  if (!id && kind === 'time' && current?.darkness) update['environment.darknessLevel'] = current.prevDarkness ?? 0;

  const animMs = Number(setting('darknessAnimation')) * 1000;
  await scene.update(update, 'environment.darknessLevel' in update && animMs > 0 ? { animateDarkness: animMs } : {});
  Hooks.callAll('pokeroleField.fieldChanged', { kind, scene, from: current?.id ?? null, to: id ?? null });
  if (kind === 'weather') Hooks.callAll('pokeroleField.weatherChanged', { scene, from: current?.id ?? null, to: id ?? null });

  if (announce && setting('announce')) await announceField(kind, id, current?.id, scene);
  if (id && kind === 'terrain') await cureOnStart(defs[id], scene);
  if (id && kind === 'time' && defs[id].blocksWeather && setting('nightEndsSun')) {
    const w = getWeatherState(scene);
    if (w && defs[id].blocksWeather.includes(w.id) && !w.ignoreTime) await setField('weather', null, { scene, announce });
  }
  if (id && kind === 'environment' && defs[id].indoor && setting('indoorEndsWeather')) {
    const w = getWeatherState(scene);
    if (w && blockedIndoors(KINDS.weather[w.id])) await setField('weather', null, { scene, announce });
  }
  return { ok: true };
}

export const setWeather = (id, opts) => setField('weather', id, opts);
export const setTerrain = (id, opts) => setField('terrain', id, opts);
export const clearWeather = (opts) => setField('weather', null, opts);
export const clearTerrain = (opts) => setField('terrain', null, opts);
export const setTime = (id, opts) => setField('time', id, opts);
export const clearTime = (opts) => setField('time', null, opts);
export const getTimeState = (scene) => getFieldState('time', scene);
export const getTime = (scene) => getField('time', scene);
export const isNight = (scene) => !!getField('time', scene)?.isNight;
export const setEnvironment = (id, opts) => setField('environment', id, opts);
export const clearEnvironment = (opts) => setField('environment', null, opts);
export const getEnvironment = (scene) => getField('environment', scene);
export const isIndoors = (scene) => !!getField('environment', scene)?.indoor;

export async function setRemaining(kind, scene, remaining) {
  const state = getFieldState(kind, scene);
  if (!state) return;
  await scene.setFlag(MODULE_ID, kind, { ...state, remaining });
}

async function cureOnStart(def, scene) {
  const rule = def.cureOnStart;
  if (!rule || !setting('autoAilments')) return;
  const lines = [];
  const seen = new Set();
  for (const { actor, tokenDoc } of battlefield(scene)) {
    if (seen.has(actor)) continue;
    seen.add(actor);
    if (rule.groundedOnly && !isGrounded(actor)) continue;
    const ailments = actor.system?.ailments ?? [];
    const cured = ailments.filter(a => a.type !== 'fainted' && (rule.list === 'all' || rule.list.includes(a.type)));
    if (!cured.length) continue;
    await actor.update({ 'system.ailments': ailments.filter(a => !cured.includes(a)) });
    const names = J(...cured.flatMap((a, i) => {
      const key = CONFIG.POKEROLE?.i18n?.ailments?.[a.type];
      const part = key ? { $k: key } : a.type;
      return i ? [', ', part] : [part];
    }));
    lines.push(`<li><span>${escapeHtml(tokenDoc?.name ?? actor.name)}</span><span>${CF('Chat.Raw', { t: names })}</span></li>`);
  }
  if (!lines.length) return;
  await ChatMessage.implementation.create({
    speaker: { alias: L('Chat.SpeakerTerrain') },
    flags: { [MODULE_ID]: speakerFlag('Chat.SpeakerTerrain') },
    content: `<div class="pkf-chat" style="${styleVars(def)}">
      <div class="pkf-chat-head"><i class="${def.icon}"></i> ${CF('Chat.Cured', { terrain: kField(def) })}</div>
      <ul class="pkf-rows">${lines.join('')}</ul></div>`
  });
}

export function styleVars(def) {
  return `--pkf-color:${def.color};--pkf-ink:${def.ink};--pkf-glyph:${def.glyph}`;
}

export function ruleLines(def) {
  if (def.kind === 'environment') return def.rules.map(r => L(`Env.Rules.${r}`));
  return def.rules.map(r => L(`${I18N_BASE[def.kind]}.${def.id}.Rules.${r}`));
}

export function fieldCardHTML(def, { compact = false, remaining = null, side, showRules = true } = {}) {
  const base = `${I18N_BASE[def.kind]}.${def.id}`;
  const rem = remaining ? `<span class="pkf-remaining">${F('Card.Remaining', { n: remaining })}</span>` : '';
  const sideTag = (def.sideBound || (def.scope && def.scope !== 'battlefield')) && side !== undefined ? `<span class="pkf-remaining">${sideLabel(side)}</span>` : '';
  const habitat = (def.kind === 'weather' || def.kind === 'environment') && !compact ? `<p class="pkf-habitat">${L(`${base}.Habitat`)}</p>` : '';
  const rules = showRules ? `<ul class="pkf-rules">${ruleLines(def).map(r => `<li>${r}</li>`).join('')}</ul>` : '';
  return `<section class="pkf-card pkf-kind-${def.kind} ${compact ? 'compact' : ''}" style="${styleVars(def)}" data-kind="${def.kind}" data-id="${def.id}">
  <header class="pkf-card-head">
    <span class="pkf-medal"><i class="${def.icon}"></i></span>
    <div class="pkf-card-titles">
      <h3>${L(`${base}.Name`)}${rem}${sideTag}</h3>
      <p class="pkf-flavor">${L(`${base}.Flavor`)}</p>
    </div>
  </header>
  ${habitat}
  ${rules}
</section>`;
}
export const weatherCardHTML = fieldCardHTML;

async function announceField(kind, id, fromId, scene) {
  let content;
  if (id) {
    const state = getFieldState(kind, scene);
    content = `<div class="pkf-chat">${chatCardHTML(KINDS[kind][id], { compact: true, remaining: state?.remaining, side: state?.side })}</div>`;
  } else {
    const icon = { weather: 'fa-cloud-sun', terrain: 'fa-mountain-sun', time: 'fa-clock', environment: 'fa-map' }[kind];
    const endKey = { weather: 'Chat.WeatherEnded', terrain: 'Chat.TerrainEnded', time: 'Chat.TimeEnded', environment: 'Chat.EnvEnded' }[kind];
    content = `<div class="pkf-chat pkf-chat-end"><p><i class="fa-solid ${icon}"></i> ${CF(endKey, { name: K(fromId ? `${I18N_BASE[kind]}.${fromId}.Name` : `${I18N_BASE[kind]}.none`) })}</p></div>`;
  }
  const speakerKey = { weather: 'Chat.Speaker', terrain: 'Chat.SpeakerTerrain', time: 'Chat.SpeakerTime', environment: 'Chat.SpeakerEnv' }[kind];
  await ChatMessage.implementation.create({
    content,
    speaker: { alias: L(speakerKey) },
    flags: { [MODULE_ID]: { announcement: kind, ...speakerFlag(speakerKey) } }
  });
}

export function damageNotesFor(def, moveType) {
  const notes = [];
  if (!def) return notes;
  const dice = def.damageDice?.[moveType] ?? 0;
  const red = def.damageReduction?.[moveType] ?? 0;
  if (dice) notes.push(F('Damage.NoteDice', { n: dice, type: typeName(moveType) }));
  if (red) notes.push(F('Damage.NoteReduce', { n: red, type: typeName(moveType) }));
  if (def.noSuperEffective?.length) notes.push(F('Damage.NoteNoSE', { types: def.noSuperEffective.map(typeName).join(', ') }));
  if (def.powerZero?.includes(moveType)) notes.push(F('Damage.NotePowerZero', { type: typeName(moveType) }));
  return notes;
}

import { CONDITIONS } from './conditions.mjs';

KINDS.condition = CONDITIONS;
I18N_BASE.condition = 'Condition';

export function getConditions(scene) {
  scene = resolveScene(scene);
  const list = scene?.getFlag(MODULE_ID, 'conditions');
  return Array.isArray(list) ? list.filter(c => CONDITIONS[c.id]) : [];
}

export function activeConditions(scene, { side, battlefieldOnly = false } = {}) {
  return getConditions(scene)
    .map(state => ({ state, def: CONDITIONS[state.id] }))
    .filter(({ state, def }) => {
      if (def.scope === 'battlefield') return true;
      if (battlefieldOnly) return false;
      if (side === undefined) return true;
      return state.side === null || state.side === undefined || state.side === side;
    });
}

export function hasCondition(id, scene, side) {
  return activeConditions(scene, { side }).some(c => c.def.id === id);
}

async function saveConditions(scene, list) {
  await scene.setFlag(MODULE_ID, 'conditions', list);
}

export async function addCondition(id, { scene, side = null, duration, announce = true, force = false } = {}) {
  if (!game.user.isGM) {
    ui.notifications.warn(L('Notify.GMOnly'));
    return { ok: false };
  }
  scene = resolveScene(scene);
  const def = CONDITIONS[id];
  if (!scene || !def) return { ok: false };
  if (def.requiresWeather && !force) {
    const w = getWeather(scene);
    if (!w || !def.requiresWeather.includes(w.id)) return { ok: false, needsWeather: true };
  }
  const s = def.scope === 'battlefield' ? null : side;
  const key = `${id}:${s ?? 'all'}`;
  const remaining = Number(duration ?? def.defaultDuration) > 0 ? Number(duration ?? def.defaultDuration) : null;
  const list = getConditions(scene).filter(c => c.key !== key);
  const existed = list.length !== getConditions(scene).length;
  list.push({ key, id, side: s, remaining });
  await saveConditions(scene, list);
  Hooks.callAll('pokeroleField.conditionChanged', { scene, id, side: s, active: true, refreshed: existed });
  if (announce && setting('announce')) {
    await ChatMessage.implementation.create({
      speaker: { alias: L('Chat.SpeakerCondition') },
      content: `<div class="pkf-chat">${chatCardHTML(def, { compact: true, remaining, side: def.scope === 'battlefield' ? undefined : s })}</div>`,
      flags: { [MODULE_ID]: { announcement: 'condition', ...speakerFlag('Chat.SpeakerCondition') } }
    });
  }
  return { ok: true };
}

export async function removeCondition(key, { scene, announce = true } = {}) {
  if (!game.user.isGM) return { ok: false };
  scene = resolveScene(scene);
  const list = getConditions(scene);
  const entry = list.find(c => c.key === key);
  if (!entry) return { ok: false };
  await saveConditions(scene, list.filter(c => c.key !== key));
  Hooks.callAll('pokeroleField.conditionChanged', { scene, id: entry.id, side: entry.side, active: false });
  if (announce && setting('announce')) {
    const def = CONDITIONS[entry.id];
    const nameArg = def.scope === 'battlefield' ? kField(def) : J(kField(def), ' (', kSide(entry.side), ')');
    await ChatMessage.implementation.create({
      speaker: { alias: L('Chat.SpeakerCondition') },
      flags: { [MODULE_ID]: speakerFlag('Chat.SpeakerCondition') },
      content: `<div class="pkf-chat pkf-chat-end"><p><i class="${def.icon}"></i> ${CF('Chat.ConditionEnded', { name: nameArg })}</p></div>`
    });
  }
  return { ok: true };
}

export async function bumpConditionCounter(scene, id) {
  const list = getConditions(scene);
  let value = 0;
  const next = list.map(c => {
    if (c.id !== id) return c;
    value = (Number(c.rounds) || 0) + 1;
    return { ...c, rounds: value };
  });
  if (value) await saveConditions(scene, next);
  return value;
}

export async function tickConditions(scene) {
  const list = getConditions(scene);
  if (!list.some(c => c.remaining)) return;
  const expired = [];
  const next = [];
  for (const c of list) {
    if (!c.remaining) { next.push(c); continue; }
    const remaining = c.remaining - 1;
    if (remaining <= 0) expired.push(c); else next.push({ ...c, remaining });
  }
  await saveConditions(scene, next);
  for (const c of expired) {
    Hooks.callAll('pokeroleField.conditionChanged', { scene, id: c.id, side: c.side, active: false });
    if (setting('announce')) {
      const def = CONDITIONS[c.id];
      const nameArg = def.scope === 'battlefield' ? kField(def) : J(kField(def), ' (', kSide(c.side), ')');
      await ChatMessage.implementation.create({
        speaker: { alias: L('Chat.SpeakerCondition') },
        flags: { [MODULE_ID]: speakerFlag('Chat.SpeakerCondition') },
        content: `<div class="pkf-chat pkf-chat-end"><p><i class="${def.icon}"></i> ${CF('Chat.ConditionEnded', { name: nameArg })}</p></div>`
      });
    }
  }
}

export function conditionDamageNotes(def, baseType, moveType) {
  const notes = [];
  if (def.convertType?.[baseType]) notes.push(F('Damage.NoteConvert', { from: typeName(baseType), to: typeName(def.convertType[baseType]) }));
  if (def.powerZero?.includes(moveType)) notes.push(F('Damage.NotePowerZero', { type: typeName(moveType) }));
  if (def.noSuperEffectiveFrom?.includes(moveType)) notes.push(F('Damage.NoteNoSEFrom', { type: typeName(moveType) }));
  if (def.groundEveryone && moveType === 'ground') notes.push(L('Damage.NoteGravity'));
  if (def.damageDice?.[moveType]) notes.push(F('Damage.NoteDiceFrom', { n: def.damageDice[moveType], type: typeName(moveType), name: defName(def) }));
  if (def.damageDiceAll) notes.push(F('Damage.NoteDiceAll', { n: def.damageDiceAll, name: defName(def) }));
  return notes;
}

export function chatCardHTML(def, opts = {}) {
  const data = { kind: def.kind, id: def.id, compact: !!opts.compact, remaining: opts.remaining ?? null, side: opts.side === undefined ? '__none' : opts.side };
  return `<div class="pkf-card-ref" data-pkf-card="${escapeHtml(JSON.stringify(data))}">${fieldCardHTML(def, opts)}</div>`;
}

export function localizeChatHTML(message, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  for (const el of root.querySelectorAll('.pkf-card-ref[data-pkf-card]')) {
    try {
      const d = JSON.parse(el.dataset.pkfCard);
      const def = KINDS[d.kind]?.[d.id];
      if (def) el.innerHTML = fieldCardHTML(def, { compact: d.compact, remaining: d.remaining, side: d.side === '__none' ? undefined : d.side });
    } catch (e) {  }
  }
  for (const el of root.querySelectorAll('.pkf-i18n[data-pkf-f]')) {
    try {
      const { k, a } = JSON.parse(el.dataset.pkfF);
      el.textContent = formatText(k, a);
    } catch (e) {  }
  }
  const speakerKey = message?.getFlag?.(MODULE_ID, 'speakerKey');
  const alias = message?.speaker?.alias;
  if (speakerKey && alias) {
    const header = root.querySelector('.message-header') ?? root;
    for (const el of header.querySelectorAll('*')) {
      if (el.children.length === 0 && el.textContent.trim() === alias) el.textContent = game.i18n.localize(speakerKey);
    }
  }
}
