import { MODULE_ID, L, F, setting, escapeHtml } from './util.mjs';
import { KINDS, setField, addCondition, defName, styleVars, resolveScene } from './state.mjs';
import { IGNORE_TIME_MOVES } from './times.mjs';
import { CF, kField, speakerFlag } from './chat-i18n.mjs';

const SOCKET = `module.${MODULE_ID}`;

const NAME_MAP = {
  weather: {
    sunny: ['Sunny Day', 'Sonnentag', 'Max Flare'],
    rain: ['Rain Dance', 'Regentanz', 'Max Geyser'],
    sandstorm: ['Sandstorm', 'Sandsturm', 'Max Rockfall'],
    hail: ['Hail', 'Hagelsturm', 'Max Hailstorm'],
    snow: ['Snowscape', 'Schneelandschaft']
  },
  terrain: {
    electric: ['Electric Terrain', 'Elektrofeld', 'Max Lightning'],
    grassy: ['Grassy Terrain', 'Grasfeld', 'Max Overgrowth'],
    misty: ['Misty Terrain', 'Nebelfeld', 'Max Starfall'],
    psychic: ['Psychic Terrain', 'Psychofeld', 'Max Mindstorm']
  },
  condition: {
    gravity: ['Gravity', 'Erdanziehung'],
    ionDeluge: ['Ion Deluge', 'Ionenschauer'],
    mudSport: ['Mud Sport', 'Lehmsuhler'],
    waterSport: ['Water Sport', 'Nassmacher'],
    trickRoom: ['Trick Room', 'Bizarroraum'],
    wonderRoom: ['Wonder Room', 'Wunderraum'],
    reflect: ['Reflect', 'Reflektor', 'Baddy Bad'],
    lightScreen: ['Light Screen', 'Lichtschild'],
    auroraVeil: ['Aurora Veil', 'Auroraschleier'],
    safeguard: ['Safeguard', 'Bodyguard'],
    luckyChant: ['Lucky Chant', 'Beschwörung'],
    mist: ['Mist', 'Weißnebel'],
    tailwind: ['Tailwind', 'Rückenwind'],
    spikes: ['Spikes', 'Stachler'],
    stealthRock: ['Stealth Rock', 'Tarnsteine', 'G-Max Stonesurge'],
    stickyWeb: ['Sticky Web', 'Klebenetz'],
    toxicSpikes: ['Toxic Spikes', 'Giftspitzen']
  }
};

const LOOKUP = new Map();
for (const [kind, map] of Object.entries(NAME_MAP)) {
  for (const [id, names] of Object.entries(map)) for (const n of names) LOOKUP.set(n.toLowerCase(), { kind, id });
}

export function fieldSpecForItem(item) {
  if (!item || item.type !== 'move') return null;
  const flag = item.getFlag?.(MODULE_ID, 'sets');
  if (flag?.kind === 'none') return null;
  if (flag?.kind && KINDS[flag.kind]?.[flag.id]) return { kind: flag.kind, id: flag.id, duration: flag.duration ?? null };
  const hit = LOOKUP.get(item.name.trim().toLowerCase());
  return hit ? { ...hit, duration: null } : null;
}

function opposite(side) {
  const D = CONST.TOKEN_DISPOSITIONS;
  return side === D.HOSTILE ? D.FRIENDLY : D.HOSTILE;
}

function defaultDuration(kind, def) {
  if (kind === 'weather') return setting('moveWeatherDuration');
  if (kind === 'terrain') return setting('terrainDuration');
  return def.defaultDuration;
}

