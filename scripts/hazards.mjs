import { CF, K, kType, kField, kAttr, kAilment, effectivenessCF, speakerFlag } from './chat-i18n.mjs';
import { MODULE_ID, L, F, setting, isGrounded, effectivenessAgainst, effectivenessText, typeName, escapeHtml, sideOf, getActorTypes } from './util.mjs';
import { activeConditions, defName, styleVars } from './state.mjs';
import { CONDITIONS } from './conditions.mjs';
import { successRollData } from './dice.mjs';

export function typeImmuneToAilment(actor, ailment) {
  const table = CONFIG.POKEROLE?.typeMatchups ?? {};
  return getActorTypes(actor).some(t => table[t]?.ailmentImmunities?.includes(ailment));
}

export async function triggerHazards(tokenDoc, { scene } = {}) {
  const actor = tokenDoc?.actor;
  scene ??= tokenDoc?.parent;
  if (!actor || !scene) return;
  if (actor.type === 'trainer' && !setting('affectTrainers')) return;
  const side = sideOf(tokenDoc, actor);
  const hazards = activeConditions(scene, { side })
    .filter(c => c.def.hazard);
  if (!hazards.length) return;

  const name = escapeHtml(tokenDoc.name ?? actor.name);
  const rows = [];
  for (const { def } of hazards) {
    const h = def.hazard;
    const ctx = { actor, def, phase: 'hazard', affected: true };
    if (h.groundedOnly && !isGrounded(actor)) ctx.affected = false;
    Hooks.callAll('pokeroleField.isAffected', ctx);
    const head = `<i class="${def.icon}"></i> <b>${CF('Chat.Raw', { t: kField(def) })}</b>`;
    if (!ctx.affected) {
      rows.push(`<li><span>${head}</span><span class="pkf-hint">${CF('Hazard.NotAffected')}</span></li>`);
      continue;
    }

    if (h.damage) {
      let dmg = h.damage;
      let extra = '';
      if (h.damageType) {
        const eff = effectivenessAgainst(h.damageType, actor);
        dmg = eff === Number.NEGATIVE_INFINITY ? 0 : Math.max(dmg + eff, 0);
        const t = effectivenessCF(eff);
        if (t) extra = ` <small>${t}</small>`;
      }
      const typeLabel = h.damageType ? kType(h.damageType) : K('Round.Typeless');
      const upd = [{ actorId: actor.id, tokenUuid: tokenDoc.uuid, damage: dmg }];
      rows.push(`<li><span>${head}: ${CF('Hazard.Damage', { n: dmg, type: typeLabel })}${extra}</span>
        ${dmg > 0 ? `<button class="chat-action pkf-mini" data-action="applyDamage" data-damage-updates='${JSON.stringify(upd)}'>${CF('Damage.Apply')}</button>` : ''}</li>`);
    }

    if (h.statChange) {
      const statLabel = kAttr(h.statChange.stat);
      rows.push(`<li><span>${head}: ${CF('Hazard.Stat', { stat: statLabel, n: h.statChange.amount })}</span>
        <button class="pkf-action pkf-mini" data-pkf-action="hazardStat" data-token-uuid="${tokenDoc.uuid}"
          data-stat="${h.statChange.stat}" data-amount="${h.statChange.amount}">${CF('Hazard.Apply')}</button></li>`);
    }

    if (h.ailment) {
      if (typeImmuneToAilment(actor, h.ailment)) {
        rows.push(`<li><span>${head}</span><span class="pkf-hint">${CF('Hazard.TypeImmune')}</span></li>`);
      } else {
        rows.push(`<li><span>${head}: ${CF('Hazard.Ailment', { n: h.upgrade?.chanceDice ?? 0 })}</span>
          <button class="pkf-action pkf-mini" data-pkf-action="hazardAilment" data-token-uuid="${tokenDoc.uuid}" data-condition="${def.id}">
            <i class="fa-solid fa-dice"></i> ${CF('Hazard.Roll')}</button></li>`);
      }
    }
  }

  const first = hazards[0].def;
  await ChatMessage.implementation.create({
    speaker: { alias: L('Chat.SpeakerCondition') },
    content: `<div class="pkf-chat pokerole" style="${styleVars(first)}">
      <div class="pkf-chat-head"><i class="fa-solid fa-triangle-exclamation"></i> ${CF('Hazard.Title', { name: tokenDoc.name ?? actor.name })}</div>
      <ul class="pkf-rows">${rows.join('')}</ul></div>`,
    flags: { [MODULE_ID]: { hazard: true, ...speakerFlag('Chat.SpeakerCondition') } }
  });
}

