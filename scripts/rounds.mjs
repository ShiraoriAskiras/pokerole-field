import { freeRerollsFor } from './lucky.mjs';
import { endOfRoundChallenges } from './challenges.mjs';
import { CF, K, kType, kTypes, kField, kSide, kAttr, effectivenessCF, speakerFlag } from './chat-i18n.mjs';
import { MODULE_ID, L, F, setting, hasAnyType, typeName, effectivenessAgainst, effectivenessText, hasAbilityNamed, escapeHtml, sideOf } from './util.mjs';
import { getFieldState, weatherName, defName, sideLabel, setRemaining, setField, styleVars, tickConditions } from './state.mjs';
import { TERRAINS } from './terrains.mjs';
import { successRollData } from './dice.mjs';
import { WEATHERS } from './weathers.mjs';

function fieldCombatants(combat) {
  const list = [];
  for (const c of combat.turns ?? combat.combatants) {
    const actor = c.token?.actor ?? c.actor;
    if (!actor) continue;
    if (c.isDefeated || actor.hasAilment?.('fainted')) continue;
    if (actor.type === 'trainer' && !setting('affectTrainers')) continue;
    list.push({ combatant: c, actor, tokenDoc: c.token });
  }
  return list;
}

function isAffected(actor, weather, phase, rule) {
  const ctx = { actor, weather, phase, affected: true, reason: null };
  if (hasAnyType(actor, rule.immuneTypes ?? [])) ctx.affected = false;
  if (rule.immuneAbilities?.length && hasAbilityNamed(actor, rule.immuneAbilities)) ctx.affected = false;
  Hooks.callAll('pokeroleField.isAffected', ctx);
  return ctx.affected;
}

const weatherStyle = styleVars;

export async function onRoundAdvanced(combat) {
  const scene = combat.scene ?? canvas?.scene;
  if (!scene) return;
  const wState = getFieldState('weather', scene);
  const tState = getFieldState('terrain', scene);
  const weather = wState ? WEATHERS[wState.id] : null;
  const terrain = tState ? TERRAINS[tState.id] : null;

  if (weather?.endOfRound && setting('autoEndOfRound')) await endOfRoundDamage(combat, weather);
  if (terrain?.endOfRoundHeal && setting('autoEndOfRound')) await endOfRoundHeal(combat, terrain, tState.side);

  let weatherActive = !!weather;
  for (const [kind, state] of [['weather', wState], ['terrain', tState]]) {
    if (!state?.remaining) continue;
    const remaining = state.remaining - 1;
    if (remaining <= 0) {
      await setField(kind, null, { scene });
      if (kind === 'weather') weatherActive = false;
    } else {
      await setRemaining(kind, scene, remaining);
    }
  }

  if (setting('autoEndOfRound')) await endOfRoundChallenges(combat, scene);
  await tickConditions(scene);

  if (weatherActive && weather.startOfRound && setting('autoStartOfRound')) await startOfRoundChecks(combat, weather);
}

async function endOfRoundHeal(combat, def, side) {
  const amount = def.endOfRoundHeal.amount;
  const rows = [];
  const heals = [];
  for (const { actor, tokenDoc } of fieldCombatants(combat)) {
    if (def.sideBound && side !== null && side !== undefined && sideOf(tokenDoc, actor) !== side) continue;
    const ctx = { actor, def, phase: 'endOfRound', affected: true };
    Hooks.callAll('pokeroleField.isAffected', ctx);
    if (!ctx.affected) continue;
    const hp = actor.system?.hp;
    if (!hp || hp.value >= hp.max) continue;
    const heal = { actorId: actor.id, tokenUuid: tokenDoc?.uuid, amount };
    heals.push(heal);
    rows.push(`<li><span>${escapeHtml(tokenDoc?.name ?? actor.name)} <small>(${hp.value}/${hp.max})</small></span>
      <button class="pkf-action pkf-mini" data-pkf-action="heal" data-heals='${JSON.stringify([heal])}'>${CF('Round.HealOne', { n: amount })}</button></li>`);
  }
  if (!rows.length) return;
  const content = `<div class="pkf-chat pokerole" style="${styleVars(def)}">
    <div class="pkf-chat-head"><i class="${def.icon}"></i> ${CF('Round.HealTitle', { terrain: kField(def) })}</div>
    <p>${CF('Round.HealText', { n: amount, side: kSide(side) })}</p>
    <ul class="pkf-rows">${rows.join('')}</ul>
    <div class="action-buttons"><button class="pkf-action" data-pkf-action="heal" data-heals='${JSON.stringify(heals)}'>${CF('Round.HealAll')}</button></div>
  </div>`;
  await ChatMessage.implementation.create({ content, speaker: { alias: L('Chat.SpeakerTerrain') }, flags: { [MODULE_ID]: { endOfRoundHeal: def.id, ...speakerFlag('Chat.SpeakerTerrain') } } });
}

