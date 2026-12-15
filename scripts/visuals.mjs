import { MODULE_ID, L, setting } from './util.mjs';
import { getWeather, getTerrain } from './state.mjs';

export function registerWeatherVisuals() {
  const W = CONFIG.weatherEffects;
  if (!W) return;

  const clone = (id) => (W[id] ? foundry.utils.deepClone(W[id]) : null);
  const tint = (entry, rgb) => {
    for (const e of entry.effects ?? []) {
      const uniforms = e.shaderClass?.defaultUniforms ?? {};
      if ('tint' in uniforms || 'tint' in (e.config ?? {})) e.config = { ...(e.config ?? {}), tint: rgb };
    }
  };
  const tweak = (entry, effectId, changes) => {
    const e = entry.effects?.find(x => x.id === effectId);
    if (e?.config) for (const [k, v] of Object.entries(changes)) if (k in e.config) e.config[k] = v;
  };
  const add = (id, labelKey, entry) => {
    if (!entry) return;
    entry.id = id;
    entry.label = `PKF.Visual.${labelKey}`;
    W[id] = entry;
  };

  const sand = clone('blizzard') ?? clone('snow');
  if (sand) {
    tint(sand, [0.86, 0.71, 0.45]);
    tweak(sand, 'snowShader', { speed: 10, direction: 0.15 });
  }
  add('pkfSandstorm', 'Sandstorm', sand);

  const rain = clone('rain');
  const snow = clone('snow');
  if (rain && snow) {
    tweak(snow, 'snowShader', { speed: 7, scale: 1.6 });
    tint(snow, [0.92, 0.97, 1.0]);
    add('pkfHail', 'Hail', { filter: rain.filter ?? { enabled: false }, effects: [...rain.effects, ...snow.effects] });
  }

  const heat = clone('fog');
  if (heat) {
    tint(heat, [1.0, 0.45, 0.15]);
    tweak(heat, 'fogShader', { intensity: 0.35, speed: 0.6 });
  }
  add('pkfDesolate', 'Desolate', heat);

  const storm = clone('rainStorm') ?? clone('rain');
  if (storm) {
    tweak(storm, 'rainShader', { opacity: 0.6, intensity: 2.2, strength: 2, speed: 0.45 });
  }
  add('pkfTyphoon', 'Typhoon', storm);

  const wind = clone('fog');
  if (wind) {
    tint(wind, [0.85, 0.95, 1.0]);
    tweak(wind, 'fogShader', { intensity: 0.18, speed: 6, slope: 1.2 });
  }
  add('pkfWinds', 'Winds', wind);

  const drizzle = clone('rain');
  if (drizzle) tweak(drizzle, 'rainShader', { opacity: 0.12, intensity: 0.35, strength: 0.5, speed: 0.12, scale: 0.6 });
  add('pkfDrizzle', 'Drizzle', drizzle);

  const breeze = clone('leaves') ?? clone('fog');
  if (breeze && W.leaves) {
    for (const e of breeze.effects ?? []) {
      const opts = e.options;
      if (opts?.emitter?.frequency) opts.emitter.frequency *= 3;
      if (opts?.emitter?.maxParticles) opts.emitter.maxParticles = Math.ceil(opts.emitter.maxParticles / 3);
    }
  } else if (breeze) {
    tint(breeze, [0.9, 1.0, 0.95]);
    tweak(breeze, 'fogShader', { intensity: 0.08, speed: 2.5, slope: 0.8 });
  }
  add('pkfBreeze', 'Breeze', breeze);

  const fog = clone('fog');
  if (fog) tweak(fog, 'fogShader', { intensity: 0.55, speed: 0.25 });
  add('pkfMildFog', 'Fog', fog);

  const light = clone('snow');
  if (light) tweak(light, 'snowShader', { speed: 0.6, scale: 1.3 });
  add('pkfLightSnow', 'LightSnow', light);
}

const overlays = {};

function ensureOverlay(id, after) {
  if (overlays[id]?.isConnected) return overlays[id];
  const el = document.createElement('div');
  el.id = id;
  el.setAttribute('aria-hidden', 'true');
  const anchor = (after && document.getElementById(after)) || document.getElementById('board');
  if (anchor) anchor.after(el); else document.body.prepend(el);
  overlays[id] = el;
  return el;
}

export function refreshTint() {
  const on = game.settings.get(MODULE_ID, 'tintOverlay') && canvas?.ready;
  const weather = on ? getWeather(canvas.scene) : null;
  const terrain = on ? getTerrain(canvas.scene) : null;
  const w = ensureOverlay('pkf-weather-tint');
  const t = ensureOverlay('pkf-terrain-tint', 'pkf-weather-tint');
  const still = !game.settings.get(MODULE_ID, 'tintAnimation');
  w.className = weather?.visual?.tint ? `pkf-tint-${weather.visual.tint}${still ? ' pkf-static' : ''}` : '';
  t.className = terrain?.visual ? `pkf-terrain-${terrain.visual}${still ? ' pkf-static' : ''}` : '';
}
