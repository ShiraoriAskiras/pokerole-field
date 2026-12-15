import { MODULE_ID, L, F } from './util.mjs';
import { canReplaceWeather } from './weathers.mjs';
import {
  KINDS, getFieldState, setField, fieldName, fieldCardHTML, resolveScene, sideLabel, styleVars,
  getConditions, addCondition, removeCondition, defName
} from './state.mjs';
import { CONDITIONS, CONDITION_GROUPS } from './conditions.mjs';
import { triggerHazards } from './hazards.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

class FieldPicker extends HandlebarsApplicationMixin(ApplicationV2) {
  static kind = 'weather';

  static DEFAULT_OPTIONS = {
    classes: ['pkf-app', 'pkf-picker'],
    window: { resizable: true },
    position: { width: 640, height: 'auto' },
    actions: {
      choose: FieldPicker._onChoose,
      clear: FieldPicker._onClear,
      info: FieldPicker._onInfo
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/picker.hbs` } };

  get kind() { return this.constructor.kind; }

  async _prepareContext() {
    const kind = this.kind;
    const scene = resolveScene();
    const state = getFieldState(kind, scene);
    const tiles = Object.values(KINDS[kind]).map(def => ({
      id: def.id,
      icon: def.icon,
      name: fieldName(kind, def.id),
      flavor: L(`${{ weather: 'Weather', terrain: 'Terrain', time: 'Time', environment: 'Env' }[kind]}.${def.id}.Flavor`),
      style: styleVars(def),
      active: state?.id === def.id,
      locked: kind === 'weather' && ((!!state && state.id !== def.id && !canReplaceWeather(state.id, def.id))
        || !!KINDS.time[getFieldState('time', scene)?.id]?.blocksWeather?.includes(def.id)),
      sideBound: !!def.sideBound,
      mild: !!def.mild,
      indoor: !!def.indoor,
      special: (kind === 'weather' && !!def.lock) || (kind === 'environment' && !!def.indoor)
    }));

    const visuals = [{ value: 'default', label: L('Picker.VisualDefault') }, { value: 'none', label: L('Picker.VisualNone') }];
    for (const [key, cfg] of Object.entries(CONFIG.weatherEffects ?? {})) {
      visuals.push({ value: key, label: game.i18n.localize(cfg.label ?? key) });
    }

    const D = CONST.TOKEN_DISPOSITIONS;
    const controlled = canvas?.tokens?.controlled?.[0]?.document?.disposition;
    const defaultSide = controlled ?? D.FRIENDLY;
    const sides = [D.FRIENDLY, D.NEUTRAL, D.HOSTILE].map(v => ({ value: v, label: sideLabel(v), selected: v === defaultSide }));
    sides.push({ value: 'all', label: sideLabel(null), selected: false });

    return {
      isWeather: kind === 'weather',
      isTerrain: kind === 'terrain',
      isTime: kind === 'time',
      isEnv: kind === 'environment',
      noDuration: kind === 'time' || kind === 'environment',
      timeDarkness: game.settings.get(MODULE_ID, 'timeDarkness'),
      sceneName: scene?.name ?? '—',
      current: state ? fieldName(kind, state.id) : fieldName(kind, null),
      currentSide: kind === 'terrain' && state && KINDS.terrain[state.id]?.sideBound ? sideLabel(state.side) : null,
      remaining: state?.remaining,
      hasField: !!state,
      groups: kind === 'weather'
        ? [
          { label: L('Picker.GroupRules'), tiles: tiles.filter(t => !t.mild) },
          { label: L('Picker.GroupMild'), hint: L('Picker.GroupMildHint'), tiles: tiles.filter(t => t.mild) }
        ]
        : kind === 'environment'
          ? [
            { label: L('Picker.GroupOutdoor'), tiles: tiles.filter(t => !t.indoor) },
            { label: L('Picker.GroupIndoor'), hint: L('Picker.GroupIndoorHint'), tiles: tiles.filter(t => t.indoor) }
          ]
          : [{ label: null, tiles }],
      visuals,
      sides,
      coreVisuals: game.settings.get(MODULE_ID, 'coreVisuals'),
      defaultDuration: game.settings.get(MODULE_ID, kind === 'weather' ? 'defaultDuration' : 'terrainDuration'),
      clearLabel: L({ weather: 'Picker.Clear', terrain: 'Picker.ClearTerrain', time: 'Picker.ClearTime', environment: 'Picker.ClearEnv' }[kind])
    };
  }

  static async _onChoose(event, target) {
    const kind = this.kind;
    const id = target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    const el = this.element;
    const duration = Number(el.querySelector('[name=duration]')?.value) || 0;
    const visual = el.querySelector('[name=visual]')?.value ?? 'default';
    const sideRaw = el.querySelector('[name=side]')?.value;
    const side = sideRaw === undefined || sideRaw === 'all' ? null : Number(sideRaw);
    const darkEl = el.querySelector('[name=darkness]');
    const darkness = darkEl ? darkEl.checked : undefined;

    let result = await setField(kind, id, { duration, visual, side, darkness });
    if (result.nightBlocked || result.indoorBlocked) {
      const key = result.nightBlocked ? 'Night' : 'Indoor';
      const ok = await DialogV2.confirm({
        window: { title: L(`Picker.${key}Title`) },
        content: `<p>${F(`Picker.${key}Text`, { name: fieldName(kind, id) })}</p>`
      });
      if (ok) result = await setField(kind, id, { duration, visual, side, force: true });
    }
    if (result.blocked) {
      const state = getFieldState(kind);
      const ok = await DialogV2.confirm({
        window: { title: L('Picker.LockedTitle') },
        content: `<p>${F('Picker.LockedText', { current: fieldName(kind, state?.id), next: fieldName(kind, id) })}</p>`
      });
      if (ok) result = await setField(kind, id, { duration, visual, side, force: true });
    }
    if (result.ok) this.render();
  }

  static async _onClear() {
    await setField(this.kind, null);
    this.render();
  }

  static _onInfo(event, target) {
    const id = target.closest('[data-id]')?.dataset.id;
    new FieldInfo({ kind: this.kind, fieldId: id }).render(true);
  }
}

export class WeatherPicker extends FieldPicker {
  static kind = 'weather';
  static DEFAULT_OPTIONS = { id: 'pkf-weather-picker', window: { title: 'PKF.Picker.Title', icon: 'fa-solid fa-cloud-sun-rain' } };
}

export class EnvPicker extends FieldPicker {
  static kind = 'environment';
  static DEFAULT_OPTIONS = { id: 'pkf-env-picker', window: { title: 'PKF.Picker.TitleEnv', icon: 'fa-solid fa-map' } };
}

export class TimePicker extends FieldPicker {
  static kind = 'time';
  static DEFAULT_OPTIONS = { id: 'pkf-time-picker', window: { title: 'PKF.Picker.TitleTime', icon: 'fa-solid fa-clock' } };
}

export class TerrainPicker extends FieldPicker {
  static kind = 'terrain';
  static DEFAULT_OPTIONS = { id: 'pkf-terrain-picker', window: { title: 'PKF.Picker.TitleTerrain', icon: 'fa-solid fa-mountain-sun' } };
}

const SIDE_COLORS = { 1: '#5fbf4a', 0: '#e3c341', '-1': '#e0504a', '-2': '#9a7fd1', all: '#ffffff' };
const sideColor = (side) => SIDE_COLORS[side ?? 'all'] ?? '#ffffff';

function opposite(side) {
  const D = CONST.TOKEN_DISPOSITIONS;
  return side === D.HOSTILE ? D.FRIENDLY : D.HOSTILE;
}

export class ConditionPicker extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'pkf-condition-picker',
    classes: ['pkf-app', 'pkf-picker', 'pkf-condition-picker'],
    window: { title: 'PKF.Picker.TitleCondition', icon: 'fa-solid fa-shield-halved', resizable: true },
    position: { width: 700, height: 'auto' },
    actions: {
      choose: ConditionPicker._onChoose,
      remove: ConditionPicker._onRemove,
      info: ConditionPicker._onInfo,
      trigger: ConditionPicker._onTrigger
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/conditions.hbs` } };