export async function applyHeals(button) {
  let heals;
  try { heals = JSON.parse(button.dataset.heals); } catch { return; }
  const lines = [];
  for (const h of heals) {
    const tokenDoc = h.tokenUuid ? await fromUuid(h.tokenUuid) : null;
    const actor = tokenDoc?.actor ?? game.actors.get(h.actorId);
    if (!actor) continue;
    if (!(game.user.isGM || actor.isOwner)) {
      ui.notifications.warn(L('Notify.NotOwner'));
      continue;
    }
    const { value, max } = actor.system.hp;
    const next = Math.min(value + h.amount, max);
    if (next === value) continue;
    await actor.update({ 'system.hp.value': next });
    lines.push(`<p>${CF('Damage.Healed', { name: tokenDoc?.name ?? actor.name, n: next - value })}</p>`);
  }
  button.disabled = true;
  if (lines.length) await ChatMessage.implementation.create({ content: `<div class="pkf-chat">${lines.join('')}</div>` });
}

async function endOfRoundDamage(combat, def) {
  const rule = def.endOfRound;
  const rows = [];
  const updates = [];
  for (const { actor, tokenDoc } of fieldCombatants(combat)) {
    if (!isAffected(actor, def, 'endOfRound', rule)) continue;
    let dmg = rule.damage;
    if (rule.damageType) {
      const eff = effectivenessAgainst(rule.damageType, actor);
      dmg = eff === Number.NEGATIVE_INFINITY ? 0 : Math.max(dmg + eff, 0);
    }
    if (dmg <= 0) continue;
    const upd = { actorId: actor.id, tokenUuid: tokenDoc?.uuid, damage: dmg };
    updates.push(upd);
    rows.push(`<li><span>${escapeHtml(tokenDoc?.name ?? actor.name)}</span>
      <button class="chat-action pkf-mini" data-action="applyDamage" data-damage-updates='${JSON.stringify([upd])}'>${CF('Round.ApplyOne', { n: dmg })}</button></li>`);
  }
  if (!rows.length) return;

  const content = `<div class="pkf-chat pokerole" style="${weatherStyle(def)}">
    <div class="pkf-chat-head"><i class="${def.icon}"></i> ${CF('Round.EndTitle', { weather: kField(def) })}</div>
    <p>${CF('Round.EndText', { n: rule.damage, immune: kTypes(rule.immuneTypes ?? []) })}</p>
    <ul class="pkf-rows">${rows.join('')}</ul>
    <p class="pkf-hint">${CF('Round.CoverHint')}</p>
    <div class="action-buttons"><button class="chat-action" data-action="applyDamage" data-damage-updates='${JSON.stringify(updates)}'>${CF('Round.ApplyAll')}</button></div>
  </div>`;
  await ChatMessage.implementation.create({ content, speaker: { alias: L('Chat.Speaker') }, flags: { [MODULE_ID]: { endOfRound: def.id, ...speakerFlag('Chat.Speaker') } } });
}

