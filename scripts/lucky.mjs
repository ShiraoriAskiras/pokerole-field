import { MODULE_ID, L, F, setting, sceneOfActor, sideOf, tokenDocOf } from './util.mjs';
import { activeConditions, defName } from './state.mjs';

const MAX_AGE = 60_000;
let pending = null;

export function rerollSourceFor(actor, tokenDoc) {
  if (!actor || !setting('autoStats')) return null;
  const scene = tokenDoc?.parent ?? sceneOfActor(actor);
  if (!scene) return null;
  const side = sideOf(tokenDoc ?? tokenDocOf(actor), actor);
  return activeConditions(scene, { side }).find(c => c.def.freeRerolls && c.def.scope !== 'battlefield')?.def ?? null;
}

export function freeRerollsFor(actor, tokenDoc) {
  return rerollSourceFor(actor, tokenDoc)?.freeRerolls ?? 0;
}

function remember(actor, tokenDoc, skill = null) {
  pending = actor ? { actor, tokenDoc: tokenDoc ?? null, skill, time: Date.now() } : null;
}

function skillBonusFor(actor, tokenDoc, skill) {
  if (!skill || !actor || !setting('autoStats')) return null;
  const scene = tokenDoc?.parent ?? sceneOfActor(actor) ?? canvas?.scene;
  if (!scene) return null;
  const def = activeConditions(scene, { battlefieldOnly: true }).find(c => c.def.skillBonus?.[skill])?.def;
  return def ? { def, n: def.skillBonus[skill] } : null;
}

function actorFromSheet(el) {
  const appEl = el.closest('.application, .app');
  if (!appEl?.id) return null;
  const app = foundry.applications.instances?.get(appEl.id) ?? ui.windows?.[appEl.dataset.appid];
  const doc = app?.document ?? app?.actor ?? app?.object;
  return doc instanceof Actor ? doc : null;
}

function actorFromCard(card) {
  const tid = card.dataset.tokenId;
  const tokenDoc = tid ? ((tid.includes('.') ? fromUuidSync(tid) : canvas?.scene?.tokens.get(tid)) ?? null) : null;
  return { actor: tokenDoc?.actor ?? game.actors.get(card.dataset.actorId) ?? null, tokenDoc };
}

function actorFromSelection() {
  const token = canvas?.tokens?.controlled?.[0] ?? null;
  return { actor: token?.document.actor ?? game.user.character ?? null, tokenDoc: token?.document ?? null };
}

function onClickCapture(ev) {
  const el = ev.target instanceof Element ? ev.target : null;
  if (!el) return;

  const chatBtn = el.closest('button.chat-action[data-action]');
  if (chatBtn && ['clash', 'evade'].includes(chatBtn.dataset.action)) {
    const { actor, tokenDoc } = actorFromSelection();
    return remember(actor, tokenDoc);
  }
  const cardBtn = el.closest('.chat-card .card-buttons button[data-action]');
  if (cardBtn) {
    const { actor, tokenDoc } = actorFromCard(cardBtn.closest('.chat-card'));
    return remember(actor, tokenDoc);
  }

  const sheetActor = actorFromSheet(el);
  if (sheetActor && el.closest('button, a, [data-action], .rollable, [data-roll-attribute], [data-roll-skill]')) {
    return remember(sheetActor, tokenDocOf(sheetActor), el.closest('[data-roll-skill]')?.dataset.rollSkill ?? null);
  }
}

function onDialogRender(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0] ?? app?.element;
  const input = root?.querySelector?.('input[name="rerollBonus"]');
  if (!input || input.dataset.pkfLucky) return;
  const ctx = pending && Date.now() - pending.time < MAX_AGE ? pending : null;
  pending = null;
  if (!ctx) return;

  const bonus = skillBonusFor(ctx.actor, ctx.tokenDoc, ctx.skill);
  const pool = root.querySelector('input[name="poolBonus"]');
  if (bonus && pool && !pool.dataset.pkfSkill) {
    pool.value = (Number(pool.value) || 0) + bonus.n;
    pool.dataset.pkfSkill = String(bonus.n);
    (pool.closest('.form-group') ?? pool).insertAdjacentHTML('afterend',
      `<p class="pkf-lucky-hint" style="--pkf-color:${bonus.def.color}"><i class="${bonus.def.icon}"></i> ${F('Challenge.SkillHint', { n: bonus.n, name: defName(bonus.def) })}</p>`);
  }

  const source = rerollSourceFor(ctx.actor, ctx.tokenDoc);
  if (!source) return;
  const n = source.freeRerolls;
  input.value = (Number(input.value) || 0) + n;
  input.dataset.pkfLucky = String(n);
  const group = input.closest('.form-group') ?? input;
  group.insertAdjacentHTML('afterend',
    `<p class="pkf-lucky-hint" style="--pkf-color:${source.color}"><i class="${source.icon}"></i> ${F('Lucky.Hint', { n, name: defName(source) })}</p>`);
}

export function registerLuckyChant() {
  document.addEventListener('click', onClickCapture, true);
  for (const hook of ['renderDialogV2', 'renderDialog']) {
    Hooks.on(hook, (app, element) => {
      try { onDialogRender(app, element); } catch (err) { console.error(`${MODULE_ID} | lucky chant`, err); }
    });
  }
}