  static groups = CONDITION_GROUPS;
  static noSide = false;

  async _prepareContext() {
    const scene = resolveScene();
    const shown = this.constructor.groups;
    const active = getConditions(scene).filter(c => shown.includes(CONDITIONS[c.id]?.group));
    const groups = shown.map(group => ({
      group,
      label: L(`Condition.Group.${group}`),
      tiles: Object.values(CONDITIONS).filter(d => d.group === group).map(def => ({
        id: def.id,
        icon: def.icon,
        name: defName(def),
        flavor: L(`Condition.${def.id}.Flavor`),
        style: styleVars(def),
        active: active.some(c => c.id === def.id),
        marks: active.filter(c => c.id === def.id).map(c => ({ color: sideColor(c.side), label: def.scope === 'battlefield' ? sideLabel(null) : sideLabel(c.side) })),
        needsWeather: !!def.requiresWeather
      }))
    }));
    const rows = active.map(c => {
      const def = CONDITIONS[c.id];
      return {
        key: c.key, icon: def.icon, name: defName(def), style: styleVars(def),
        side: def.scope === 'battlefield' ? sideLabel(null) : sideLabel(c.side),
        sideColor: sideColor(c.side),
        remaining: c.remaining ? F('Badge.Rounds', { n: c.remaining }) : L('Picker.Unlimited')
      };
    });
    const D = CONST.TOKEN_DISPOSITIONS;
    const controlled = canvas?.tokens?.controlled?.[0]?.document?.disposition;
    const userSide = controlled ?? D.FRIENDLY;
    return {
      sceneName: scene?.name ?? '—',
      groups,
      rows,
      hasRows: rows.length > 0,
      hasHazards: active.some(c => CONDITIONS[c.id]?.hazard),
      noSide: this.constructor.noSide,
      isChallenge: shown.includes('challenge'),
      sides: [D.FRIENDLY, D.NEUTRAL, D.HOSTILE].map(v => ({ value: v, label: sideLabel(v), selected: v === userSide }))
    };
  }

