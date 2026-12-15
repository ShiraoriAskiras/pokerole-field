import { CF, kField, speakerFlag } from './chat-i18n.mjs';
import { MODULE_ID, L, F, setting, hasAnyType, sceneOfActor, FieldBlockError, escapeHtml, blocksAilment, tokenDocOf, sideOf, isGrounded } from './util.mjs';
import { getWeather, getTerrain, getTime, defName, activeConditions } from './state.mjs';
import { rollDamageWithField, moveFailsInWeather, announceMoveFailure, moveBlockedByTerrain, announceMoveBlocked } from './damage.mjs';
import { onRoundAdvanced, rollWeatherCheck, applyHeals } from './rounds.mjs';
import { applyHazardStat, applyHazardAilment } from './hazards.mjs';
import { onMoveFieldButton } from './movefield.mjs';
import { applyChallengeAilment, rollChallengeCheck } from './challenges.mjs';

function patchChatCardAction() {
  const ItemCls = CONFIG.Item.documentClass;
  const original = ItemCls._onChatCardAction;
  if (typeof original !== 'function') {
    console.warn(`${MODULE_ID} | PokeroleItem._onChatCardAction nicht gefunden – Schadens-Integration inaktiv.`);
    return;
  }

  ItemCls._onChatCardAction = async function (event) {
    const button = event.currentTarget;
    const action = button?.dataset?.action;
    if (!['accuracy', 'damage'].includes(action)) return original.call(this, event);

    const card = button.closest('.chat-card');
    const message = game.messages.get(card?.closest('.message')?.dataset.messageId);
    if (!card || !message) return original.call(this, event);

    const { actor, token } = await this._getChatCardActor(card);
    if (!actor) return original.call(this, event);
    const stored = message.getFlag('pokerole', 'itemData');
    const item = stored ? new this(stored, { parent: actor }) : actor.items.get(card.dataset.itemId);
    if (!item || item.type !== 'move') return original.call(this, event);

    const scene = token?.parent ?? canvas?.scene;
    const failWeather = setting('autoMoveFail') ? moveFailsInWeather(item, scene) : null;
    const blockTerrain = !failWeather && setting('autoMoveFail') ? moveBlockedByTerrain(item, actor, scene) : null;
    const takeOver = failWeather || blockTerrain || (action === 'damage' && setting('autoDamage'));
    if (takeOver && action === 'accuracy' && (
      actor.hasAvailableActions?.() === false || item.system.usedInRound || actor.isMoveDisabled?.(item)
    )) return original.call(this, event);
    if (!takeOver) {
      const sources = action === 'accuracy' && !stored ? accuracyPenaltiesFor(item, scene) : [];
      const penalty = sources.reduce((n, s) => n + s.n, 0);
      if (!penalty) return original.call(this, event);
      const attrs = item.system.attributes ??= {};
      attrs.accuracyReduction = (Number(attrs.accuracyReduction) || 0) + penalty;
      for (const s of sources) ui.notifications.info(F(s.key, { move: item.name, n: s.n }));
      try {
        return await original.call(this, event);
      } finally {
        item.reset?.();
      }
    }

    event.preventDefault();
    if (!(game.user.isGM || message.isAuthor)) return ui.notifications.error(L('Notify.NotOwner'));

    button.disabled = true;
    try {
      if (failWeather) {
        await announceMoveFailure(item, actor, token, failWeather, action === 'accuracy' && setting('failConsumesAction'));
      } else if (blockTerrain) {
        await announceMoveBlocked(item, actor, token, blockTerrain);
      } else {
        await rollDamageWithField(item, actor, token);
      }
    } catch (err) {
      console.error(err);
      ui.notifications.error(err.message);
    } finally {
      button.disabled = false;
    }
  };
}