async function startOfRoundChecks(combat, def) {
  const rule = def.startOfRound;
  const rows = [];
  for (const { actor, tokenDoc } of fieldCombatants(combat)) {
    const score = actor.system?.attributes?.[rule.attribute]?.value ?? 0;
    if (score > rule.max) continue;
    if (!isAffected(actor, def, 'startOfRound', rule)) continue;
    const tokenAttr = tokenDoc ? `data-token-uuid="${tokenDoc.uuid}"` : '';
    rows.push(`<li><span>${escapeHtml(tokenDoc?.name ?? actor.name)}</span>
      <button class="pkf-action pkf-mini" data-pkf-action="weatherCheck" data-weather="${def.id}" data-actor-id="${actor.id}" ${tokenAttr}>
        <i class="fa-solid fa-dice"></i> ${CF('Round.CheckButton', { attr: kAttr(rule.attribute), n: score })}
      </button></li>`);
  }
  if (!rows.length) return;

  const content = `<div class="pkf-chat pokerole" style="${weatherStyle(def)}">
    <div class="pkf-chat-head"><i class="${def.icon}"></i> ${CF('Round.StartTitle', { weather: kField(def) })}</div>
    <p>${CF('Round.StartText', {
      attr: kAttr(rule.attribute), max: rule.max, s: rule.successes, n: rule.damage,
      type: rule.damageType ? kType(rule.damageType) : K('Round.Typeless')
    })}</p>
    <ul class="pkf-rows">${rows.join('')}</ul>
  </div>`;
  await ChatMessage.implementation.create({ content, speaker: { alias: L('Chat.Speaker') }, flags: { [MODULE_ID]: { startOfRound: def.id, ...speakerFlag('Chat.Speaker') } } });
}

export async function rollWeatherCheck(button) {
  const { weather: weatherId, actorId, tokenUuid } = button.dataset;
  const def = WEATHERS[weatherId];
  const rule = def?.startOfRound;
  if (!rule) return;
  const tokenDoc = tokenUuid ? await fromUuid(tokenUuid) : null;
  const actor = tokenDoc?.actor ?? game.actors.get(actorId);
  if (!actor) return ui.notifications.error(L('Notify.ActorMissing'));
  if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn(L('Notify.NotOwner'));

  const score = actor.system?.attributes?.[rule.attribute]?.value ?? 0;
  const chatData = { speaker: ChatMessage.implementation.getSpeaker({ actor, token: tokenDoc }) };
  const flavor = CF('Round.CheckFlavor', { attr: kAttr(rule.attribute), weather: kField(def), s: rule.successes });
  const [successes, data] = await successRollData(score, flavor, chatData, 0, freeRerollsFor(actor, tokenDoc));

  const name = tokenDoc?.name ?? actor.name;
  if (successes >= rule.successes) {
    data.content += `<p>${CF('Round.CheckPassed', { name })}</p>`;
  } else {
    let dmg = rule.damage;
    let effLine = '';
    if (rule.damageType) {
      const eff = effectivenessAgainst(rule.damageType, actor);
      const t = effectivenessCF(eff);
      if (t) effLine = `<p><b>${t}</b></p>`;
      dmg = eff === Number.NEGATIVE_INFINITY ? 0 : Math.max(dmg + eff, 0);
    }
    const typeLabel = rule.damageType ? kType(rule.damageType) : K('Round.Typeless');
    data.content += `${effLine}<p>${CF('Round.CheckFailed', { name, n: dmg, type: typeLabel })}</p>`;
    if (dmg > 0) {
      const upd = [{ actorId: actor.id, tokenUuid: tokenDoc?.uuid, damage: dmg }];
      data.content += `<div class="pokerole"><div class="action-buttons"><button class="chat-action" data-action="applyDamage" data-damage-updates='${JSON.stringify(upd)}'>${CF('Damage.Apply')}</button></div></div>`;
    }
  }
  await ChatMessage.implementation.create(data);
  button.disabled = true;
}
