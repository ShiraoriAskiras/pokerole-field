import { CF, K, kField, kAilment, speakerFlag } from './chat-i18n.mjs';
import { MODULE_ID, L, setting, hasAnyType, escapeHtml } from './util.mjs';
import { activeConditions, bumpConditionCounter, styleVars } from './state.mjs';
import { CONDITIONS } from './conditions.mjs';
import { successRollData } from './dice.mjs';
import { freeRerollsFor } from './lucky.mjs';
import { typeImmuneToAilment } from './hazards.mjs';

function combatantsOf(combat, { includeTrainers = false } = {}) {
  const list = [];
  for (const c of combat.turns ?? combat.combatants) {
    const actor = c.token?.actor ?? c.actor;
    if (!actor || c.isDefeated || actor.hasAilment?.('fainted')) continue;
    if (actor.type === 'trainer' && !includeTrainers && !setting('affectTrainers')) continue;
    list.push({ actor, tokenDoc: c.token });
  }
  return list;
}

function affected(actor, def, phase, immuneTypes = []) {
  const ctx = { actor, def, phase, affected: !hasAnyType(actor, immuneTypes) };
  Hooks.callAll('pokeroleField.isAffected', ctx);
  return ctx.affected;
}

const nameOf = (actor, tokenDoc) => escapeHtml(tokenDoc?.name ?? actor.name);

async function post(def, title, body) {
  await ChatMessage.implementation.create({
    speaker: { alias: L('Chat.SpeakerChallenge') },
    flags: { [MODULE_ID]: { challenge: def.id, ...speakerFlag('Chat.SpeakerChallenge') } },
    content: `<div class="pkf-chat pokerole" style="${styleVars(def)}">
      <div class="pkf-chat-head"><i class="${def.icon}"></i> ${title}</div>${body}</div>`
  });
}

export async function endOfRoundChallenges(combat, scene) {
  const challenges = activeConditions(scene, { battlefieldOnly: true }).map(c => c.def).filter(d => d.group === 'challenge');
  for (const def of challenges) {
    if (def.chanceAilment) await chanceAilmentRound(combat, def);
    if (def.balance) await checkRound(combat, def, def.balance, def.balance.successes);
    if (def.breath) {
      const n = await bumpConditionCounter(scene, def.id);
      const start = Math.max(Number(setting('underwaterStart')) || 1, 1);
      await checkRound(combat, def, def.breath, start + def.breath.step * (n - 1), n);
    }
  }
}

async function chanceAilmentRound(combat, def) {
  const rule = def.chanceAilment;
  const rows = [];
  for (const { actor, tokenDoc } of combatantsOf(combat)) {
    if (!affected(actor, def, 'endOfRound')) continue;
    const dice = [];
    for (let i = 0; i < rule.dice; i++) dice.push((await new Roll('d6').evaluate()).total);
    const hit = dice.includes(6);
    const faces = dice.map(d => `<span class="pkf-die ${d === 6 ? 'hit' : ''}">${d}</span>`).join('');
    let action;
    if (!hit) action = `<span class="pkf-hint">${CF('Challenge.Miss')}</span>`;
    else if (typeImmuneToAilment(actor, rule.ailment)) action = `<span class="pkf-hint">${CF('Hazard.TypeImmune')}</span>`;
    else if (actor.hasAilment?.(rule.ailment)) action = `<span class="pkf-hint">${CF('Hazard.AlreadyHas')}</span>`;
    else {
      action = `<button class="pkf-action pkf-mini" data-pkf-action="challengeAilment" data-ailment="${rule.ailment}"
        data-token-uuid="${tokenDoc?.uuid ?? ''}" data-actor-id="${actor.id}">${CF('Challenge.ApplyAilment', { ailment: kAilment(rule.ailment) })}</button>`;
    }
    rows.push(`<li><span>${nameOf(actor, tokenDoc)} <span class="pkf-dice">${faces}</span></span>${action}</li>`);
  }
  if (!rows.length) return;
  await post(def, CF('Challenge.EndTitle', { name: kField(def) }),
    `<p>${CF('Challenge.ChanceText', { n: rule.dice, ailment: kAilment(rule.ailment) })}</p><ul class="pkf-rows">${rows.join('')}</ul>`);
}