async function actorFromButton(btn) {
  const tokenDoc = btn.dataset.tokenUuid ? await fromUuid(btn.dataset.tokenUuid) : null;
  const actor = tokenDoc?.actor;
  if (!actor) { ui.notifications.error(L('Notify.ActorMissing')); return {}; }
  if (!(game.user.isGM || actor.isOwner)) { ui.notifications.warn(L('Notify.NotOwner')); return {}; }
  return { actor, tokenDoc };
}

export async function applyHazardStat(btn) {
  const { actor, tokenDoc } = await actorFromButton(btn);
  if (!actor) return;
  const stat = btn.dataset.stat;
  const amount = Number(btn.dataset.amount);
  const currentMinus = Number(foundry.utils.getProperty(actor, `system.statChanges.${stat}.minus`)) || 0;
  if (amount < 0 && currentMinus >= Math.abs(amount)) {
    btn.disabled = true;
    return ui.notifications.info(L('Hazard.StatLimit'));
  }
  try {
    const changed = await actor.applyStatChange(stat, amount);
    if (changed === false) return ui.notifications.warn(L('Hazard.StatLimit'));
  } catch (err) {
    if (err.pkf) btn.disabled = true;
    return err.pkf ? ui.notifications.warn(err.message) : ui.notifications.error(err.message);
  }
  btn.disabled = true;
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor, token: tokenDoc }),
    content: `<div class="pkf-chat"><p>${CF('Hazard.StatApplied', { name: tokenDoc.name, stat: kAttr(stat), n: amount })}</p></div>`
  });
}

export async function applyHazardAilment(btn) {
  const { actor, tokenDoc } = await actorFromButton(btn);
  if (!actor) return;
  const def = CONDITIONS[btn.dataset.condition];
  const h = def?.hazard;
  if (!h) return;

  let ailment = h.ailment;
  const chatData = { speaker: ChatMessage.implementation.getSpeaker({ actor, token: tokenDoc }) };
  if (h.upgrade?.chanceDice) {
    const rolls = [];
    for (let i = 0; i < h.upgrade.chanceDice; i++) rolls.push((await new Roll('d6').evaluate()).total);
    const hit = rolls.some(r => r === 6);
    if (game.dice3d?.show) await game.dice3d.show({ throws: [{ dice: rolls.map(r => ({ result: r, resultLabel: r, type: 'd6', vectors: [], options: {} })) }] }, game.user, true);
    if (hit) ailment = h.upgrade.ailment;
    await ChatMessage.implementation.create({
      ...chatData,
      flavor: CF('Hazard.ChanceFlavor', { name: kField(def) }),
      content: `<b>${hit ? CF('Hazard.ChanceHit') : CF('Hazard.ChanceMiss')}</b>
        <div class="dice-tooltip"><div class="dice"><ol class="dice-rolls">${rolls.map(r => `<li class="roll die d6 ${r === 6 ? 'maxcd' : 'failcd'}">${r}</li>`).join('')}</ol></div></div>`
    });
  }

  if (actor.hasAilment(ailment)) {
    btn.disabled = true;
    return ui.notifications.info(L('Hazard.AlreadyHas'));
  }
  try {
    const other = ailment === 'poison' ? 'badlyPoisoned' : 'poison';
    if (actor.hasAilment(other) && ailment === 'badlyPoisoned') await actor.removeAilment(other);
    if (actor.hasAilment('badlyPoisoned') && ailment === 'poison') { btn.disabled = true; return; }
    await actor.applyAilment(ailment);
  } catch (err) {
    btn.disabled = true;
    return ui.notifications.warn(err.message);
  }
  btn.disabled = true;
  await ChatMessage.implementation.create({
    ...chatData,
    content: `<div class="pkf-chat"><p>${CF('Hazard.AilmentApplied', { name: tokenDoc.name, ailment: kAilment(ailment) })}</p></div>`
  });
}

export function registerHazardHooks() {
  Hooks.on('createCombatant', async (combatant) => {
    if (!setting('autoHazards')) return;
    if (game.user !== game.users.activeGM) return;
    if (!combatant.parent?.started || !combatant.token) return;
    await triggerHazards(combatant.token, { scene: combatant.token.parent });
  });
}
