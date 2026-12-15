import { MODULE_ID } from './util.mjs';
import { WEATHERS } from './weathers.mjs';
import { TERRAINS } from './terrains.mjs';
import { registerSettings, refreshAllActors } from './settings.mjs';
import { applyPatches } from './patches.mjs';
import { registerWeatherVisuals, refreshTint } from './visuals.mjs';
import { openPicker, openHub, refreshHub, resetHudPositions, FieldInfo, refreshBadge, refreshHudPosition, registerSceneControl } from './ui.mjs';
import {
  getWeather, getWeatherState, setWeather, clearWeather,
  getTerrain, getTerrainState, setTerrain, clearTerrain, terrainAppliesToSide
} from './state.mjs';
import { rollDamageWithField } from './damage.mjs';
import { isGrounded, sceneOfActor } from './util.mjs';
import { CONDITIONS } from './conditions.mjs';
import { getConditions, activeConditions, hasCondition, addCondition, removeCondition, localizeChatHTML, getTime, getTimeState, setTime, clearTime, isNight, getEnvironment, setEnvironment, clearEnvironment, isIndoors } from './state.mjs';
import { ENVIRONMENTS } from './environments.mjs';
import { TIMES } from './times.mjs';
import { registerHazardHooks, triggerHazards } from './hazards.mjs';
import { registerLuckyChant, freeRerollsFor } from './lucky.mjs';
import { fieldSpecForItem, applyFieldFromMove, fieldButtonHTML, injectMoveCardButton, injectMoveSheetField, registerMoveFieldSocket } from './movefield.mjs';

function refreshVisuals() {
  refreshHub();
  refreshTint();
  refreshHudPosition();
  refreshBadge();
}

Hooks.once('init', () => {
  if (game.system.id !== 'pokerole') return;
  registerSettings();
  registerWeatherVisuals();
  applyPatches();
  registerSceneControl();
  registerHazardHooks();
  registerLuckyChant();

  Hooks.on('pokeroleField.isGrounded', ctx => {
    const scene = sceneOfActor(ctx.actor);
    if (scene && activeConditions(scene, { battlefieldOnly: true }).some(c => c.def.groundEveryone)) ctx.grounded = true;
  });

  const api = {
    WEATHERS, TERRAINS,
    getWeather, getWeatherState, setWeather, clearWeather,
    isWeather: (id, scene) => getWeather(scene)?.id === id,
    getTerrain, getTerrainState, setTerrain, clearTerrain,
    isTerrain: (id, scene) => getTerrain(scene)?.id === id,
    terrainAppliesToSide,
    CONDITIONS,
    getConditions, activeConditions, hasCondition, addCondition, removeCondition,
    triggerHazards,
    TIMES, getTime, getTimeState, setTime, clearTime, isNight,
    isTime: (id, scene) => getTime(scene)?.id === id,
    ENVIRONMENTS, getEnvironment, setEnvironment, clearEnvironment, isIndoors,
    isEnvironment: (id, scene) => getEnvironment(scene)?.id === id,
    freeRerollsFor,
    fieldSpecForItem, applyFieldFromMove, fieldButtonHTML,
    isGrounded,
    rollDamage: rollDamageWithField,
    openPicker: (kind = 'weather') => openPicker(kind),
    openHub,
    resetHudPositions,
    openInfo: (kind = null, fieldId = null) => new FieldInfo({ kind, fieldId }).render(true),
    refreshVisuals
  };
  game.modules.get(MODULE_ID).api = api;
  globalThis.PokeroleField = api;
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  try { localizeChatHTML(message, html); } catch (err) { console.error(`${MODULE_ID} | chat i18n`, err); }
  try { injectMoveCardButton(message, html); } catch (err) { console.error(`${MODULE_ID} | move button`, err); }
});

Hooks.once('ready', () => {
  if (game.system.id !== 'pokerole') return;
  registerMoveFieldSocket();
  refreshVisuals();
});

Hooks.on('canvasReady', () => {
  refreshVisuals();
  refreshAllActors();
});

Hooks.on('updateScene', (scene, changes) => {
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.conditions`)) {
    for (const combat of game.combats ?? []) {
      if (combat.scene && combat.scene.id !== scene.id) continue;
      combat.setupTurns?.();
    }
    ui.combat?.render();
  }
  if (scene.id !== canvas?.scene?.id) return;
  if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`) && !('weather' in changes)) return;
  refreshVisuals();
  refreshAllActors(scene);
});

Hooks.on('renderPokeroleMoveSheet', (app, element) => {
  try { injectMoveSheetField(app, element); } catch (err) { console.error(`${MODULE_ID} | move sheet`, err); }
});
