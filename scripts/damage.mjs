import { MODULE_ID, L, F, setting, typeName, effectivenessAgainst, effectivenessText, escapeHtml, sideOf, isGrounded } from './util.mjs';
import { CF, K, J, kType, kField, kWeather, effectivenessCF } from './chat-i18n.mjs';
import { getWeather, getTerrain, weatherName, defName, damageNotesFor, terrainAppliesToSide, activeConditions, conditionDamageNotes, sideLabel } from './state.mjs';
import { successRollData } from './dice.mjs';

const DAMAGE_TEMPLATE = 'systems/pokerole/templates/chat/damage-roll.html';

const EFFECTIVENESS_LEVEL = {
  tripleNotVeryEffective: -3, doubleNotVeryEffective: -2, notVeryEffective: -1, neutral: 0,
  superEffective: 1, doubleSuperEffective: 2, tripleSuperEffective: 3, immune: Number.NEGATIVE_INFINITY
};

function attrValue(actor, name) {
  return actor.getAnyAttribute?.(name)?.value ?? 0;
}

export async function rollDamageWithField(item, actor, token) {
  const POK = CONFIG.POKEROLE;
  const sys = item.system;
  const scene = token?.parent ?? canvas?.scene;
  const weather = getWeather(scene);
  const baseType = sys.type;

  let baseFormula = `${sys.power}-[def/sp.def]`;
  if (sys.dmgMod1 && sys.dmgMod1var) {
    const higher = attrValue(actor, sys.dmgMod1) < attrValue(actor, sys.dmgMod1var) ? sys.dmgMod1var : sys.dmgMod1;
    baseFormula = `${higher}+${sys.power}-[def/sp.def]+[STAB]`;
  } else if (sys.dmgMod1 || sys.dmgMod1var) {
    baseFormula = `${sys.dmgMod1 || sys.dmgMod1var}+${sys.power}-[def/sp.def]+[STAB]`;
  }

  let selectedTokens = Array.from(game.user.targets).filter(t => t.actor);
  if (['Foe', 'Random Foe', 'All Foes', 'Battlefield (Foes)'].includes(sys.target)) {
    selectedTokens = selectedTokens.filter(t => t.actor._id !== actor.id);
  }

  const sysSetting = (key) => { try { return game.settings.get('pokerole', key); } catch { return false; } };
  const isSingleTargetMove = ['Foe', 'Random Foe', 'Ally', 'One Ally'].includes(sys.target);
  if (isSingleTargetMove && sysSetting('enforceSingleTargetLimit')) {
    if (selectedTokens.length > 1) {
      ui.notifications.warn(F('Damage.SingleTargetLimit', { move: item.name, n: selectedTokens.length }));
      return false;
    }
  } else if (sysSetting('enforceTargetLimit')) {
    const maxTargets = Math.max(POK.rankProgression?.[actor.system.rank]?.maxTargets ?? 0, 1);
    if (selectedTokens.length > maxTargets) {
      ui.notifications.warn(F('Damage.RankTargetLimit', { name: actor.name, max: maxTargets, n: selectedTokens.length }));
      return false;
    }
  }

  const leechPercent = sys.heal?.type === 'leech' ? (sys.heal?.amount ?? 0) : 0;
  const targetNames = selectedTokens.map(t => t.actor.name).join(', ');

  const terrainDef = getTerrain(scene);
  const terrain = terrainDef && terrainAppliesToSide(scene, sideOf(token, actor)) ? terrainDef : null;
  const moveCategories = String(sys.category ?? '').split('/');
  const isDamaging = moveCategories.some(cat => cat === 'physical' || cat === 'special');

  const battleConds = activeConditions(scene, { battlefieldOnly: true }).map(c => c.def);
  let moveType = baseType;
  for (const def of battleConds) if (def.convertType?.[baseType]) moveType = def.convertType[baseType];

  const forceFieldsFor = (defToken) => {
    const side = sideOf(defToken?.document ?? defToken, defToken?.actor);
    return activeConditions(scene, { side })
      .filter(c => c.def.scope !== 'battlefield' && moveCategories.some(cat => c.def.forceField?.includes(cat)))
      .map(c => c.def);
  };

  const noCritFor = (defToken) => {
    const side = sideOf(defToken?.document ?? defToken, defToken?.actor);
    return activeConditions(scene, { side }).find(c => c.def.noCrits && c.def.scope !== 'battlefield')?.def ?? null;
  };

  const ctx = {
    item, actor, token, scene, weather, terrain,
    conditions: battleConds,
    baseType,
    moveType,
    capSuperEffective: battleConds.some(d => d.noSuperEffectiveFrom?.includes(moveType)),
    noGroundImmunity: moveType === 'ground' && battleConds.some(d => d.groundEveryone),
    power: sys.power ?? 0,
    poolBonus: 0,
    diceSources: [],
    damageReduction: weather?.damageReduction?.[moveType] ?? 0,
    ignoreWeakness: weather?.noSuperEffective ?? [],
    notes: [
      ...damageNotesFor(weather, moveType),
      ...damageNotesFor(terrain, moveType),
      ...battleConds.flatMap(def => conditionDamageNotes(def, baseType, moveType))
    ]
  };
  if (isDamaging) {
    const seen = new Set();
    for (const t of selectedTokens) {
      for (const def of forceFieldsFor(t)) {
        const k = `${def.id}:${t.document.disposition}`;
        if (seen.has(k)) continue;
        seen.add(k);
        ctx.notes.push(F('Damage.NoteForceField', { name: defName(def), side: sideLabel(t.document.disposition) }));
      }
      const lucky = noCritFor(t);
      const lk = `luck:${t.document.disposition}`;
      if (lucky && !seen.has(lk)) {
        seen.add(lk);
        ctx.notes.push(F('Damage.NoteNoCrit', { name: defName(lucky), side: sideLabel(t.document.disposition) }));
      }
    }
  }
  for (const def of [weather, terrain, ...battleConds]) {
    const n = (def?.damageDice?.[moveType] ?? 0) + (def?.damageDiceAll ?? 0);
    if (n && isDamaging) {
      ctx.poolBonus += n;
      ctx.diceSources.push({ n, name: defName(def), icon: def.icon, def });
    }
  }
  if (isDamaging && [terrain, ...battleConds].some(def => def?.powerZero?.includes(moveType))) ctx.power = 0;
  Hooks.callAll('pokeroleField.preDamageRoll', ctx);
  moveType = ctx.moveType;

  let content = await foundry.applications.handlebars.renderTemplate(DAMAGE_TEMPLATE, {
    baseFormula,
    enemyDef: 0,
    ignoreDefenses: sys.attributes?.ignoreDefenses,
    stab: sys.stab,
    effectiveness: 'neutral',
    effectivenessList: {
      tripleNotVeryEffective: L('Eff.Opt.m3'), doubleNotVeryEffective: L('Eff.Opt.m2'),
      notVeryEffective: L('Eff.Opt.m1'), neutral: L('Eff.Opt.0'),
      superEffective: L('Eff.Opt.p1'), doubleSuperEffective: L('Eff.Opt.p2'), tripleSuperEffective: L('Eff.Opt.p3')
    },
    targetNames,
    hasLeechHeal: leechPercent > 0,
    painPenalty: actor.system.painPenalty ?? 'none',
    painPenalties: Object.fromEntries(Object.entries(POK.i18n?.painPenalties ?? {}).map(([k, v]) => [k, game.i18n.localize(v)]))
  });

  const hasFieldNotes = ctx.notes.length > 0 || ctx.poolBonus !== 0 || ctx.power !== (sys.power ?? 0);
  if (hasFieldNotes) {
    const active = [weather, terrain].filter(Boolean);
    const title = active.length
      ? active.map(d => `<i class="${d.icon}"></i> ${defName(d)}`).join(' &nbsp;+&nbsp; ')
      : `<i class="fa-solid fa-cloud-sun"></i> ${L('Damage.FieldTitle')}`;
    const block = `<fieldset class="pkf-dialog-field" style="--pkf-color:${(active[0] ?? {}).color ?? '#888'}">
      <legend>${title}</legend>
      <ul>${ctx.notes.map(n => `<li>${n}</li>`).join('')}</ul>
      <div class="form-group"><label>${L('Damage.ApplyField')}</label>
        <input type="checkbox" name="pkfApplyField" checked/></div>
    </fieldset>`;
    content = content.replace('<form>', `<form>${block}`);
  }

  const readForm = (button) => new foundry.applications.ux.FormDataExtended(button.form).object;
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: F('Damage.DialogTitle', { move: item.name }) },
    classes: ['standard-form', 'pkf-damage-dialog'],
    content,
    buttons: [
      { action: 'holdBack', label: L('Damage.HoldBack'), callback: (event, button) => [readForm(button), 'holdBack'] },
      { action: 'normal', label: L('Damage.Normal'), default: true, callback: (event, button) => [readForm(button), 'normal'] },
      { action: 'crit', label: L('Damage.Crit'), callback: (event, button) => [readForm(button), 'crit'] }
    ],
    rejectClose: false
  });
  const [fd, damageType] = Array.isArray(result) ? result : [null, false];
  if (!fd) return false;
  let { enemyDef, stab, effectiveness, painPenalty, poolBonus, constantBonus, applyLeechHeal, rerollBonus } = fd;
  poolBonus = Number(poolBonus) || 0;
  constantBonus = Number(constantBonus) || 0;
  rerollBonus = Number(rerollBonus) || 0;
  enemyDef = Number(enemyDef) || 0;
  const applyField = hasFieldNotes ? !!fd.pkfApplyField : true;

  if (painPenalty) constantBonus -= POK.painPenalties[painPenalty] ?? 0;
  if (stab) poolBonus += POK.CONST.STAB_BONUS;
  if (damageType === 'crit') poolBonus += POK.CONST.CRIT_BONUS;
  if (applyField) poolBonus += ctx.poolBonus;

  const power = applyField ? ctx.power : (sys.power ?? 0);
  let rollCountBeforeDef = power + poolBonus;
  if (sys.dmgMod1 && sys.dmgMod1var) {
    rollCountBeforeDef += Math.max(attrValue(actor, sys.dmgMod1), attrValue(actor, sys.dmgMod1var));
  } else if (sys.dmgMod1 || sys.dmgMod1var) {
    rollCountBeforeDef += attrValue(actor, sys.dmgMod1 || sys.dmgMod1var);
  }
  if (sys.attributes?.ignoreDefenses) enemyDef = 0;

  const chatData = { speaker: ChatMessage.implementation.getSpeaker({ actor, token }) };
  const damageTypeText = damageType === 'crit' ? CF('Damage.CritText') + ' ' : damageType === 'holdBack' ? CF('Damage.HoldBackText') + ' ' : '';
  const factor = damageType === 'holdBack' ? 0.5 : 1;
  const minAfterReduction = Number(setting('minDamageAfterReduction')) || 0;
  const reduction = applyField ? ctx.damageReduction : 0;
  const ignoreWeakness = applyField ? ctx.ignoreWeakness : [];

  let out = '';
  if (applyField) {
    for (const src of ctx.diceSources) {
      const key = src.n < 0 ? 'Damage.ChatDiceMinus' : 'Damage.ChatDice';
      out += `<p class="pkf-note"><i class="${src.icon}"></i> ${CF(key, { n: Math.abs(src.n), weather: src.def ? kField(src.def) : src.name })}</p>`;
    }
    if (power !== (sys.power ?? 0)) {
      const src = [terrain, ...battleConds].find(def => def?.powerZero?.includes(moveType));
      out += `<p class="pkf-note"><i class="${src?.icon ?? 'fa-solid fa-mountain-sun'}"></i> ${CF('Damage.ChatPower', { n: power, name: kField(src) })}</p>`;
    }
    if (moveType !== baseType) out += `<p class="pkf-note"><i class="fa-solid fa-bolt-lightning"></i> ${CF('Damage.ChatConvert', { from: kType(baseType), to: kType(moveType) })}</p>`;
  }

  const damageUpdates = [];
  const healUpdates = [];
  let lastDamage = 0;
  let damageBeforeEffectiveness = 0;
  const rerollBlocks = [];

  const finishDamage = (rollResult, eff) => {
    let dmg = rollResult > 0 ? Math.max(Math.floor(rollResult * factor), 1) : 1;
    damageBeforeEffectiveness = dmg;
    if (rollResult <= 0 && eff > 0) eff = 0;
    dmg += eff;
    dmg = Math.max(dmg, 0);
    let reducedBy = 0;
    if (reduction && dmg > 0) {
      const after = Math.max(dmg - reduction, minAfterReduction);
      reducedBy = dmg - after;
      dmg = after;
    }
    return { dmg, eff, reducedBy };
  };

  if (selectedTokens.length === 0) {
    const [rollResult, part] = await  successRollData(Math.max(rollCountBeforeDef - enemyDef, 1), undefined, chatData, constantBonus, rerollBonus);
    out += '<hr>' + part.content;
    const level = EFFECTIVENESS_LEVEL[effectiveness] ?? 0;
    const { dmg, reducedBy } = finishDamage(rollResult, level);
    const t = effectivenessCF(level);
    if (t) out += `<p><b>${t}</b></p>`;
    if (reducedBy) out += `<p class="pkf-note">${CF('Damage.ChatReduced', { n: reducedBy, weather: kWeather(weather?.id) })}</p>`;
    out += `<p class="pkf-dmg-line">${damageTypeText}${CF('Damage.Deals', { n: dmg })}</p>`;
    rerollBlocks.push({ base: damageBeforeEffectiveness, dmg, target: null, immune: level === -Infinity });
    lastDamage = dmg;
  } else {
    let leechHp = 0;
    for (const defToken of selectedTokens) {
      const defender = defToken.actor;
      let defStat = 0;
      if (!sys.attributes?.ignoreDefenses) {
        defStat = sys.category === 'special' && !sys.attributes?.resistedWithDefense
          ? defender.system.derived.spDef.value
          : defender.system.derived.def.value;
      }
      const luckyBy = damageType === 'crit' && applyField && isDamaging ? noCritFor(defToken) : null;
      const critMalus = luckyBy ? POK.CONST.CRIT_BONUS : 0;
      const [rollResult, part] = await successRollData(Math.max(rollCountBeforeDef - defStat - critMalus, 1), undefined, chatData, constantBonus, rerollBonus);
      out += '<hr>' + part.content;

      const effOpts = { noImmunity: applyField && ctx.noGroundImmunity };
      const effFull = effectivenessAgainst(moveType, defender, [], effOpts);
      const effWeather = effectivenessAgainst(moveType, defender, ignoreWeakness, effOpts);
      const effUsed = applyField && ctx.capSuperEffective ? Math.min(effWeather, 0) : effWeather;
      const shields = applyField && isDamaging ? forceFieldsFor(defToken) : [];

      const computeTarget = (effIn, { ignoreForceField = false } = {}) => {
        const r = finishDamage(rollResult, effIn);
        let shield = null;
        if (!ignoreForceField && shields.length && r.dmg > 0) { r.dmg -= 1; shield = shields[0]; }
        return { ...r, shieldBy: shield };
      };
      let { dmg, eff, reducedBy, shieldBy } = computeTarget(effUsed);

      const tctx = {
        ctx, defender, defenderToken: defToken, rollResult, effectiveness: eff, damage: dmg, notes: [],
        attacker: actor, attackerToken: token, item, moveType, baseType, isDamaging, damageType, applyField,
        category: sys.category, effectivenessFull: effFull, critBlocked: !!luckyBy, forceField: shieldBy, heal: [],
        recalc: (effIn, opts) => {
          const r = computeTarget(effIn, opts);
          shieldBy = r.shieldBy;
          reducedBy = r.reducedBy;
          tctx.forceField = r.shieldBy;
          return r;
        }
      };
      Hooks.callAll('pokeroleField.damageTarget', tctx);
      dmg = Math.max(Number(tctx.damage) || 0, 0);
      eff = tctx.effectiveness;
      for (const h of tctx.heal ?? []) if (h?.amount > 0) healUpdates.push(h);

      const t = effectivenessCF(eff);
      if (t) out += `<p><b>${t}</b></p>`;
      if (effFull > effWeather && rollResult > 0) out += `<p class="pkf-note">${CF('Damage.ChatNoSE', { weather: kWeather(weather?.id) })}</p>`;
      if (effWeather > effUsed && rollResult > 0) {
        const src = battleConds.find(def => def.noSuperEffectiveFrom?.includes(moveType));
        out += `<p class="pkf-note"><i class="${src?.icon}"></i> ${CF('Damage.ChatNoSEFrom', { name: kField(src) })}</p>`;
      }
      if (luckyBy) out += `<p class="pkf-note"><i class="${luckyBy.icon}"></i> ${CF('Damage.ChatNoCrit', { name: kField(luckyBy) })}</p>`;
      if (shieldBy) out += `<p class="pkf-note"><i class="${shieldBy.icon}"></i> ${CF('Damage.ChatForceField', { name: kField(shieldBy) })}</p>`;
      if (reducedBy) out += `<p class="pkf-note">${CF('Damage.ChatReduced', { n: reducedBy, weather: kWeather(weather?.id) })}</p>`;
      for (const n of tctx.notes) out += `<p class="pkf-note">${n}</p>`;

      const name = defender.name;
      const typeText = luckyBy ? '' : damageTypeText;
      rerollBlocks.push({ base: damageBeforeEffectiveness, dmg, target: dmg > 0 ? { actorId: defender.id, tokenUuid: defToken.document.uuid } : null, immune: eff === -Infinity });
      if (dmg > 0) {
        damageUpdates.push({ actorId: defender.id, tokenUuid: defToken.document.uuid, damage: dmg });
        out += `<p class="pkf-dmg-line">${typeText}${CF('Damage.Took', { name, n: dmg })}</p>`;
      } else {
        out += `<p class="pkf-dmg-line">${typeText}${CF('Damage.NoDamage', { name })}</p>`;
      }
      if (applyLeechHeal) leechHp += Math.floor(dmg / 2);
      lastDamage = dmg;
    }

    if (applyLeechHeal && leechHp > 0) {
      const oldHp = actor.system.hp.value;
      const newHp = Math.min(oldHp + leechHp, actor.system.hp.max);
      await (token?.actor ?? actor).update({ 'system.hp.value': newHp });
      out += `<p>${CF('Damage.Healed', { name: token?.name ?? actor.name, n: newHp - oldHp })}</p>`;
    }
  }

  if (lastDamage > 0 || damageUpdates.length || healUpdates.length) {
    out += '<div class="pokerole"><div class="action-buttons">';
    if (damageUpdates.length) {
      out += `<button class="chat-action" data-action="applyDamage" data-damage-updates='${JSON.stringify(damageUpdates)}'>${CF('Damage.Apply')}</button>`;
    }
    for (const h of healUpdates) {
      const data = escapeHtml(JSON.stringify([{ actorId: h.actorId, tokenUuid: h.tokenUuid, amount: h.amount }]));
      const label = h.label ? escapeHtml(h.label) : CF('Damage.HealButton', { n: h.amount });
      out += `<button class="pkf-action" data-pkf-action="heal" data-heals="${data}">${label}</button>`;
    }
    if (sys.attributes?.recoil || ctx.forceRecoil) {
      const tokenAttr = token ? `data-token-uuid="${token.uuid}"` : '';
      out += `<button class="chat-action" data-action="recoil" data-actor-id="${actor.id}" ${tokenAttr} data-damage-before-effectiveness="${damageBeforeEffectiveness}">${CF('Damage.Recoil')}</button>`;
    }
    out += '</div></div>';
  }

  await ChatMessage.implementation.create({
    ...chatData,
    content: out,
    flavor: CF('Damage.DialogTitle', { move: item.name }),
    flags: { [MODULE_ID]: {
      weather: applyField ? weather?.id ?? null : null,
      reroll: { factor, blocks: rerollBlocks, leech: !!applyLeechHeal }
    } }
  });
  return true;
}

