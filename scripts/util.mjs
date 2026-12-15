export const MODULE_ID = 'pokerole-field';

export const L = (key) => game.i18n.localize(`PKF.${key}`);
export const F = (key, data) => game.i18n.format(`PKF.${key}`, data);
export const setting = (key) => game.settings.get(MODULE_ID, key);

export function getActorTypes(actor) {
  const s = actor?.system ?? {};
  const types = [s.type1, s.type2];
  if (s.hasThirdType) types.push(s.type3);
  return types.filter(t => t && t !== 'none');
}

export function hasAnyType(actor, types = []) {
  return getActorTypes(actor).some(t => types.includes(t));
}

export function typeName(type) {
  const key = CONFIG.POKEROLE?.i18n?.types?.[type];
  return key ? game.i18n.localize(key) : type;
}

export function typeScore(attacking, defending) {
  const table = CONFIG.POKEROLE?.typeMatchups ?? {};
  const def = table[defending] ?? table.none;
  if (!def) return 0;
  if (def.weak.includes(attacking)) return 1;
  if (def.resist.includes(attacking)) return -1;
  if (def.immune.includes(attacking)) return Number.NEGATIVE_INFINITY;
  return 0;
}

export function effectivenessAgainst(attackType, actor, ignoreWeakness = [], { noImmunity = false } = {}) {
  if (!attackType || attackType === 'none') return 0;
  let total = 0;
  for (const t of getActorTypes(actor)) {
    let s = typeScore(attackType, t);
    if (s > 0 && ignoreWeakness.includes(t)) s = 0;
    if (noImmunity && s === Number.NEGATIVE_INFINITY) s = 0;
    total += s;
  }
  return total;
}

export function effectivenessText(score) {
  if (score === Number.NEGATIVE_INFINITY) return L('Eff.Immune');
  if (score > 0) return F('Eff.Super', { n: score });
  if (score < 0) return F('Eff.NotVery', { n: score });
  return null;
}

export function sceneOfActor(actor) {
  if (!actor) return null;
  if (actor.isToken) return actor.token?.parent ?? null;
  if (!canvas?.ready || !canvas.scene) return null;
  const onScene = canvas.scene.tokens.some(t => t.actorLink && t.actorId === actor.id);
  return onScene ? canvas.scene : null;
}

export function hasAbilityNamed(actor, names = []) {
  const lc = names.map(n => n.toLowerCase());
  return actor?.items?.some(i => i.type === 'ability' && lc.includes(i.name.trim().toLowerCase())) ?? false;
}

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export class FieldBlockError extends Error {
  constructor(message) {
    super(message);
    this.pkf = true;
  }
}

export function isGrounded(actor) {
  const ctx = { actor, grounded: true };
  if (getActorTypes(actor).some(t => typeScore('ground', t) === Number.NEGATIVE_INFINITY)) ctx.grounded = false;
  if (hasAbilityNamed(actor, ['levitate', 'schwebe'])) ctx.grounded = false;
  Hooks.callAll('pokeroleField.isGrounded', ctx);
  return ctx.grounded;
}

export function sideOf(tokenDoc, actor) {
  return tokenDoc?.disposition ?? actor?.prototypeToken?.disposition ?? null;
}

export function battlefield(scene) {
  if (!scene) return [];
  const combat = game.combats?.find(c => c.started && (c.scene ? c.scene.id === scene.id : scene.id === canvas?.scene?.id));
  const out = [];
  if (combat) {
    for (const c of combat.combatants) {
      const actor = c.token?.actor ?? c.actor;
      if (actor) out.push({ actor, tokenDoc: c.token });
    }
  } else {
    for (const t of scene.tokens) if (t.actor) out.push({ actor: t.actor, tokenDoc: t });
  }
  return out;
}

export function blocksAilment(def, actor, type) {
  if (!def?.blockAilments || type === 'fainted') return false;
  const rule = Array.isArray(def.blockAilments) ? { list: def.blockAilments } : def.blockAilments;
  const listed = rule.list === 'all' || rule.list.includes(type);
  if (!listed) return false;
  return rule.groundedOnly ? isGrounded(actor) : true;
}

export function tokenDocOf(actor) {
  if (!actor) return null;
  if (actor.isToken) return actor.token ?? null;
  if (!canvas?.ready || !canvas.scene) return null;
  return canvas.scene.tokens.find(t => t.actorLink && t.actorId === actor.id) ?? null;
}
