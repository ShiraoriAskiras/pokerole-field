import { MODULE_ID } from './util.mjs';
import { DEFAULT_JUMP_MOVES } from './conditions.mjs';

export function registerSettings() {
  const world = (key, type, def, extra = {}) => game.settings.register(MODULE_ID, key, {
    name: `PKF.Settings.${key}.Name`,
    hint: `PKF.Settings.${key}.Hint`,
    scope: 'world', config: true, type, default: def, ...extra
  });
  const client = (key, type, def, extra = {}) => game.settings.register(MODULE_ID, key, {
    name: `PKF.Settings.${key}.Name`,
    hint: `PKF.Settings.${key}.Hint`,
    scope: 'client', config: true, type, default: def, ...extra
  });

  world('autoDamage', Boolean, true);
  world('autoMoveFail', Boolean, true);
  world('failConsumesAction', Boolean, true);
  world('autoStats', Boolean, true, { onChange: () => refreshAllActors() });
  world('autoAilments', Boolean, true);
  world('autoChance', Boolean, true);
  world('autoEndOfRound', Boolean, true);
  world('autoStartOfRound', Boolean, true);
  world('affectTrainers', Boolean, false);
  world('minDamageAfterReduction', Number, 0, { choices: { 0: 'PKF.Settings.minDamageAfterReduction.Zero', 1: 'PKF.Settings.minDamageAfterReduction.One' } });
  world('autoHazards', Boolean, true);
  world('moveButtons', Boolean, true);
  world('moveWeatherDuration', Number, 4);
  world('jumpMoves', String, DEFAULT_JUMP_MOVES);
  world('defaultDuration', Number, 0);
  world('terrainDuration', Number, 4);
  world('timeDarkness', Boolean, true);
  const dark = { min: 0, max: 1, step: 0.05 };
  world('darknessMorning', Number, 0.2, { range: dark });
  world('darknessDay', Number, 0, { range: dark });
  world('darknessEvening', Number, 0.5, { range: dark });
  world('darknessNight', Number, 0.85, { range: dark });
  world('darknessAnimation', Number, 5, { range: { min: 0, max: 30, step: 1 } });
  world('nightEndsSun', Boolean, true);
  world('nightAccuracy', Boolean, false);
  world('indoorEndsWeather', Boolean, true);
  world('challengeBlocks', Boolean, true);
  world('underwaterStart', Number, 1, { range: { min: 1, max: 6, step: 1 } });
  world('announce', Boolean, true);
  world('coreVisuals', Boolean, true);

  client('tintOverlay', Boolean, true, { onChange: () => game.modules.get(MODULE_ID)?.api?.refreshVisuals() });
  client('tintAnimation', Boolean, true, { onChange: () => game.modules.get(MODULE_ID)?.api?.refreshVisuals() });
  client('showBadge', Boolean, true, { onChange: () => game.modules.get(MODULE_ID)?.api?.refreshVisuals() });
  world('hudAnchor', String, 'topRight', {
    choices: {
      topRight: 'PKF.Settings.hudAnchor.topRight',
      belowCarousel: 'PKF.Settings.hudAnchor.belowCarousel',
      topLeft: 'PKF.Settings.hudAnchor.topLeft',
      bottomRight: 'PKF.Settings.hudAnchor.bottomRight',
      bottomLeft: 'PKF.Settings.hudAnchor.bottomLeft',
      topCenter: 'PKF.Settings.hudAnchor.topCenter'
    },
    onChange: () => game.modules.get(MODULE_ID)?.api?.refreshVisuals()
  });
  game.settings.register(MODULE_ID, 'hudPosition', { scope: 'client', config: false, type: Object, default: {} });
  game.settings.register(MODULE_ID, 'hudItemPositions', { scope: 'client', config: false, type: Object, default: {} });
  client('showEmptyBadges', Boolean, true, { onChange: () => game.modules.get(MODULE_ID)?.api?.refreshVisuals() });
}

export function refreshAllActors(scene = canvas?.scene) {
  if (!scene) return;
  const seen = new Set();
  for (const t of scene.tokens) {
    const actor = t.actor;
    if (!actor || seen.has(actor)) continue;
    seen.add(actor);
    actor.reset();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}