export function moveFailsInWeather(item, scene) {
  const weather = getWeather(scene);
  if (!weather?.failMoves?.length) return null;
  return weather.failMoves.includes(item.system?.type) ? weather : null;
}

export async function announceMoveFailure(item, actor, token, weather, consumeAction) {
  if (consumeAction && game.settings.get('pokerole', 'combatResourceAutomation')) {
    await actor.increaseActionCount?.();
    await item.update?.({ 'system.usedInRound': true });
  }
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor, token }),
    content: `<div class="pkf-chat pkf-fail" style="--pkf-color:${weather.color};--pkf-ink:${weather.ink}">
      <p><i class="${weather.icon}"></i> ${CF('Chat.MoveFails', { move: item.name, type: kType(item.system.type), weather: kField(weather) })}</p>
    </div>`
  });
}

export function moveBlockedByTerrain(item, actor, scene) {
  const terrain = getTerrain(scene);
  const rule = terrain?.blockReactions;
  if (!rule) return null;
  const a = item.system?.attributes ?? {};
  if (!a.reactionMove && !a.lateReactionMove) return null;
  if (rule.groundedOnly && !isGrounded(actor)) return null;
  return terrain;
}

export async function announceMoveBlocked(item, actor, token, terrain) {
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor, token }),
    content: `<div class="pkf-chat pkf-fail" style="--pkf-color:${terrain.color};--pkf-ink:${terrain.ink}">
      <p><i class="${terrain.icon}"></i> ${CF('Chat.ReactionBlocked', { name: token?.name ?? actor.name, move: item.name, terrain: kField(terrain) })}</p>
    </div>`
  });
}