  static async _onChoose(event, target) {
    const id = target.closest('[data-id]')?.dataset.id;
    const def = CONDITIONS[id];
    if (!def) return;
    const el = this.element;
    const durRaw = el.querySelector('[name=duration]')?.value;
    const duration = durRaw === '' || durRaw === undefined ? undefined : Number(durRaw);
    const userSide = Number(el.querySelector('[name=side]')?.value ?? CONST.TOKEN_DISPOSITIONS.FRIENDLY);
    const side = def.scope === 'foe' ? opposite(userSide) : def.scope === 'user' ? userSide : null;

    let result = await addCondition(id, { duration, side });
    if (result.needsWeather) {
      const ok = await DialogV2.confirm({
        window: { title: L('Picker.NeedsWeatherTitle') },
        content: `<p>${F('Picker.NeedsWeatherText', { name: defName(def) })}</p>`
      });
      if (ok) result = await addCondition(id, { duration, side, force: true });
    }
    if (result.ok) this.render();
  }

  static async _onRemove(event, target) {
    const key = target.closest('[data-key]')?.dataset.key;
    if (key) await removeCondition(key);
    this.render();
  }

  static _onInfo(event, target) {
    const id = target.closest('[data-id]')?.dataset.id;
    new FieldInfo({ kind: 'condition', fieldId: id }).render(true);
  }

  static async _onTrigger() {
    const tokens = canvas?.tokens?.controlled ?? [];
    if (!tokens.length) return ui.notifications.warn(L('Notify.SelectToken'));
    for (const t of tokens) await triggerHazards(t.document);
  }
}

export class ChallengePicker extends ConditionPicker {
  static DEFAULT_OPTIONS = {
    id: 'pkf-challenge-picker',
    window: { title: 'PKF.Picker.TitleChallenge', icon: 'fa-solid fa-flag-checkered' }
  };
  static groups = ['challenge'];
  static noSide = true;
}