function patchDerivedData() {
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto.prepareDerivedData;
  proto.prepareDerivedData = function (...args) {
    original.apply(this, args);
    if (!game.ready) return;
    const applied = [];
    const scene = sceneOfActor(this);
    const derived = this.system.derived;
    try {
      if (setting('autoStats') && scene && derived) {
        const weather = getWeather(scene);
        for (const bonus of weather?.statBonus ?? []) {
          if (!hasAnyType(this, bonus.types) || !derived[bonus.stat]) continue;
          derived[bonus.stat].value += bonus.amount;
          applied.push({ source: weather.id, stat: bonus.stat, amount: bonus.amount });
        }

        const side = sideOf(tokenDocOf(this), this);
        const conds = activeConditions(scene, { side }).map(c => c.def);

        if (conds.some(d => d.swapDefense) && derived.def && derived.spDef) {
          const vit = this.system.attributes?.vitality?.value ?? 0;
          const ins = this.system.attributes?.insight?.value ?? 0;
          const insightRule = game.settings.get('pokerole', 'specialDefenseStat') === 'insight';
          derived.def.value = Math.max(derived.def.value + (ins - vit), 0);
          derived.spDef.value = Math.max(derived.spDef.value + (insightRule ? vit - ins : ins - vit), 0);
          applied.push({ source: 'wonderRoom' });
        }

        const typeDef = conds.find(d => d.setType);
        if (typeDef && this.type === 'pokemon') {
          this.system.type1 = typeDef.setType;
          this.system.type2 = 'none';
          if ('hasThirdType' in this.system) this.system.hasThirdType = false;
          applied.push({ source: typeDef.id, type: typeDef.setType });
        }

        let dex = conds.reduce((n, d) => n + (d.dexterityBonus ?? 0), 0);
        const mud = conds.find(d => d.groundedDexterity);
        if (mud && isGrounded(this)) dex += mud.groundedDexterity;
        if (dex && this.system.attributes?.dexterity) {
          this.system.attributes.dexterity.value += dex;
          for (const k of ['initiative', 'evade', 'runAway']) if (derived[k]) derived[k].value += dex;
          this.system.attributes.dexterity.value = Math.max(this.system.attributes.dexterity.value, 0);
          applied.push({ source: 'dexterity', stat: 'dexterity', amount: dex });
        }
      }
      this.system.pkfFieldBonuses = applied;
    } catch (err) {
      console.error(`${MODULE_ID} | stat bonus`, err);
    }
  };
}

function accuracyPenaltiesFor(item, scene) {
  const out = [];
  const g = gravityPenaltyFor(item, scene);
  if (g) out.push({ n: g, key: 'Notify.GravityPenalty' });
  if (scene && /foe/i.test(String(item.system.target ?? ''))) {
    const fog = activeConditions(scene, { battlefieldOnly: true }).find(c => c.def.accuracyPenaltyFoes)?.def;
    const time = setting('nightAccuracy') ? getTime(scene) : null;
    if (fog) out.push({ n: fog.accuracyPenaltyFoes, key: 'Notify.FogPenalty' });
    else if (time?.accuracyPenalty) out.push({ n: time.accuracyPenalty, key: 'Notify.NightPenalty' });
  }
  return out;
}

function gravityPenaltyFor(item, scene) {
  if (!scene || !setting('autoStats')) return 0;
  const gravity = activeConditions(scene, { battlefieldOnly: true }).find(c => c.def.jumpPenalty)?.def;
  if (!gravity) return 0;
  const names = String(setting('jumpMoves') ?? '').split(',').map(n => n.trim().toLowerCase()).filter(Boolean);
  return names.includes(item.name.trim().toLowerCase()) ? gravity.jumpPenalty : 0;
}

function patchCombatOrder() {
  const Cls = CONFIG.Combat.documentClass;
  const holder = typeof Cls.prototype._sortCombatants === 'function' ? Cls.prototype
    : typeof Cls._sortCombatants === 'function' ? Cls : null;
  if (!holder) return console.warn(`${MODULE_ID} | _sortCombatants nicht gefunden – Bizarroraum sortiert nicht automatisch.`);
  const original = holder._sortCombatants;
  holder._sortCombatants = function (a, b) {
    const combat = a?.parent ?? b?.parent;
    const scene = combat?.scene ?? canvas?.scene;
    const inverted = scene && activeConditions(scene, { battlefieldOnly: true }).some(c => c.def.invertInitiative);
    const ia = Number.isNumeric?.(a.initiative) ? a.initiative : (typeof a.initiative === 'number' ? a.initiative : null);
    const ib = Number.isNumeric?.(b.initiative) ? b.initiative : (typeof b.initiative === 'number' ? b.initiative : null);
    if (inverted && ia !== null && ib !== null && ia !== ib) return ia - ib;
    return original.call(this, a, b);
  };
}

function patchAilments() {
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto.applyAilment;
  proto.applyAilment = async function (type, options) {
    const scene = sceneOfActor(this);
    const auto = setting('autoAilments');
    const weather = auto ? getWeather(scene) : null;
    const terrain = auto ? getTerrain(scene) : null;
    const conds = auto && scene ? activeConditions(scene, { side: sideOf(tokenDocOf(this), this) }).map(c => c.def) : [];
    const blocker = [weather, terrain, ...conds].find(def => blocksAilment(def, this, type));
    if (blocker) {
      const ailmentKey = CONFIG.POKEROLE?.i18n?.ailments?.[type];
      throw new FieldBlockError(F('Notify.AilmentBlocked', {
        name: this.name,
        ailment: ailmentKey ? game.i18n.localize(ailmentKey) : type,
        weather: defName(blocker)
      }));
    }
    const result = await original.call(this, type, options);
    if (type === 'frozen' && weather?.iceBlock) {
      await ChatMessage.implementation.create({
        speaker: { alias: L('Chat.Speaker') },
        flags: { [MODULE_ID]: speakerFlag('Chat.Speaker') },
        content: `<div class="pkf-chat" style="--pkf-color:${weather.color};--pkf-ink:${weather.ink}">
          <p><i class="fa-solid fa-cube"></i> ${CF('Chat.IceBlock', { name: this.name, hp: weather.iceBlock.hp, def: weather.iceBlock.def, weather: kField(weather) })}</p></div>`
      });
    }
    return result;
  };

  window.addEventListener('unhandledrejection', ev => {
    if (ev.reason?.pkf) {
      ui.notifications.warn(ev.reason.message);
      ev.preventDefault();
    }
  });
}