export async function applyFieldFromMove(spec) {
  if (!game.user.isGM) return requestFromGM(spec);
  const { kind, id } = spec;
  const def = KINDS[kind]?.[id];
  if (!def) return { ok: false };
  const scene = (spec.sceneId && game.scenes.get(spec.sceneId)) || resolveScene();
  const hookCtx = { kind, id, def, spec, duration: spec.duration ?? defaultDuration(kind, def), actor: null, notes: [] };
  try { hookCtx.actor = spec.actorUuid ? await fromUuid(spec.actorUuid) : null; } catch {  }
  if (hookCtx.actor?.documentName !== 'Actor') hookCtx.actor = hookCtx.actor?.actor ?? null;
  Hooks.callAll('pokeroleField.preApplyMoveField', hookCtx);
  const duration = hookCtx.duration;
  const D = CONST.TOKEN_DISPOSITIONS;
  const userSide = spec.side ?? D.FRIENDLY;

  let result;
  if (kind === 'condition') {
    const side = def.scope === 'foe' ? opposite(userSide) : def.scope === 'user' ? userSide : null;
    result = await addCondition(id, { scene, side, duration });
  } else {
    const ignoreTimeOfDay = IGNORE_TIME_MOVES.includes(String(spec.moveName ?? '').trim().toLowerCase());
    result = await setField(kind, id, { scene, duration, side: userSide, ignoreTimeOfDay });
  }

  if (!result.ok && (result.blocked || result.needsWeather || result.nightBlocked || result.indoorBlocked)) {
    const reason = result.blocked ? 'MoveField.Blocked' : result.nightBlocked ? 'MoveField.Night'
      : result.indoorBlocked ? 'MoveField.Indoor' : 'MoveField.NeedsWeather';
    await ChatMessage.implementation.create({
      speaker: { alias: L('Chat.SpeakerCondition') },
      flags: { [MODULE_ID]: speakerFlag('Chat.SpeakerCondition') },
      content: `<div class="pkf-chat pkf-fail" style="${styleVars(def)}">
        <p><i class="${def.icon}"></i> ${CF(reason, { move: spec.moveName ?? '', name: kField(def) })}</p></div>`
    });
  }
  return result;
}

function requestFromGM(spec) {
  if (!game.users.activeGM) {
    ui.notifications.warn(L('Notify.NoGM'));
    return { ok: false };
  }
  game.socket.emit(SOCKET, { action: 'applyField', spec, userId: game.user.id });
  return { ok: true, requested: true };
}

export function registerMoveFieldSocket() {
  game.socket.on(SOCKET, async (data) => {
    if (game.user !== game.users.activeGM) return;
    if (data?.action !== 'applyField') return;
    const user = game.users.get(data.userId);
    const actor = data.spec?.actorUuid ? await fromUuid(data.spec.actorUuid) : null;
    if (actor && user && !actor.testUserPermission(user, 'OWNER')) return;
    await applyFieldFromMove(data.spec);
  });
}

export function fieldButtonHTML({ kind, id, duration = null }, { actorUuid = '', tokenUuid = '', moveName = '' } = {}) {
  const def = KINDS[kind]?.[id];
  if (!def) return '';
  const verb = L(`MoveField.Verb.${kind}`);
  return `<button type="button" class="pkf-action pkf-field-btn" data-pkf-action="moveField"
    data-kind="${kind}" data-id="${id}" ${duration ? `data-duration="${duration}"` : ''}
    data-actor-uuid="${escapeHtml(actorUuid)}" data-token-uuid="${escapeHtml(tokenUuid)}" data-move="${escapeHtml(moveName)}"
    style="${styleVars(def)}"><i class="${def.icon}"></i> ${verb}: ${defName(def)}</button>`;
}

export async function onMoveFieldButton(btn) {
  const { kind, id, duration, actorUuid, tokenUuid, move } = btn.dataset;
  const tokenDoc = tokenUuid ? await fromUuid(tokenUuid) : null;
  const actor = tokenDoc?.actor ?? (actorUuid ? await fromUuid(actorUuid) : null);
  if (actor && !(game.user.isGM || actor.isOwner)) return ui.notifications.warn(L('Notify.NotOwner'));
  const side = tokenDoc?.disposition ?? actor?.prototypeToken?.disposition ?? CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  btn.disabled = true;
  const res = await applyFieldFromMove({
    kind, id, duration: duration ? Number(duration) : null, side,
    sceneId: tokenDoc?.parent?.id ?? canvas?.scene?.id,
    actorUuid: actor?.uuid, moveName: move
  });
  if (res?.requested) ui.notifications.info(L('Notify.Requested'));
  setTimeout(() => { btn.disabled = false; }, 1500);
}