export async function applyChallengeAilment(btn) {
  const tokenDoc = btn.dataset.tokenUuid ? await fromUuid(btn.dataset.tokenUuid) : null;
  const actor = tokenDoc?.actor ?? game.actors.get(btn.dataset.actorId);
  if (!actor) return ui.notifications.error(L('Notify.ActorMissing'));
  if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn(L('Notify.NotOwner'));
  try {
    await actor.applyAilment(btn.dataset.ailment);
  } catch (err) {
    return ui.notifications.warn(err.message);
  } finally {
    btn.disabled = true;
  }
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor, token: tokenDoc }),
    content: `<div class="pkf-chat"><p>${CF('Hazard.AilmentApplied', { name: tokenDoc?.name ?? actor.name, ailment: kAilment(btn.dataset.ailment) })}</p></div>`
  });
}

function poolLabel(pool) {
  const i18n = CONFIG.POKEROLE?.i18n ?? {};
  return pool.map(p => {
    const key = i18n.attributes?.[p] ?? i18n.skills?.[p];
    return key ? { $k: key } : p;
  });
}

async function checkRound(combat, def, rule, successes, roundNo = null) {
  const rows = [];
  for (const { actor, tokenDoc } of combatantsOf(combat, { includeTrainers: !!rule.includeTrainers })) {
    if (!affected(actor, def, 'endOfRound', rule.immuneTypes)) continue;
    rows.push(`<li><span>${nameOf(actor, tokenDoc)}</span>
      <button class="pkf-action pkf-mini" data-pkf-action="challengeCheck" data-condition="${def.id}" data-successes="${successes}"
        data-token-uuid="${tokenDoc?.uuid ?? ''}" data-actor-id="${actor.id}"><i class="fa-solid fa-dice"></i> ${CF('Challenge.Roll')}</button></li>`);
  }
  if (!rows.length) return;
  const pool = rule.pool ?? [rule.attribute];
  const text = def.breath
    ? CF('Challenge.BreathText', { round: roundNo, s: successes })
    : CF('Challenge.BalanceText', { s: successes, n: rule.damage });
  await post(def, CF('Challenge.EndTitle', { name: kField(def) }),
    `<p>${text}</p><p class="pkf-hint">${CF('Challenge.Pool', { pool: { $j: poolLabel(pool).flatMap((p, i) => (i ? [' + ', p] : [p])) } })}</p>
     <ul class="pkf-rows">${rows.join('')}</ul>`);
}

function valueOf(actor, name) {
  const attr = actor.getAnyAttribute?.(name)?.value;
  if (attr !== undefined) return Number(attr) || 0;
  return Number(actor.getSkill?.(name)?.value ?? actor.system?.skills?.[name]?.value) || 0;
}

export async function rollChallengeCheck(btn) {
  const def = CONDITIONS[btn.dataset.condition];
  const rule = def?.balance ?? def?.breath;
  if (!rule) return;
  const tokenDoc = btn.dataset.tokenUuid ? await fromUuid(btn.dataset.tokenUuid) : null;
  const actor = tokenDoc?.actor ?? game.actors.get(btn.dataset.actorId);
  if (!actor) return ui.notifications.error(L('Notify.ActorMissing'));
  if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn(L('Notify.NotOwner'));

  const need = Number(btn.dataset.successes) || 1;
  const pool = (rule.pool ?? [rule.attribute]).reduce((n, p) => n + valueOf(actor, p), 0);
  const chatData = { speaker: ChatMessage.implementation.getSpeaker({ actor, token: tokenDoc }) };
  const flavor = CF('Challenge.CheckFlavor', { name: kField(def), s: need });
  const [successes, data] = await successRollData(pool, flavor, chatData, 0, freeRerollsFor(actor, tokenDoc));
  const name = tokenDoc?.name ?? actor.name;

  if (successes >= need) {
    data.content += `<p>${CF('Challenge.Passed', { name })}</p>`;
  } else if (def.breath) {
    const hp = Number(actor.system?.hp?.value) || 0;
    data.content += `<p>${CF('Challenge.Faints', { name })}</p>`;
    if (hp > 0) {
      const upd = [{ actorId: actor.id, tokenUuid: tokenDoc?.uuid, damage: hp }];
      data.content += `<div class="pokerole"><div class="action-buttons"><button class="chat-action" data-action="applyDamage" data-damage-updates='${JSON.stringify(upd)}'>${CF('Challenge.ApplyFaint')}</button></div></div>`;
    }
  } else {
    const upd = [{ actorId: actor.id, tokenUuid: tokenDoc?.uuid, damage: rule.damage }];
    data.content += `<p>${CF('Challenge.Falls', { name, n: rule.damage })}</p>
      <div class="pokerole"><div class="action-buttons"><button class="chat-action" data-action="applyDamage" data-damage-updates='${JSON.stringify(upd)}'>${CF('Damage.Apply')}</button></div></div>`;
  }
  await ChatMessage.implementation.create(data);
  btn.disabled = true;
}