function patchStatChanges() {
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto.applyStatChange;
  if (typeof original !== 'function') return;
  proto.applyStatChange = async function (stat, amount) {
    if (Number(amount) < 0 && stat !== 'accuracyMod' && setting('autoAilments')) {
      const scene = sceneOfActor(this);
      const mist = scene ? activeConditions(scene, { side: sideOf(tokenDocOf(this), this) }).find(c => c.def.blockStatDrops)?.def : null;
      if (mist) throw new FieldBlockError(F('Notify.StatBlocked', { name: this.name, weather: defName(mist) }));
    }
    return original.call(this, stat, amount);
  };
}

function patchCombat() {
  const proto = CONFIG.Combat.documentClass.prototype;
  const original = proto.nextRound;
  proto.nextRound = async function (...args) {
    const before = this.round;
    const result = await original.apply(this, args);
    if (game.user.isGM && this.round > before) {
      try { await onRoundAdvanced(this); } catch (err) { console.error(`${MODULE_ID} | round`, err); }
    }
    return result;
  };
}

function registerChanceDiceBonus() {
  document.addEventListener('click', ev => {
    const btn = ev.target.closest?.('button.chat-action[data-action="chanceDiceRollEffect"]');
    if (!btn) return;
    btn.dataset.pkfOriginal ??= btn.dataset.effectGroup;
    btn.dataset.effectGroup = btn.dataset.pkfOriginal;
    if (!setting('autoChance')) return;

    let group;
    try { group = JSON.parse(btn.dataset.pkfOriginal); } catch { return; }
    const tokenDoc = btn.dataset.tokenUuid ? fromUuidSync(btn.dataset.tokenUuid) : null;
    const scene = tokenDoc?.parent ?? canvas?.scene;
    const weather = getWeather(scene);
    if (!weather?.chanceBonus) return;

    let bonus = 0;
    for (const effect of group.effects ?? []) {
      if (effect.type === 'ailment') bonus = Math.max(bonus, weather.chanceBonus[effect.ailment] ?? 0);
    }
    if (!bonus || !group.condition) return;
    group.condition.amount = (Number(group.condition.amount) || 0) + bonus;
    btn.dataset.effectGroup = JSON.stringify(group);
    ui.notifications.info(F('Notify.ChanceBonus', { n: bonus, weather: defName(weather) }));
  }, true);
}

function registerChallengeBlocks() {
  document.addEventListener('click', ev => {
    const btn = ev.target instanceof Element ? ev.target.closest('button.chat-action[data-action]') : null;
    const action = btn?.dataset.action;
    if (action !== 'evade' && action !== 'clash') return;
    if (!setting('challengeBlocks')) return;
    const scene = canvas?.scene;
    if (!scene) return;
    const flag = action === 'evade' ? 'noEvasion' : 'noClash';
    const blocker = activeConditions(scene, { battlefieldOnly: true }).find(c => c.def[flag])?.def;
    if (!blocker) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    ui.notifications.warn(F(action === 'evade' ? 'Notify.NoEvasion' : 'Notify.NoClash', { name: defName(blocker) }));
  }, true);
}

function registerModuleButtons() {
  document.addEventListener('click', async ev => {
    const btn = ev.target.closest?.('button.pkf-action');
    if (!btn) return;
    ev.preventDefault();
    if (btn.dataset.pkfAction === 'weatherCheck') await rollWeatherCheck(btn);
    if (btn.dataset.pkfAction === 'heal') await applyHeals(btn);
    if (btn.dataset.pkfAction === 'hazardStat') await applyHazardStat(btn);
    if (btn.dataset.pkfAction === 'hazardAilment') await applyHazardAilment(btn);
    if (btn.dataset.pkfAction === 'moveField') await onMoveFieldButton(btn);
    if (btn.dataset.pkfAction === 'challengeAilment') await applyChallengeAilment(btn);
    if (btn.dataset.pkfAction === 'challengeCheck') await rollChallengeCheck(btn);
  });
}

export function applyPatches() {
  patchChatCardAction();
  patchDerivedData();
  patchCombatOrder();
  patchAilments();
  patchStatChanges();
  patchCombat();
  registerChanceDiceBonus();
  registerChallengeBlocks();
  registerModuleButtons();
}