export const openPicker = (kind) => new ({ terrain: TerrainPicker, condition: ConditionPicker, time: TimePicker, environment: EnvPicker, challenge: ChallengePicker }[kind] ?? WeatherPicker)().render(true);

export class FieldInfo extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.kind = options.kind ?? null;
    this.fieldId = options.fieldId ?? null;
  }

  static DEFAULT_OPTIONS = {
    classes: ['pkf-app', 'pkf-info'],
    window: { title: 'PKF.Info.Title', icon: 'fa-solid fa-cloud-sun' },
    position: { width: 460, height: 'auto' },
    actions: {
      openHub: () => openHub(),
      openWeather: () => openPicker('weather'),
      openTerrain: () => openPicker('terrain'),
      openCondition: () => openPicker('condition'),
      openTime: () => openPicker('time'),
      openEnv: () => openPicker('environment'),
      openChallenge: () => openPicker('challenge')
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/info.hbs` } };

  async _prepareContext() {
    const cards = [];
    const kinds = this.kind ? [this.kind] : ['environment', 'time', 'weather', 'terrain', 'challenge', 'condition'];
    for (const kind of kinds) {
      if (kind === 'condition' || kind === 'challenge') {
        const inSlot = (id) => (CONDITIONS[id]?.group === 'challenge') === (kind === 'challenge');
        if (this.fieldId) {
          const def = CONDITIONS[this.fieldId];
          const act = getConditions().filter(c => c.id === this.fieldId);
          if (def) cards.push(fieldCardHTML(def, { remaining: act[0]?.remaining, side: def.scope === 'battlefield' || !act.length ? undefined : act[0].side }));
        } else {
          for (const c of getConditions().filter(c => inSlot(c.id))) {
            const def = CONDITIONS[c.id];
            cards.push(fieldCardHTML(def, { compact: true, remaining: c.remaining, side: def.scope === 'battlefield' ? undefined : c.side }));
          }
        }
        continue;
      }
      const state = getFieldState(kind);
      const id = (this.kind === kind && this.fieldId) || state?.id;
      const def = KINDS[kind][id];
      if (!def) continue;
      const isActive = state?.id === id;
      cards.push(fieldCardHTML(def, { remaining: isActive ? state.remaining : null, side: isActive ? state.side : undefined }));
    }
    return { cards, empty: L('Info.Empty'), isGM: game.user.isGM };
  }
}

export const HUD_SLOTS = ['environment', 'time', 'weather', 'terrain', 'challenge', 'condition'];
const SLOT_ICON = {
  environment: 'fa-solid fa-map', time: 'fa-solid fa-clock', weather: 'fa-solid fa-cloud-sun',
  terrain: 'fa-solid fa-mountain-sun', challenge: 'fa-solid fa-flag-checkered', condition: 'fa-solid fa-shield-halved'
};
const SLOT_EMPTY = {
  environment: 'Badge.SetEnv', time: 'Badge.SetTime', weather: 'Badge.SetWeather',
  terrain: 'Badge.SetTerrain', challenge: 'Badge.SetChallenge', condition: 'Badge.SetCondition'
};
const SLOT_TITLE = {
  environment: 'Picker.TitleEnv', time: 'Picker.TitleTime', weather: 'Picker.Title',
  terrain: 'Picker.TitleTerrain', challenge: 'Picker.TitleChallenge', condition: 'Picker.TitleCondition'
};

let hud;
const GAP = 14;

function sidebarLeft() {
  let left = Infinity;
  for (const sel of ['#sidebar-tabs', '#sidebar']) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (r && r.width > 0) left = Math.min(left, r.left);
  }
  if (left === Infinity) {
    const r = document.querySelector('#ui-right')?.getBoundingClientRect();
    if (r && r.width > 0) left = r.left;
  }
  return left === Infinity ? window.innerWidth - 320 : left;
}

function playersBox() {
  const r = document.querySelector('#players')?.getBoundingClientRect();
  return r && r.height > 0 ? r : null;
}

function itemPositions() {
  return foundry.utils.deepClone(game.settings.get(MODULE_ID, 'hudItemPositions') ?? {});
}

function layoutHud() {
  if (!hud) return;
  const anchor = game.settings.get(MODULE_ID, 'hudAnchor');
  hud.className = `pkf-anchor-${anchor}`;
  hud.style.left = hud.style.top = hud.style.right = hud.style.bottom = '';

  const vw = window.innerWidth, vh = window.innerHeight;
  switch (anchor) {
    case 'topRight':
    case 'bottomRight':
      hud.style.right = `${Math.max(vw - sidebarLeft() + GAP, GAP)}px`;
      break;
    case 'bottomLeft': {
      const p = playersBox();
      const left = p ? p.left : GAP;
      let top = p ? p.top : vh - 120;
      for (const sel of ['#hotbar', '#action-bar']) {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        if (r && r.height > 0 && r.left < left + 280 && r.right > left && r.bottom > top - 4 && r.top < top) top = r.top;
      }
      hud.style.left = `${left}px`;
      hud.style.bottom = `${vh - top + 8}px`;
      break;
    }
  }
  for (const el of document.querySelectorAll('.pkf-hud-free')) clampIntoView(el);
}

function clampIntoView(el) {
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const left = Math.min(Math.max(r.left, 0), window.innerWidth - Math.min(r.width, 60));
  const top = Math.min(Math.max(r.top, 0), window.innerHeight - Math.min(r.height, 30));
  if (left !== r.left) el.style.left = `${left}px`;
  if (top !== r.top) el.style.top = `${top}px`;
}

let layoutWatchers = false;
function watchLayout() {
  if (layoutWatchers) return;
  layoutWatchers = true;
  let frame = null;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = null; layoutHud(); });
  };
  const ro = new ResizeObserver(schedule);
  for (const sel of ['#sidebar', '#sidebar-tabs', '#ui-right', '#players', '#hotbar']) {
    const el = document.querySelector(sel);
    if (el) ro.observe(el);
  }
  window.addEventListener('resize', schedule);
  Hooks.on('collapseSidebar', () => {
    const t0 = performance.now();
    const step = () => { layoutHud(); if (performance.now() - t0 < 600) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  Hooks.on('renderPlayers', schedule);
  Hooks.on('renderPlayerList', schedule);
}

let listeners = false;
function registerHudListeners() {
  if (listeners) return;
  listeners = true;
  let drag = null;
  let clickTimer = null;

  document.addEventListener('pointerdown', ev => {
    const item = ev.target instanceof Element ? ev.target.closest('.pkf-hud-item') : null;
    if (!item || ev.button !== 0) return;
    const pill = ev.target.closest('.pkf-pill');
    const r = item.getBoundingClientRect();
    drag = { item, pill, x: ev.clientX, y: ev.clientY, left: r.left, top: r.top, moved: false, free: null };
    item.setPointerCapture?.(ev.pointerId);
  });

  document.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.free = detachItem(drag.item, drag.left, drag.top);
    }
    drag.free.style.left = `${Math.max(0, drag.left + dx)}px`;
    drag.free.style.top = `${Math.max(0, drag.top + dy)}px`;
  });

  document.addEventListener('pointerup', async () => {
    if (!drag) return;
    const { item, pill, moved, free } = drag;
    drag = null;
    const slot = item.dataset.slot;
    if (moved) {
      clampIntoView(free);
      const pos = itemPositions();
      pos[slot] = { left: free.style.left, top: free.style.top };
      await game.settings.set(MODULE_ID, 'hudItemPositions', pos);
      return;
    }
    if (!pill) return;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => {
      if (game.user.isGM) openPicker(slot);
      else new FieldInfo({ kind: slot, fieldId: pill.dataset.id }).render(true);
    }, 250);
  });

  document.addEventListener('contextmenu', ev => {
    const item = ev.target instanceof Element ? ev.target.closest('.pkf-hud-item') : null;
    if (!item) return;
    ev.preventDefault();
    const pill = ev.target.closest('.pkf-pill');
    new FieldInfo({ kind: item.dataset.slot, fieldId: pill?.dataset.id }).render(true);
  });

  document.addEventListener('dblclick', async ev => {
    const item = ev.target instanceof Element ? ev.target.closest('.pkf-hud-item') : null;
    if (!item) return;
    clearTimeout(clickTimer);
    const pos = itemPositions();
    if (!pos[item.dataset.slot]) return;
    delete pos[item.dataset.slot];
    await game.settings.set(MODULE_ID, 'hudItemPositions', pos);
    refreshBadge();
  });
}

function freeHolder(slot) {
  let el = document.getElementById(`pkf-hud-free-${slot}`);
  if (!el) {
    el = document.createElement('div');
    el.id = `pkf-hud-free-${slot}`;
    el.className = 'pkf-hud-free';
    document.body.append(el);
  }
  return el;
}

function detachItem(item, left, top) {
  const holder = freeHolder(item.dataset.slot);
  holder.style.left = `${left}px`;
  holder.style.top = `${top}px`;
  holder.hidden = false;
  holder.append(item);
  return holder;
}

function ensureHud() {
  if (hud?.isConnected) return hud;
  hud = document.createElement('div');
  hud.id = 'pkf-field-hud';
  document.body.append(hud);
  layoutHud();
  watchLayout();
  registerHudListeners();
  return hud;
}

const tipText = () => (game.user.isGM ? L('Badge.TooltipGM') : L('Badge.TooltipPlayer'));

function emptyPill(slot) {
  return `<button type="button" class="pkf-pill empty" title="${tipText()}"
    style="--pkf-color:#5d6b73;--pkf-ink:#ffffff;--pkf-glyph:#ffffff">
    <span class="pkf-badge-medal"><i class="${SLOT_ICON[slot]}"></i></span>
    <span class="pkf-badge-name">${L(SLOT_EMPTY[slot])}</span></button>`;
}

function pillHTML(kind, state) {
  const def = KINDS[kind][state.id];
  const extras = [];
  if (def?.sideBound) extras.push(sideLabel(state.side));
  if (state?.remaining) extras.push(F('Badge.Rounds', { n: state.remaining }));
  return `<button type="button" class="pkf-pill" style="${styleVars(def)}" title="${tipText()}">
    <span class="pkf-badge-medal"><i class="${def.icon}"></i></span>
    <span class="pkf-badge-name">${fieldName(kind, def.id)}</span>
    ${extras.map(e => `<span class="pkf-badge-rem">${e}</span>`).join('')}
  </button>`;
}

function chipsHTML(list) {
  const chips = list.map(c => {
    const def = CONDITIONS[c.id];
    const side = def.scope === 'battlefield' ? sideLabel(null) : sideLabel(c.side);
    const rem = c.remaining ? `<span class="pkf-chip-rem">${c.remaining}</span>` : '';
    const label = `${defName(def)} · ${side}${c.remaining ? ' · ' + F('Badge.Rounds', { n: c.remaining }) : ''}`;
    return `<button type="button" class="pkf-pill pkf-chip" data-id="${def.id}"
      style="${styleVars(def)};--pkf-side:${sideColor(def.scope === 'battlefield' ? null : c.side)}" title="${label}" aria-label="${label}">
      <span class="pkf-badge-medal"><i class="${def.icon}"></i></span>${rem}</button>`;
  }).join('');
  return `<div class="pkf-chips">${chips}</div>`;
}

function slotHTML(slot, scene) {
  const showEmpty = game.user.isGM && game.settings.get(MODULE_ID, 'showEmptyBadges');
  if (slot === 'condition' || slot === 'challenge') {
    const list = getConditions(scene).filter(c => (CONDITIONS[c.id]?.group === 'challenge') === (slot === 'challenge'));
    if (list.length) return chipsHTML(list);
    return showEmpty ? emptyPill(slot) : null;
  }
  const state = getFieldState(slot, scene);
  if (state) return pillHTML(slot, state);
  return showEmpty ? emptyPill(slot) : null;
}

export function refreshBadge() {
  const stack = ensureHud();
  const show = game.settings.get(MODULE_ID, 'showBadge') && canvas?.ready;
  const positions = itemPositions();
  let stacked = 0;
  stack.innerHTML = '';

  for (const slot of HUD_SLOTS) {
    const html = show ? slotHTML(slot, canvas.scene) : null;
    const pos = positions[slot];
    const holder = document.getElementById(`pkf-hud-free-${slot}`);
    if (!html) {
      if (holder) holder.hidden = true;
      continue;
    }
    const item = `<div class="pkf-hud-item" data-slot="${slot}">${html}</div>`;
    if (pos?.left && pos?.top) {
      const h = freeHolder(slot);
      h.innerHTML = item;
      h.style.left = pos.left;
      h.style.top = pos.top;
      h.hidden = false;
    } else {
      if (holder) holder.remove();
      stack.insertAdjacentHTML('beforeend', item);
      stacked++;
    }
  }
  stack.hidden = stacked === 0;
}

export function refreshHudPosition() {
  if (hud) layoutHud();
}

export async function resetHudPositions() {
  await game.settings.set(MODULE_ID, 'hudItemPositions', {});
  refreshBadge();
}

export class FieldHub extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'pkf-field-hub',
    classes: ['pkf-app', 'pkf-hub'],
    window: { title: 'PKF.Hub.Title', icon: 'fa-solid fa-cloud-sun-rain' },
    position: { width: 520, height: 'auto' },
    actions: {
      open: (event, target) => openPicker(target.closest('[data-kind]').dataset.kind),
      rules: () => new FieldInfo().render(true),
      resetHud: () => resetHudPositions()
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/hub.hbs` } };

  async _prepareContext() {
    const scene = resolveScene();
    const slots = HUD_SLOTS.map(kind => {
      let state = L('Hub.None');
      let style = '--pkf-color:#5d6b73;--pkf-ink:#ffffff;--pkf-glyph:#ffffff';
      let icon = SLOT_ICON[kind];
      let active = false;
      if (kind === 'condition' || kind === 'challenge') {
        const list = getConditions(scene).filter(c => (CONDITIONS[c.id]?.group === 'challenge') === (kind === 'challenge'));
        if (list.length) {
          active = true;
          state = list.map(c => defName(CONDITIONS[c.id])).join(', ');
          if (list.length === 1) { style = styleVars(CONDITIONS[list[0].id]); icon = CONDITIONS[list[0].id].icon; }
          else style = '--pkf-color:#4b5a63;--pkf-ink:#ffffff;--pkf-glyph:#ffffff';
        }
      } else {
        const st = getFieldState(kind, scene);
        const def = st ? KINDS[kind][st.id] : null;
        if (def) {
          active = true;
          style = styleVars(def);
          icon = def.icon;
          state = fieldName(kind, def.id) + (st.remaining ? ` · ${F('Badge.Rounds', { n: st.remaining })}` : '');
        }
      }
      return { kind, title: L(SLOT_TITLE[kind]), state, style, icon, active };
    });
    return { sceneName: scene?.name ?? '—', slots };
  }
}

export const openHub = () => new FieldHub().render(true);

export function refreshHub() {
  const app = foundry.applications.instances?.get('pkf-field-hub');
  if (app?.rendered) app.render();
}

export function registerSceneControl() {
  Hooks.on('getSceneControlButtons', controls => {
    if (!game.user.isGM) return;
    const tokens = controls.tokens ?? controls.token;
    if (!tokens?.tools) return;
    tokens.tools.pkfHub = {
      name: 'pkfHub', title: 'PKF.Hub.Title', icon: 'fa-solid fa-cloud-sun-rain',
      order: Object.keys(tokens.tools).length, button: true, visible: true, onChange: () => openHub()
    };
  });
}

export const WeatherInfo = FieldInfo;