export function injectMoveCardButton(message, html) {
  if (!setting('moveButtons')) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  const card = root?.querySelector('.chat-card.item-card[data-item-id]');
  if (!card || card.querySelector('.pkf-field-btn')) return;
  const tid = card.dataset.tokenId;
  const tokenDoc = tid ? ((tid.includes('.') ? fromUuidSync(tid) : canvas?.scene?.tokens.get(tid)) ?? null) : null;
  const actor = tokenDoc?.actor ?? game.actors.get(card.dataset.actorId);
  const item = actor?.items.get(card.dataset.itemId);
  const spec = fieldSpecForItem(item);
  if (!spec) return;
  const btnHtml = `<div class="pkf-card-buttons">${fieldButtonHTML(spec, {
    actorUuid: actor?.uuid ?? '', tokenUuid: tokenDoc?.uuid ?? '', moveName: item.name
  })}</div>`;
  const buttons = card.querySelector('.card-buttons');
  if (buttons) buttons.insertAdjacentHTML('afterend', btnHtml);
  else card.insertAdjacentHTML('beforeend', btnHtml);
}

export function injectMoveSheetField(app, element) {
  const item = app.document ?? app.item;
  if (item?.type !== 'move') return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  const part = root?.querySelector('[data-application-part="effects"]');
  if (!part || part.querySelector('.pkf-sheet-field')) return;

  const flag = item.getFlag(MODULE_ID, 'sets') ?? {};
  const auto = !flag.kind ? fieldSpecForItem(item) : null;
  const current = flag.kind ? `${flag.kind}:${flag.id ?? ''}` : '';
  const opt = (value, label) => `<option value="${value}" ${value === current ? 'selected' : ''}>${escapeHtml(label)}</option>`;

  let options = opt('', auto ? F('MoveField.Auto', { name: defName(KINDS[auto.kind][auto.id]) }) : L('MoveField.AutoNone'));
  options += opt('none:', L('MoveField.None'));
  for (const kind of ['weather', 'terrain', 'condition']) {
    options += `<optgroup label="${escapeHtml(L(`MoveField.Group.${kind}`))}">`;
    for (const def of Object.values(KINDS[kind])) options += opt(`${kind}:${def.id}`, defName(def));
    options += '</optgroup>';
  }
  const editable = app.isEditable ?? item.isOwner;
  part.insertAdjacentHTML('beforeend', `
    <fieldset class="pkf-sheet-field">
      <legend><i class="fa-solid fa-cloud-sun-rain"></i> ${L('MoveField.SheetTitle')}</legend>
      <div class="form-group">
        <label>${L('MoveField.SheetSets')}</label>
        <select class="pkf-sets" ${editable ? '' : 'disabled'}>${options}</select>
      </div>
      <div class="form-group">
        <label>${L('MoveField.SheetDuration')}</label>
        <input type="number" class="pkf-sets-duration" min="0" step="1" value="${flag.duration ?? ''}" placeholder="${L('Picker.DurationDefault')}" ${editable ? '' : 'disabled'}/>
      </div>
      <p class="hint">${L('MoveField.SheetHint')}</p>
    </fieldset>`);

  const fs = part.querySelector('.pkf-sheet-field');
  const save = async () => {
    const [kind, id] = fs.querySelector('.pkf-sets').value.split(':');
    const durRaw = fs.querySelector('.pkf-sets-duration').value;
    if (!kind) return item.unsetFlag(MODULE_ID, 'sets');
    await item.setFlag(MODULE_ID, 'sets', { kind, id: id || null, duration: durRaw === '' ? null : Number(durRaw) });
  };
  fs.querySelectorAll('select, input').forEach(el => {
    el.addEventListener('change', ev => { ev.stopPropagation(); save(); });
    el.removeAttribute('name');
  });
}
